import { nationShares } from './culture.ts';
import type { GameState } from './game.ts';
import type { CountryId, RegionId } from './model.ts';

/** The share of a region's largest nation that rises against its garrison each turn it rises. */
export const PARTISAN_RATE = 0.001;

/** The turns a region taken rises: the turn it is taken and those after it. */
export const PARTISAN_TURNS = 4;

/** A partisan's strength: a soldier's, with no fort, no own land and no reputation to it. */
export const PARTISAN_STRENGTH = 1;

/** The rising of a region taken as a turn ends. */
export interface Uprising {
  /** The country of the region's largest nation, for which its partisans fight. */
  readonly country: CountryId;
  /** The partisans that rise as this turn ends. */
  readonly partisans: number;
  /** The turns that still end in a rising, this one among them. */
  readonly turns: number;
}

/**
 * The rising of `region` as `state` stands: for `PARTISAN_TURNS` turns from the turn it was taken
 * in, while its largest nation is not its holder's and that nation's country still holds a region,
 * `PARTISAN_RATE` of that nation's people, rounded down, rise each turn; `undefined` for any other
 * region and for one whose people raise no partisan.
 */
export function uprising(
  state: Pick<GameState, 'turn' | 'taken' | 'ownership' | 'population' | 'nations'>,
  region: RegionId,
): Uprising | undefined {
  const taken = state.taken[region];
  const largest = nationShares(state, region)[0];
  if (taken === undefined || largest === undefined) return undefined;
  const { nation: country, share } = largest;
  if (state.ownership[region] === country) return undefined;
  const turns = taken + PARTISAN_TURNS - state.turn;
  const partisans = Math.floor((state.population[region] ?? 0) * share * PARTISAN_RATE);
  const alive = Object.values(state.ownership).includes(country);
  return turns > 0 && partisans > 0 && alive ? { country, partisans, turns } : undefined;
}
