import { attitudeOf, attitudeShare, ATTITUDE_LIMIT, borderShare, favourite } from './culture.ts';
import { claimantsIn } from './demography.ts';
import type { GameState } from './game.ts';
import type { CountryId, RegionId, World } from './model.ts';
import { PARTISAN_STRENGTH, uprising } from './partisans.ts';
import type { Dice } from './random.ts';
import { soldiersWorth } from './strength.ts';
import { welfareOf } from './welfare.ts';

/**
 * The chance a turn that a region rebels to join a country that surrounds it and that it likes
 * `ATTITUDE_LIMIT` points better than its holder.
 */
export const REBELLION_RATE = 0.6;

/**
 * The chance a turn that a region whose people are all of the nation of a destroyed country rebels to
 * bring it back.
 */
export const REVIVAL_RATE = 0.03;

/** The share of a region's people that takes up arms in its rebellion, all of them for one country. */
export const MILITIA_RATE = 0.01;

/** A region whose people rebelled as a turn ended. */
export interface Rebellion {
  readonly region: RegionId;
  /** The country its rebels fight to join, or to bring back. */
  readonly country: CountryId;
  readonly holder: CountryId;
}

/** A country a region may rebel for, and the chance that it does as a turn ends. */
interface Risk {
  readonly country: CountryId;
  readonly chance: number;
}

/**
 * The country `region` may rebel for as `state` stands, and the chance that it does as a turn ends:
 * the likelier of `joiningRisk` and `revivalRisk`, the first among equals. `undefined` without
 * either, and for a region whose people are up in arms already.
 */
export function mayRebel(state: GameState, world: World, region: RegionId): Risk | undefined {
  if (state.rebelling[region] !== undefined || uprising(state, region)) return undefined;
  const joining = joiningRisk(state, world, region);
  const revival = revivalRisk(state, region);
  return joining && revival && revival.chance > joining.chance ? revival : (joining ?? revival);
}

/**
 * The risk that `region` rebels to join its favourite, while its people like it better than the
 * holder, it holds a region next to it and promises a better life, its welfare and reputation
 * adding up to more than the holder's. The chance is `REBELLION_RATE` times the `borderShare` of the
 * favourite and the gap between the two attitudes over `ATTITUDE_LIMIT`. `undefined` for any other
 * region, and for one that would raise no militia.
 */
function joiningRisk(state: GameState, world: World, region: RegionId): Risk | undefined {
  const country = favourite(state, region);
  const holder = state.ownership[region];
  if (country === undefined || holder === undefined) return undefined;
  const gap = attitudeOf(state, region, country) - attitudeOf(state, region, holder);
  const share = borderShare(state, world, region, country);
  const appeal = (id: CountryId) => welfareOf(state, id) + (state.countries[id]?.reputation ?? 0);
  return gap > 0 &&
    militiaOf(state, region, country) > 0 &&
    share > 0 &&
    appeal(country) > appeal(holder)
    ? { country, chance: (REBELLION_RATE * share * gap) / ATTITUDE_LIMIT }
    : undefined;
}

/**
 * The risk that `region` rebels to bring a destroyed country back: the one of the largest nation its
 * `claimantsIn` it, by `REVIVAL_RATE` times the part of its people. `undefined` without one, and for
 * a region that would raise no militia.
 */
function revivalRisk(state: GameState, region: RegionId): Risk | undefined {
  const holders = new Set(Object.values(state.ownership));
  const country = claimantsIn(state, region).find((nation) => !holders.has(nation));
  if (country === undefined || militiaOf(state, region, country) === 0) return undefined;
  return { country, chance: REVIVAL_RATE * (state.nations[region]?.[country] ?? 0) };
}

/** The regions that rebel as `state` stands: each that `mayRebel` rolls, in the order of the map. */
export function rebellions(state: GameState, world: World, dice: Dice): Rebellion[] {
  const rebelled: Rebellion[] = [];
  for (const region of world.regions.keys()) {
    const risk = mayRebel(state, world, region);
    const holder = state.ownership[region];
    if (!risk || holder === undefined) continue;
    if (dice.roll() < risk.chance) rebelled.push({ region, country: risk.country, holder });
  }
  return rebelled;
}

/**
 * The people of `region` who take up arms for `country`, rounded down: by its `attitudeShare` for a
 * favourite that holds a region, and by the part of its nation for one among the `claimantsIn` it.
 */
function militiaOf(state: Rebels, region: RegionId, country: CountryId): number {
  const share =
    favourite(state, region) === country && Object.values(state.ownership).includes(country)
      ? attitudeShare(state, region, country)
      : claimantsIn(state, region).includes(country)
        ? (state.nations[region]?.[country] ?? 0)
        : 0;
  return Math.floor((state.population[region] ?? 0) * share * MILITIA_RATE);
}

/** What tells who rebels in a region. */
type Rebels = Pick<GameState, 'ownership' | 'population' | 'attitudes' | 'nations'>;

/**
 * The militia that fights for `region` as this turn ends, and for which country; `undefined` where
 * no rebellion is under way, and where one has come to nothing, as `militiaOf` gives no one for its
 * country any more.
 */
export function rebelsOf(
  state: Rebels & Pick<GameState, 'rebelling'>,
  region: RegionId,
): { readonly country: CountryId; readonly militia: number } | undefined {
  const country = state.rebelling[region];
  if (country === undefined) return undefined;
  const militia = militiaOf(state, region, country);
  return militia > 0 ? { country, militia } : undefined;
}

/**
 * The chance that a `militia` takes a region from a `garrison` at strength `defence`, a part of
 * which, any from none to all of it, goes over to the militia before they fight.
 */
export function rebelOdds(militia: number, garrison: number, defence: number): number {
  // The rebels win once more than `enough` go over, and outweigh what is left of the garrison.
  const worth = soldiersWorth(garrison, defence, PARTISAN_STRENGTH);
  const enough = (worth - militia) / (1 + defence / PARTISAN_STRENGTH);
  // The part that goes over is rounded to whole soldiers.
  return enough < 0 ? 1 : 1 - (Math.floor(enough) + 0.5) / garrison;
}
