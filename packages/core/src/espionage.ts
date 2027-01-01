import { knownGarrison } from './game.ts';
import type { CountryState, GameState } from './game.ts';
import { mixed } from './mixing.ts';
import type { CountryId, RegionId, World } from './model.ts';

/** Coins a turn that hold one point of the level of a country's spies. */
export const SPY_PRICE = 10_000;

/** The part of the way from their level to the one their coins hold the spies go in a turn. */
export const ESPIONAGE_PACE = 0.05;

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
 * The borders of each country that has any, which its spies watch: the regions other countries hold
 * next to one of its own, over land or a sea crossing, each once, in the order of the map.
 */
function bordersOf(
  state: Pick<GameState, 'ownership'>,
  world: World,
): ReadonlyMap<CountryId, readonly RegionId[]> {
  const borders = new Map<CountryId, RegionId[]>();
  for (const region of world.regions.keys()) {
    const watching = new Set<CountryId | undefined>();
    for (const neighbour of world.neighbours.get(region) ?? []) {
      watching.add(state.ownership[neighbour]);
    }
    for (const country of watching) {
      if (country === undefined || country === state.ownership[region]) continue;
      const watched = borders.get(country);
      if (watched) watched.push(region);
      else borders.set(country, [region]);
    }
  }
  return borders;
}

/** The borders of `country`, as `bordersOf` lists them. */
export function borderRegions(
  state: Pick<GameState, 'ownership'>,
  world: World,
  country: CountryId,
): readonly RegionId[] {
  return bordersOf(state, world).get(country) ?? [];
}

/** The level of its spies that `coins` a turn hold in the end. */
export function heldEspionage(coins: number): number {
  return coins / SPY_PRICE;
}

/** The level a turn of `coins` leaves of `level`. */
export function espionageAfter(level: number, coins: number): number {
  return level + ESPIONAGE_PACE * (heldEspionage(coins) - level);
}

/** The level of the spies of `country`, none for one `state` does not have. */
function espionageOf(state: Pick<GameState, 'countries'>, country: CountryId): number {
  return state.countries[country]?.espionage ?? 0;
}

/** What the regions a country took do to the level of its spies, who have no network there yet. */
function thinned(
  before: Pick<GameState, 'countries' | 'ownership'>,
  after: Pick<GameState, 'ownership' | 'population'>,
): ReadonlyMap<CountryId, number> {
  const level = (country: CountryId) => espionageOf(before, country);
  return mixed(before, after, level, () => 0);
}

/** What taking `region` would do to the level of the spies of `country`; 0 for one it holds. */
export function captureEspionage(
  state: Pick<GameState, 'countries' | 'ownership' | 'population'>,
  region: RegionId,
  country: CountryId,
): number {
  const ownership = { ...state.ownership, [region]: country };
  return thinned(state, { ...state, ownership }).get(country) ?? 0;
}

/**
 * `countries` with the level a turn leaves the spies of each: less the share of its people in the
 * regions `after` gives it that others held in `before`, then `espionageAfter` a turn of the coins
 * it `spent`. A country without a region keeps its own.
 */
export function withEspionage(
  countries: Readonly<Record<CountryId, CountryState>>,
  before: Pick<GameState, 'countries' | 'ownership'>,
  after: Pick<GameState, 'ownership' | 'population'>,
  spent: ReadonlyMap<CountryId, number>,
): Record<CountryId, CountryState> {
  const moved = thinned(before, after);
  return Object.fromEntries(
    Object.entries(countries).map(([country, state]) => {
      const taken = moved.get(country);
      if (taken === undefined) return [country, state];
      // Rounding may leave a country all of whose regions are new a hair below 0.
      const level = Math.max(0, state.espionage + taken);
      return [country, { ...state, espionage: espionageAfter(level, spent.get(country) ?? 0) }];
    }),
  );
}

/** The level of the spies of `country` that falls to each of its borders, 0 without one. */
export function spiesABorder(
  state: Pick<GameState, 'countries' | 'ownership'>,
  world: World,
  country: CountryId,
): number {
  const borders = borderRegions(state, world, country).length;
  return borders > 0 ? espionageOf(state, country) / borders : 0;
}

/**
 * The borders whose garrisons the spies of each country see this turn, in the order of the map:
 * those with a holder of fewer `spiesABorder`. Equal ones show neither side anything.
 */
export function spiedRegions(
  state: Pick<GameState, 'countries' | 'ownership'>,
  world: World,
): ReadonlyMap<CountryId, readonly RegionId[]> {
  const borders = bordersOf(state, world);
  const spies = new Map(
    [...borders].map(([country, regions]) => [
      country,
      espionageOf(state, country) / regions.length,
    ]),
  );
  const at = (country: CountryId | undefined) => spies.get(country ?? '') ?? 0;
  return new Map(
    [...borders].map(([country, regions]) => [
      country,
      regions.filter((region) => at(state.ownership[region]) < at(country)),
    ]),
  );
}

/** The neighbours of `country` whose garrisons its spies see this turn. */
export function outspied(
  state: Pick<GameState, 'countries' | 'ownership'>,
  world: World,
  country: CountryId,
): ReadonlySet<CountryId> {
  const regions = spiedRegions(state, world).get(country) ?? [];
  return new Set(regions.flatMap((region) => state.ownership[region] ?? []));
}

/**
 * The garrison `country` takes `region` to hold: what it knows of it, however old its sighting, or
 * `GARRISON_ESTIMATE` of the region's people when it has none.
 */
export function assumedGarrison(
  state: Pick<
    GameState,
    'turn' | 'country' | 'ownership' | 'population' | 'army' | 'abroad' | 'intel'
  >,
  country: CountryId,
  region: RegionId,
): number {
  return knownGarrison(state, region, country)?.soldiers ?? estimatedGarrison(state, region);
}

/** The soldiers a country takes an army in `region` that it has never seen to have. */
export function estimatedGarrison(state: Pick<GameState, 'population'>, region: RegionId): number {
  return Math.round((state.population[region] ?? 0) * GARRISON_ESTIMATE);
}
