import { knownGarrison } from './game.ts';
import type { GameState } from './game.ts';
import type { CountryId, RegionId, World } from './model.ts';

/** The percent of its budget a country the AI plays spends on its spies to begin with. */
export const AI_ESPIONAGE_START = 1;

/** The part by which a country the AI plays raises or lowers its share for its spies in a turn. */
export const AI_ESPIONAGE_STEP = 0.25;

/** The percent of its budget a country the AI plays spends on its spies at most. */
export const AI_ESPIONAGE_PEACE = 5;

/** The same with an enemy next to it. */
export const AI_ESPIONAGE_WAR = 20;

/**
 * The share of a region's people a country takes for a garrison it has never seen: the share the
 * scenario starts with.
 */
// shortcut: one estimate for every unseen region; the analysis of played games may bring an
// estimate that follows a country's recruitment.
export const GARRISON_ESTIMATE = 0.004;

/**
 * The borders of `country`, which its spies watch: the regions other countries hold next to one of
 * its own, over land or a sea crossing, each once, in the order of the map.
 */
export function borderRegions(
  state: Pick<GameState, 'ownership'>,
  world: World,
  country: CountryId,
): RegionId[] {
  return [...world.regions.keys()].filter(
    (region) =>
      state.ownership[region] !== country &&
      [...(world.neighbours.get(region) ?? [])].some(
        (neighbour) => state.ownership[neighbour] === country,
      ),
  );
}

/**
 * What `country` pays its spies on each of its borders in a turn it spends `coins` on them: an even
 * part of them in whole coins, nothing without a border.
 */
export function paidABorder(
  state: Pick<GameState, 'ownership'>,
  world: World,
  country: CountryId,
  coins: number,
): number {
  const borders = borderRegions(state, world, country).length;
  return borders > 0 ? Math.floor(coins / borders) : 0;
}

/**
 * Whether the spies of `country` see across its border with `other` this turn: it paid more for a
 * border as the last turn ended. Equal sums show neither side anything.
 */
export function outspies(
  state: Pick<GameState, 'countries'>,
  country: CountryId,
  other: CountryId,
): boolean {
  const paid = (id: CountryId) => state.countries[id]?.espionagePaid ?? 0;
  return paid(country) > paid(other);
}

/**
 * The border regions whose garrisons the spies of `country` see this turn, in the order of the map.
 */
export function spiedRegions(
  state: Pick<GameState, 'countries' | 'ownership'>,
  world: World,
  country: CountryId,
): RegionId[] {
  return borderRegions(state, world, country).filter((region) => {
    const holder = state.ownership[region];
    return holder !== undefined && outspies(state, country, holder);
  });
}

/**
 * The garrison `country` takes `region` to hold: what it knows of it, however old its sighting, or
 * `GARRISON_ESTIMATE` of the region's people when it has none.
 */
export function assumedGarrison(
  state: Pick<GameState, 'turn' | 'country' | 'ownership' | 'population' | 'army' | 'intel'>,
  country: CountryId,
  region: RegionId,
): number {
  const known = knownGarrison(state, region, country);
  return known ? known.soldiers : Math.round((state.population[region] ?? 0) * GARRISON_ESTIMATE);
}
