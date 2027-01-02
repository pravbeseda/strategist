import { TURNS_PER_YEAR } from './game.ts';
import type { GameState, Nations } from './game.ts';
import type { CountryId, RegionId, World } from './model.ts';
import { Dice } from './random.ts';
import type { Seed } from './random.ts';

// shortcut: one rate for all; once the growth formula exists, rates are computed per country from
// the first turn.
export const ANNUAL_GROWTH = 0.005;

/** The part of a region's people that dies in a year, of every nation alike. */
export const ANNUAL_DEATHS = 0.03;

/** The most the births of a region stray from their mean in a turn, as a part of it. */
export const BIRTHS_SPREAD = 0.1;

/** The least and the most of its nation a country gives each region next to one of its own. */
export const NEIGHBOUR_PART = { least: 0.01, most: 0.09 } as const;

const TURN_GROWTH = (1 + ANNUAL_GROWTH) ** (1 / TURNS_PER_YEAR) - 1;
const TURN_DEATHS = ANNUAL_DEATHS / TURNS_PER_YEAR;

/** The people a turn adds to a population, by the mean of the births. */
export function growthPerTurn(population: number): number {
  return population * TURN_GROWTH;
}

/**
 * The nations of each region as a game begins: for each of its neighbours of another country a part
 * of that country's nation, `NEIGHBOUR_PART` by chance, and the rest of its own. The game's seed
 * stays as it is, so an earlier save without nations gets the same ones however often it is loaded.
 */
export function startingNations(world: World, seed: Seed): Record<RegionId, Nations> {
  const dice = new Dice(seed);
  const { least, most } = NEIGHBOUR_PART;
  // shortcut: twelve foreign neighbours could leave a region no nation of its own; scale the parts
  // once a map has such a region.
  return Object.fromEntries(
    [...world.ownership].map(([region, owner]) => {
      const nations: Record<CountryId, number> = { [owner]: 1 };
      for (const neighbour of world.neighbours.get(region) ?? []) {
        const other = world.ownership.get(neighbour);
        if (other === undefined || other === owner) continue;
        const part = least + (most - least) * dice.roll();
        nations[other] = (nations[other] ?? 0) + part;
        nations[owner] = (nations[owner] ?? 0) - part;
      }
      return [region, nations];
    }),
  );
}

/** Each nation of `region` and its part of the people, largest first, by id among equals. */
export function nationsIn(
  state: Pick<GameState, 'nations'>,
  region: RegionId,
): { readonly nation: CountryId; readonly part: number }[] {
  return Object.entries(state.nations[region] ?? {})
    .sort(([one, a], [other, b]) => b - a || (one < other ? -1 : 1))
    .map(([nation, part]) => ({ nation, part }));
}

/** The least part of a region's people whose nation gives its country a claim to the region. */
export const NATION_CLAIM = 0.3;

/** The countries whose nation is at least `NATION_CLAIM` of the people of `region`, largest first. */
export function claimantsIn(state: Pick<GameState, 'nations'>, region: RegionId): CountryId[] {
  return nationsIn(state, region)
    .filter(({ part }) => part >= NATION_CLAIM)
    .map(({ nation }) => nation);
}

/**
 * The people and the nations a turn leaves each region, and its `growth`, the births less the
 * deaths. The deaths take every nation alike; the births, by chance up to `BIRTHS_SPREAD` off the
 * mean that gives `growthPerTurn`, are all of the nation of the region's holder.
 */
export function peopleAfter(
  state: Pick<GameState, 'ownership' | 'population' | 'nations'>,
  world: World,
  dice: Dice,
): Pick<GameState, 'population' | 'nations'> & {
  readonly growth: Readonly<Record<RegionId, number>>;
} {
  const population = { ...state.population };
  const nations = { ...state.nations };
  const growth: Record<RegionId, number> = {};
  for (const region of world.regions.keys()) {
    const holder = state.ownership[region];
    if (holder === undefined) continue;
    const people = population[region] ?? 0;
    const births = (TURN_DEATHS + TURN_GROWTH) * (1 + BIRTHS_SPREAD * (2 * dice.roll() - 1));
    const grown = people * (births - TURN_DEATHS);
    growth[region] = grown;
    population[region] = people + grown;
    const born = births / (1 - TURN_DEATHS + births);
    const parts = Object.fromEntries(
      Object.entries(nations[region] ?? {}).map(([nation, part]) => [nation, part * (1 - born)]),
    );
    nations[region] = { ...parts, [holder]: (parts[holder] ?? 0) + born };
  }
  return { population, nations, growth };
}
