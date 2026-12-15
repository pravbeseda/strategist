import { borderRegions } from './espionage.ts';
import type { GameState, Nations } from './game.ts';
import type { CountryId, RegionId, World } from './model.ts';

/** The most of its income, in percent, a country may spend on culture. */
export const MAX_CULTURE_SHARE = 100;

/** The share of its income, in percent, a country the AI plays spends on culture at peace. */
// shortcut: one share for all; once the AI chooses a strategy, it weighs its culture against its
// army and answers a neighbour's.
export const AI_CULTURE_SHARE = 10;

/** A region whose largest nation changed as a turn ended. */
export interface NationShift {
  readonly region: RegionId;
  readonly nation: CountryId;
  readonly previous: CountryId;
}

/** Each nation of `region` and its share of the people, largest first, by id among equals. */
export function nationShares(
  state: Pick<GameState, 'nations'>,
  region: RegionId,
): { readonly nation: CountryId; readonly share: number }[] {
  const points = Object.entries(state.nations[region] ?? {});
  const total = points.reduce((sum, [, value]) => sum + value, 0);
  if (total <= 0) return [];
  return points
    .sort(([one, a], [other, b]) => b - a || (one < other ? -1 : 1))
    .map(([nation, value]) => ({ nation, share: value / total }));
}

/** The nation with the most points in `region`, the first by id among equals. */
export function largestNation(
  state: Pick<GameState, 'nations'>,
  region: RegionId,
): CountryId | undefined {
  return nationShares(state, region)[0]?.nation;
}

/** Whether `region` is the own land of `country`, held by it or not: its nation is the largest. */
export function isOwnLand(
  state: Pick<GameState, 'nations'>,
  region: RegionId,
  country: CountryId,
): boolean {
  return largestNation(state, region) === country;
}

/** The coins spent on culture at `share` percent of `income`: none from an income of 0 or below. */
export function cultureSpending(income: number, share: number): number {
  return (Math.max(0, income) * share) / MAX_CULTURE_SHARE;
}

/**
 * Sets the whole percent of their income the player spends on culture as each turn ends. Throws
 * `RangeError` for a share that is not a whole percent from 0 to `MAX_CULTURE_SHARE`.
 */
export function setCulture(state: GameState, share: number): GameState {
  if (!Number.isSafeInteger(share) || share < 0 || share > MAX_CULTURE_SHARE) {
    throw new RangeError(`${String(share)} % is no share of income for culture`);
  }
  const own = state.countries[state.country];
  if (!own || own.culture === share) return state;
  return {
    ...state,
    countries: { ...state.countries, [state.country]: { ...own, culture: share } },
  };
}

/**
 * The nations of `state` after each country adds the coins it spent on culture, divided by its
 * people, to its nation's points in each region it holds and in each of its `borderRegions`.
 */
export function spreadCulture(
  state: Pick<GameState, 'ownership' | 'population' | 'nations'>,
  world: World,
  spent: ReadonlyMap<CountryId, number>,
): Record<RegionId, Nations> {
  const people = new Map<CountryId, number>();
  for (const [region, holder] of Object.entries(state.ownership)) {
    people.set(holder, (people.get(holder) ?? 0) + (state.population[region] ?? 0));
  }
  const nations: Record<RegionId, Record<CountryId, number>> = Object.fromEntries(
    Object.entries(state.nations).map(([region, points]) => [region, { ...points }]),
  );
  for (const [country, coins] of spent) {
    const population = people.get(country) ?? 0;
    if (coins <= 0 || population <= 0) continue;
    const held = Object.keys(state.ownership).filter(
      (region) => state.ownership[region] === country,
    );
    for (const region of [...held, ...borderRegions(state, world, country)]) {
      const points = (nations[region] ??= {});
      points[country] = (points[country] ?? 0) + coins / population;
    }
  }
  return nations;
}

/** The regions of `world` whose largest nation differs from `before` to `after`. */
export function nationShifts(
  before: Pick<GameState, 'nations'>,
  after: Pick<GameState, 'nations'>,
  world: World,
): NationShift[] {
  return [...world.regions.keys()].flatMap((region) => {
    const previous = largestNation(before, region);
    const nation = largestNation(after, region);
    return previous !== undefined && nation !== undefined && nation !== previous
      ? [{ region, nation, previous }]
      : [];
  });
}
