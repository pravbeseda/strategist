import { nationShares } from './culture.ts';
import type { GameState } from './game.ts';
import type { CountryId, RegionId, World } from './model.ts';
import type { Dice } from './random.ts';
import { welfareOf } from './welfare.ts';

/** The share of a region's largest nation that rises against its garrison each turn it rises. */
export const PARTISAN_RATE = 0.001;

/** The turns a region rises, from the turn it is taken or the first of its rebellion. */
export const PARTISAN_TURNS = 4;

/** A partisan's strength: a soldier's, with no fort, no own land and no reputation to it. */
export const PARTISAN_STRENGTH = 1;

/** The chance a turn that a region that may rebel does. */
export const REBELLION_CHANCE = 0.1;

/** The rising of a region as a turn ends. */
export interface Uprising {
  /** The country of the region's largest nation, for which its partisans fight. */
  readonly country: CountryId;
  /** The partisans that rise as this turn ends. */
  readonly partisans: number;
  /** The turns that still end in a rising, this one among them. */
  readonly turns: number;
}

/**
 * The rising of `region` as `state` stands: for `PARTISAN_TURNS` turns from the one `state.taken`
 * holds, while its largest nation is not its holder's and its country still holds a region,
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

/** A region whose people rebelled as a turn ended. */
export interface Rebellion {
  readonly region: RegionId;
  /** The country of its largest nation, which its partisans fight to join. */
  readonly country: CountryId;
  readonly holder: CountryId;
}

/**
 * The country `region` may rebel to join as `state` stands: that of its largest nation, while it is
 * not the holder, holds a region next to it and promises a better life, its welfare and reputation
 * adding up to more than the holder's; `undefined` for any other region, and for one whose people
 * rise already or would raise no partisan.
 */
export function rebelsFor(state: GameState, world: World, region: RegionId): CountryId | undefined {
  if (uprising(state, region)) return undefined;
  const country = uprising({ ...state, taken: { [region]: state.turn } }, region)?.country;
  const holder = state.ownership[region];
  if (country === undefined || holder === undefined) return undefined;
  const neighbours = [...(world.neighbours.get(region) ?? [])];
  const appeal = (id: CountryId) => welfareOf(state, id) + (state.countries[id]?.reputation ?? 0);
  return neighbours.some((neighbour) => state.ownership[neighbour] === country) &&
    appeal(country) > appeal(holder)
    ? country
    : undefined;
}

/**
 * The regions that rebel as `state` stands: each region `rebelsFor` gives a country rolls, in the
 * order of the map, and rebels when the roll falls below `REBELLION_CHANCE`.
 */
export function rebellions(state: GameState, world: World, dice: Dice): Rebellion[] {
  const rebelled: Rebellion[] = [];
  for (const region of world.regions.keys()) {
    const country = rebelsFor(state, world, region);
    const holder = state.ownership[region];
    if (country === undefined || holder === undefined) continue;
    if (dice.roll() < REBELLION_CHANCE) rebelled.push({ region, country, holder });
  }
  return rebelled;
}
