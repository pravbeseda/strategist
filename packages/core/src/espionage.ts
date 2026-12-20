import { budget } from './budget.ts';
import { knownGarrison } from './game.ts';
import type { GameState } from './game.ts';
import type { CountryId, RegionId, World } from './model.ts';
import type { TradeState } from './trade.ts';

/** The share of its income a country the AI plays spends on its spies to begin with. */
export const AI_ESPIONAGE_START = 0.01;

/** The share by which a country the AI plays raises or lowers its sum for a border in a turn. */
export const AI_ESPIONAGE_STEP = 0.25;

/** The share of its income a country the AI plays spends on its spies at most. */
export const AI_ESPIONAGE_PEACE = 0.05;

/** The same with an enemy next to it. */
export const AI_ESPIONAGE_WAR = 0.2;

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

/** What a country's spies cost it in a turn. */
export interface EspionageBudget {
  /** The borders they watch. */
  readonly borders: number;
  /** The most the country's income pays for a border, in whole coins. */
  readonly limit: number;
  /** What a border is paid: the sum set aside for it, as far as the income pays. */
  readonly sum: number;
  /** What all the borders are paid. */
  readonly total: number;
}

/**
 * What `country` pays its spies in a turn with `sum` coins set aside for each border: that sum for
 * every border it has, or the same whole coins less for each when its income, the taxes and the
 * trade less the sanctions and the army's upkeep, does not cover them; nothing from an income of 0
 * or below.
 */
export function espionageBudget(
  state: TradeState & Pick<GameState, 'countries' | 'army'>,
  world: World,
  country: CountryId,
  sum: number,
): EspionageBudget {
  const borders = borderRegions(state, world, country).length;
  const income = Math.max(0, budget(state, world, country).income);
  const limit = borders > 0 ? Math.floor(income / borders) : 0;
  const paid = Math.min(sum, limit);
  return { borders, limit, sum: paid, total: paid * borders };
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

/**
 * Sets the coins the player sets aside each turn for each border. Throws `RangeError` for a sum
 * that is not whole coins from 0.
 */
export function setEspionage(state: GameState, sum: number): GameState {
  if (!Number.isSafeInteger(sum) || sum < 0) {
    throw new RangeError(`${String(sum)} coins a border is no sum for spies`);
  }
  const own = state.countries[state.country];
  if (!own || own.espionage === sum) return state;
  return {
    ...state,
    countries: { ...state.countries, [state.country]: { ...own, espionage: sum } },
  };
}
