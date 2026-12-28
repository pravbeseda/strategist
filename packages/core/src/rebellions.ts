import {
  ATTITUDE_LIMIT,
  attitudeOf,
  attitudeShare,
  borderShare,
  coolTowards,
  favourite,
} from './culture.ts';
import { spiedRegions } from './espionage.ts';
import { warBetween } from './game.ts';
import type { GameState, Sighting } from './game.ts';
import { standingMissions } from './missions.ts';
import type { CountryId, RegionId, World } from './model.ts';
import { PARTISAN_STRENGTH, uprising } from './partisans.ts';
import type { Dice } from './random.ts';
import { relationsOnReturn } from './relations.ts';
import { soldiersWorth } from './strength.ts';
import { levelsSpied, withTrainingSeen } from './training.ts';
import { maySign } from './treaties.ts';
import { welfareOf } from './welfare.ts';

/**
 * The chance a turn that a region rebels to join a country that surrounds it and that it likes
 * `ATTITUDE_LIMIT` points better than its holder.
 */
export const REBELLION_RATE = 0.6;

/** The share of a region's people that takes up arms in its rebellion, all of them for one country. */
export const MILITIA_RATE = 0.01;

/** A region whose people rebelled as a turn ended. */
export interface Rebellion {
  readonly region: RegionId;
  /** Its favourite, which its rebels fight to join. */
  readonly country: CountryId;
  readonly holder: CountryId;
}

/**
 * The country `region` may rebel to join as `state` stands, and the chance that it does as a turn
 * ends: its favourite, while its people like it better than the holder, it holds a region next to
 * it and promises a better life, its welfare and reputation adding up to more than the holder's.
 * The chance is `REBELLION_RATE` times the `borderShare` of the favourite and the gap between the
 * two attitudes over `ATTITUDE_LIMIT`.
 * `undefined` for any other region, and for one whose people are up in arms already or would raise
 * no militia.
 */
export function mayRebel(
  state: GameState,
  world: World,
  region: RegionId,
): { readonly country: CountryId; readonly chance: number } | undefined {
  if (state.rebelling[region] !== undefined || uprising(state, region)) return undefined;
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

/** The people of `region` who take up arms for `country`, by its `attitudeShare`, rounded down. */
function militiaOf(
  state: Pick<GameState, 'population' | 'attitudes'>,
  region: RegionId,
  country: CountryId,
): number {
  const share = attitudeShare(state, region, country);
  return Math.floor((state.population[region] ?? 0) * share * MILITIA_RATE);
}

/**
 * The militia that fights for `region` as this turn ends, and for which country; `undefined` where
 * no rebellion is under way, and where one has come to nothing: its country is the region's
 * favourite no more, or holds no region.
 */
export function rebelsOf(
  state: Pick<GameState, 'rebelling' | 'ownership' | 'population' | 'attitudes'>,
  region: RegionId,
): { readonly country: CountryId; readonly militia: number } | undefined {
  const country = state.rebelling[region];
  if (country === undefined || favourite(state, region) !== country) return undefined;
  const militia = militiaOf(state, region, country);
  const alive = Object.values(state.ownership).includes(country);
  return militia > 0 && alive ? { country, militia } : undefined;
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

/**
 * The country the player may give `region` back to this turn: the one it left by a rebellion as the
 * last turn ended, while the player holds it beside another, is at peace with that country, and
 * that country still holds a region.
 */
export function formerHolder(
  state: Pick<GameState, 'country' | 'joined' | 'ownership' | 'wars'>,
  region: RegionId,
): CountryId | undefined {
  const former = state.joined[region];
  if (former === undefined || state.ownership[region] !== state.country) return undefined;
  const holders = Object.values(state.ownership);
  return holders.includes(former) &&
    holders.filter((holder) => holder === state.country).length > 1 &&
    !warBetween(state, state.country, former)
    ? former
    : undefined;
}

/**
 * Gives `region` back to its `formerHolder` with the garrison that stands there: their relations
 * move as `relationsOnReturn` gives, and the region's people `coolTowards` the player. A rebellion
 * to join that country is over. The player's orders, recruitment and fort there are dropped, and so
 * are the missions and the offers of open borders that lose their border. The player remembers the
 * garrison as the last turn left it, and the spies of every country see by the borders that are
 * left. Throws `RangeError` for a region without a `formerHolder`.
 */
export function giveBack(state: GameState, world: World, region: RegionId): GameState {
  const former = formerHolder(state, region);
  if (former === undefined) {
    throw new RangeError(`${state.country} has no one to give "${region}" back to`);
  }
  const without = <T>(values: Readonly<Record<RegionId, T>>): Record<RegionId, T> =>
    Object.fromEntries(Object.entries(values).filter(([other]) => other !== region));
  const ownership = { ...state.ownership, [region]: former };
  const signing = (country: CountryId) =>
    maySign({ ...state, ownership }, world, state.country, country);
  const seen = {
    ...state.intel[state.country],
    [region]: { turn: state.turn, soldiers: state.army[region] ?? 0 },
  };
  return {
    ...state,
    ownership,
    joined: without(state.joined),
    givenBack: [...state.givenBack, region],
    rebelling: state.rebelling[region] === former ? without(state.rebelling) : state.rebelling,
    recruits: without(state.recruits),
    disbanding: without(state.disbanding),
    missions: standingMissions({ ...state, ownership }, world),
    offers: state.offers.filter(signing),
    offered: state.offered.filter(signing),
    orders: state.orders.filter(({ from, to }) => from !== region && to !== region),
    fortifying: state.fortifying.filter((other) => other !== region),
    attitudes: coolTowards(state.attitudes, region, state.country),
    relations: relationsOnReturn(state.relations, state.country, former),
    ...standingSightings(
      { ...state, ownership, intel: { ...state.intel, [state.country]: seen } },
      world,
    ),
  };
}

/**
 * What the countries know once the borders of `state` have moved within a turn: the garrisons and
 * the levels their spies see now, and what they saw this turn and see no more dated by the last
 * one, which left the garrisons as they are; nothing of a region a country holds.
 */
function standingSightings(
  state: Pick<GameState, 'turn' | 'countries' | 'ownership' | 'army' | 'intel' | 'seenTraining'>,
  world: World,
): Pick<GameState, 'intel' | 'seenTraining'> {
  const spied = spiedRegions(state, world);
  const intel = [...new Set([...Object.keys(state.intel), ...spied.keys()])].map(
    (country): [CountryId, Record<RegionId, Sighting>] => {
      const before = Object.entries(state.intel[country] ?? {})
        .filter(([region]) => state.ownership[region] !== country)
        .map(([region, { turn, soldiers }]): [RegionId, Sighting] => [
          region,
          { turn: Math.min(turn, state.turn - 1), soldiers },
        ]);
      const now = (spied.get(country) ?? []).map((region): [RegionId, Sighting] => [
        region,
        { turn: state.turn, soldiers: state.army[region] ?? 0 },
      ]);
      return [country, Object.fromEntries([...before, ...now])];
    },
  );
  return {
    intel: Object.fromEntries(intel.filter(([, seen]) => Object.keys(seen).length > 0)),
    seenTraining: withTrainingSeen(state.seenTraining, levelsSpied(state, spied, state.turn)),
  };
}
