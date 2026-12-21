import { enemies } from './game.ts';
import type { CountryState, GameState } from './game.ts';
import type { CountryId, RegionId } from './model.ts';

/** The best welfare a country can have; the worst is `WELFARE_LEAST`. */
export const WELFARE_LIMIT = 100;

export const WELFARE_LEAST = 1;

/** The mean welfare of the world's people as the game begins, at which a person pays a coin. */
export const AVERAGE_WELFARE = 63;

/** What each percent of its budget adds to the welfare of a country in a turn, at a welfare of 0. */
export const WELFARE_GAIN = 0.05;

/** What a turn wears off a country's welfare. */
export const WELFARE_WEAR = 0.1;

/** What each war a country is in takes from its welfare in a turn. */
export const WELFARE_WAR_COST = 0.25;

/**
 * The most of its taxes and trade, in percent, a country may spend on welfare; with a mission, it
 * leaves some of them.
 */
export const MAX_WELFARE_SHARE = 50;

/** The most a country spends to hold its welfare, of its own accord. */
export const HOLDING_SHARE_MOST = 25;

/** What a turn at `share` percent and with `foes` enemies does to a welfare of `welfare`. */
export function welfareChange(welfare: number, share: number, foes: number): number {
  return (
    WELFARE_GAIN * share * (1 - welfare / WELFARE_LIMIT) - WELFARE_WEAR - WELFARE_WAR_COST * foes
  );
}

/** The welfare a turn at `share` percent and with `foes` enemies leaves of `welfare`. */
export function welfareAfter(welfare: number, share: number, foes: number): number {
  return held(welfare + welfareChange(welfare, share, foes));
}

/** The percent of its budget that holds a welfare in peace, up to `HOLDING_SHARE_MOST`. */
export function holdingShare(welfare: number): number {
  const left = WELFARE_GAIN * (1 - welfare / WELFARE_LIMIT);
  return left > 0 ? Math.min(HOLDING_SHARE_MOST, WELFARE_WEAR / left) : HOLDING_SHARE_MOST;
}

/** The welfare that `share` percent of the budget holds in the end, with `foes` enemies. */
export function heldWelfare(share: number, foes: number): number {
  const lost = WELFARE_WEAR + WELFARE_WAR_COST * foes;
  return share > 0 ? held(WELFARE_LIMIT * (1 - lost / (WELFARE_GAIN * share))) : WELFARE_LEAST;
}

/** The coins a person pays each turn in a country of `welfare`: by its square, so that it pays off. */
export function taxPerPerson(welfare: number): number {
  return (welfare / AVERAGE_WELFARE) ** 2;
}

/** The welfare of `country`, the average for one `state` has none for. */
export function welfareOf(state: Pick<GameState, 'countries'>, country: CountryId): number {
  return state.countries[country]?.welfare ?? AVERAGE_WELFARE;
}

/**
 * Sets the whole percent of the taxes and the trade the player spends on welfare each turn. Throws
 * `RangeError` for a share that is not a whole percent from 0 to `MAX_WELFARE_SHARE`.
 */
export function setWelfareShare(state: GameState, share: number): GameState {
  if (!Number.isSafeInteger(share) || share < 0 || share > MAX_WELFARE_SHARE) {
    throw new RangeError(`${String(share)} % is no share of the budget for welfare`);
  }
  const own = state.countries[state.country];
  if (!own || own.welfareShare === share) return state;
  return {
    ...state,
    countries: { ...state.countries, [state.country]: { ...own, welfareShare: share } },
  };
}

/** What taking `region` would do to the welfare of `country`; 0 for a region it holds. */
export function captureWelfare(
  state: Pick<GameState, 'countries' | 'ownership' | 'population'>,
  region: RegionId,
  country: CountryId,
): number {
  const ownership = { ...state.ownership, [region]: country };
  return mixed(state, { ...state, ownership }).get(country) ?? 0;
}

/**
 * `countries` with the welfare a turn leaves each: the mean of the regions `after` gives it, by
 * their people, each at the welfare of the country that held it in `before`, then `welfareAfter` a
 * turn of its share and its enemies. A country without a region keeps its own.
 */
export function withWelfare(
  countries: Readonly<Record<CountryId, CountryState>>,
  before: Pick<GameState, 'countries' | 'ownership'>,
  after: Pick<GameState, 'ownership' | 'population' | 'wars'>,
): Record<CountryId, CountryState> {
  const moved = mixed(before, after);
  return Object.fromEntries(
    Object.entries(countries).map(([country, state]) => {
      const taken = moved.get(country);
      if (taken === undefined) return [country, state];
      const foes = enemies(after, country).length;
      const welfare = welfareAfter(state.welfare + taken, state.welfareShare, foes);
      return [country, { ...state, welfare }];
    }),
  );
}

/**
 * What the regions that changed hands from `before` to `after` do to the welfare of each country
 * that holds a region with people; exactly 0 for one that took none.
 */
function mixed(
  before: Pick<GameState, 'countries' | 'ownership'>,
  after: Pick<GameState, 'ownership' | 'population'>,
): ReadonlyMap<CountryId, number> {
  const people = new Map<CountryId, number>();
  const brought = new Map<CountryId, number>();
  for (const [region, holder] of Object.entries(after.ownership)) {
    const count = after.population[region] ?? 0;
    const from = before.ownership[region] ?? holder;
    const apart = from === holder ? 0 : welfareOf(before, from) - welfareOf(before, holder);
    people.set(holder, (people.get(holder) ?? 0) + count);
    brought.set(holder, (brought.get(holder) ?? 0) + count * apart);
  }
  return new Map(
    [...people].map(([country, count]) => [
      country,
      count > 0 ? (brought.get(country) ?? 0) / count : 0,
    ]),
  );
}

/** `welfare` held between the worst and the best. */
function held(welfare: number): number {
  return Math.max(WELFARE_LEAST, Math.min(WELFARE_LIMIT, welfare));
}
