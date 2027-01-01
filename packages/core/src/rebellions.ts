import { leftOnGuard } from './abroad.ts';
import { mayAlly } from './alliances.ts';
import {
  ATTITUDE_LIMIT,
  attitudeOf,
  attitudeShare,
  borderShare,
  coolTowards,
  favourite,
} from './culture.ts';
import { areAllied, warBetween } from './game.ts';
import type { GameState } from './game.ts';
import { standingMissions } from './missions.ts';
import type { CountryId, RegionId, World } from './model.ts';
import { PARTISAN_STRENGTH, uprising } from './partisans.ts';
import type { Dice } from './random.ts';
import { relationsOnReturn } from './relations.ts';
import { standingSightings } from './sightings.ts';
import { soldiersWorth } from './strength.ts';
import { neighbourCountries } from './trade.ts';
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
 * The country the player may give `region` to this turn: the one it left by a rebellion as the last
 * turn ended, or the ally its people like best, where the player won it then, while the player holds
 * it beside another, is at peace with that country, allied with the ally still, and that country
 * still holds a region.
 */
export function heirOf(
  state: Pick<GameState, 'country' | 'joined' | 'spoils' | 'ownership' | 'wars' | 'relations'>,
  region: RegionId,
): CountryId | undefined {
  const ally = state.spoils[region];
  const heir = state.joined[region] ?? ally;
  if (heir === undefined || state.ownership[region] !== state.country) return undefined;
  if (heir === ally && !areAllied(state, state.country, heir)) return undefined;
  const holders = Object.values(state.ownership);
  return holders.includes(heir) &&
    holders.filter((holder) => holder === state.country).length > 1 &&
    !warBetween(state, state.country, heir)
    ? heir
    : undefined;
}

/**
 * Gives `region` to its `heirOf` it: their relations move as `relationsOnReturn` gives. One that had
 * joined the player goes back with the garrison that stands there, and its people `coolTowards` the
 * player; in one won for an ally the player's army stays and guards it. A rebellion to join that
 * country is over. The player's orders, recruitment and fort there are dropped, and so are the
 * missions, the offers of open borders and of alliances and the calls for help that lose their
 * border. The player remembers the garrison as the last turn left it, and the spies of every country see by the borders
 * that are left. Throws `RangeError` for a region without one to give it to.
 */
export function giveBack(state: GameState, world: World, region: RegionId): GameState {
  const heir = heirOf(state, region);
  if (heir === undefined) {
    throw new RangeError(`${state.country} has no one to give "${region}" to`);
  }
  const without = <T>(values: Readonly<Record<RegionId, T>>): Record<RegionId, T> =>
    Object.fromEntries(Object.entries(values).filter(([other]) => other !== region));
  const ownership = { ...state.ownership, [region]: heir };
  const signing = (country: CountryId) =>
    maySign({ ...state, ownership }, world, state.country, country);
  const allying = (country: CountryId) =>
    mayAlly({ ...state, ownership }, world, state.country, country);
  const callable = (country: CountryId) =>
    areAllied(state, state.country, country) ||
    neighbourCountries({ ownership }, world, state.country).has(country);
  const won = state.spoils[region] !== undefined;
  const { army, abroad } = won ? leftOnGuard(state, region, state.country) : state;
  const seen = {
    ...state.intel[state.country],
    [region]: { turn: state.turn, soldiers: army[region] ?? 0 },
  };
  return {
    ...state,
    ownership,
    army,
    abroad,
    joined: without(state.joined),
    spoils: without(state.spoils),
    givenBack: [...state.givenBack, region],
    rebelling: state.rebelling[region] === heir ? without(state.rebelling) : state.rebelling,
    recruits: without(state.recruits),
    disbanding: without(state.disbanding),
    missions: standingMissions({ ...state, ownership }, world),
    offers: state.offers.filter(signing),
    offered: state.offered.filter(signing),
    allianceOffers: state.allianceOffers.filter(allying),
    allianceOffered: state.allianceOffered.filter(allying),
    asked: state.asked.filter(({ country }) => callable(country)),
    orders: state.orders.filter(({ from, to }) => from !== region && to !== region),
    fortifying: state.fortifying.filter((other) => other !== region),
    attitudes: won ? state.attitudes : coolTowards(state.attitudes, region, state.country),
    relations: relationsOnReturn(state.relations, state.country, heir),
    ...standingSightings(
      { ...state, ownership, army, intel: { ...state.intel, [state.country]: seen } },
      world,
    ),
  };
}
