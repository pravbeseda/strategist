import { attitudeShare, favourite } from './culture.ts';
import type { GameState } from './game.ts';
import type { CountryId, RegionId } from './model.ts';

/** The share of a region's people that rises for its favourite each turn it rises. */
export const PARTISAN_RATE = 0.001;

/** The turns a region rises, from the turn it is taken. */
export const PARTISAN_TURNS = 4;

/** A partisan's or a rebel's strength: a soldier's, with no fort, own land or reputation to it. */
export const PARTISAN_STRENGTH = 1;

/** The rising of a region as a turn ends. */
export interface Uprising {
  /** The region's favourite, for which its partisans fight. */
  readonly country: CountryId;
  /** The partisans that rise as this turn ends. */
  readonly partisans: number;
  /** The turns that still end in a rising, this one among them. */
  readonly turns: number;
}

/**
 * The rising of `region` as `state` stands: for `PARTISAN_TURNS` turns from the one `state.taken`
 * holds, while its favourite is not its holder and still holds a region, `PARTISAN_RATE` of its
 * people, times the favourite's `attitudeShare`, rounded down, rise each turn;
 * `undefined` for any other region and for one whose people raise no partisan.
 */
export function uprising(
  state: Pick<GameState, 'turn' | 'taken' | 'ownership' | 'population' | 'attitudes'>,
  region: RegionId,
): Uprising | undefined {
  const taken = state.taken[region];
  const country = favourite(state, region);
  if (taken === undefined || country === undefined) return undefined;
  if (state.ownership[region] === country) return undefined;
  const turns = taken + PARTISAN_TURNS - state.turn;
  const share = attitudeShare(state, region, country);
  const partisans = Math.floor((state.population[region] ?? 0) * share * PARTISAN_RATE);
  const alive = Object.values(state.ownership).includes(country);
  return turns > 0 && partisans > 0 && alive ? { country, partisans, turns } : undefined;
}
