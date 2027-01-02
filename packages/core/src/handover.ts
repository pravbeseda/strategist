import { leftOnGuard } from './abroad.ts';
import { ALLIANCE } from './alliance-rules.ts';
import { leftThisTurn, mayAlly } from './alliances.ts';
import { mayAsk } from './calls.ts';
import { coolTowards } from './culture.ts';
import { claimantsIn } from './demography.ts';
import { areAllied, isContested, sidesOf, warBetween } from './game.ts';
import type { GameState } from './game.ts';
import { standingMissions } from './missions.ts';
import type { CountryId, RegionId, World } from './model.ts';
import { JOINING_GRIEVANCE, relationsOnReturn, withGrievance } from './relations.ts';
import { standingSightings } from './sightings.ts';
import { maySign } from './treaties.ts';

/** Whether the player may part with `region`: it is theirs beside another. */
function mayPartWith(state: Pick<GameState, 'country' | 'ownership'>, region: RegionId): boolean {
  const own = Object.values(state.ownership).filter((holder) => holder === state.country);
  return state.ownership[region] === state.country && own.length > 1;
}

/**
 * The country that waits for the player to give it `region` this turn: the one it left by a
 * rebellion as the last turn ended, or the ally its people like best, where the player won it then,
 * while the player may part with it, is at peace with that country, allied with the ally still, and
 * that country still holds a region.
 */
export function heirOf(
  state: Pick<GameState, 'country' | 'joined' | 'spoils' | 'ownership' | 'wars' | 'relations'>,
  region: RegionId,
): CountryId | undefined {
  const ally = state.spoils[region];
  const heir = state.joined[region] ?? ally;
  if (heir === undefined || !mayPartWith(state, region)) return undefined;
  if (heir === ally && !areAllied(state, state.country, heir)) return undefined;
  return Object.values(state.ownership).includes(heir) && !warBetween(state, state.country, heir)
    ? heir
    : undefined;
}

/**
 * The countries the player may hand `region` over to, each once: its `heirOf` it, and while it is
 * not fought for its first owner and those its `claimantsIn` it give a claim, destroyed ones too.
 * Neither an enemy of the player has a claim, nor one whose alliance they have left this turn: the
 * record of a turn does not tell whether they did so before or after it got a region. None for a
 * region the player may not part with.
 */
export function heirsOf(state: GameState, world: World, region: RegionId): CountryId[] {
  if (!mayPartWith(state, region)) return [];
  const waiting = heirOf(state, region);
  const left = leftThisTurn(state);
  const claims = isContested(state, region)
    ? []
    : [world.ownership.get(region), ...claimantsIn(state, region)].filter(
        (heir) =>
          heir !== undefined &&
          heir !== state.country &&
          !warBetween(state, state.country, heir) &&
          !left.includes(heir),
      );
  return [...new Set([waiting, ...claims])].filter((heir) => heir !== undefined);
}

/** Whether the player's army stays on guard in `region` once they hand it over to `to`. */
export function staysOnGuard(
  state: Pick<GameState, 'country' | 'joined' | 'relations'>,
  region: RegionId,
  to: CountryId,
): boolean {
  return state.joined[region] === undefined && areAllied(state, state.country, to);
}

/**
 * Hands `region` over to `to`, one of its `heirsOf`, which lives again by it if it was destroyed:
 * their relations move as `relationsOnReturn` gives. The region goes with the garrison that stands
 * there, and its people `coolTowards` the player; where the player's army `staysOnGuard`, it guards
 * the region, and they do not. Another country that waited for the region as its `heirOf` resents it
 * as if the player had kept it. Its people rise against no one any more, and a rebellion to join
 * `to` is over. The player's orders, recruitment
 * and fort there are dropped, and so are the missions, the offers of open borders and of alliances
 * that lose their border and the calls for help that lose their way to the war. The player remembers
 * the garrison as the last turn left it, and the spies of every country see by the borders that are
 * left. Throws `RangeError` for any other country.
 */
export function handOver(
  state: GameState,
  world: World,
  region: RegionId,
  to: CountryId,
): GameState {
  if (!heirsOf(state, world, region).includes(to)) {
    throw new RangeError(`${state.country} may not hand "${region}" over to ${to}`);
  }
  const without = <T>(values: Readonly<Record<RegionId, T>>): Record<RegionId, T> =>
    Object.fromEntries(Object.entries(values).filter(([other]) => other !== region));
  const ownership = { ...state.ownership, [region]: to };
  const signing = (country: CountryId) =>
    maySign({ ...state, ownership }, world, state.country, country);
  const allying = (country: CountryId) =>
    mayAlly({ ...state, ownership }, world, state.country, country);
  const guarded = staysOnGuard(state, region, to);
  const { army, abroad } = guarded ? leftOnGuard(state, region, state.country) : state;
  const seen = {
    ...state.intel[state.country],
    [region]: { turn: state.turn, soldiers: army[region] ?? 0 },
  };
  const heir = heirOf(state, region);
  const passedOver =
    heir === undefined || heir === to
      ? state.relations
      : withGrievance(
          state.relations,
          sidesOf(state.country, heir),
          state.joined[region] === undefined ? ALLIANCE.keeping : JOINING_GRIEVANCE,
        );
  return {
    ...state,
    ownership,
    army,
    abroad,
    joined: without(state.joined),
    spoils: without(state.spoils),
    givenBack: [...state.givenBack, region],
    taken: without(state.taken),
    rebelling: state.rebelling[region] === to ? without(state.rebelling) : state.rebelling,
    recruits: without(state.recruits),
    disbanding: without(state.disbanding),
    missions: standingMissions({ ...state, ownership }, world),
    offers: state.offers.filter(signing),
    offered: state.offered.filter(signing),
    allianceOffers: state.allianceOffers.filter(allying),
    allianceOffered: state.allianceOffered.filter(allying),
    asked: state.asked.filter((help) => mayAsk({ ...state, ownership }, world, help)),
    orders: state.orders.filter(({ from, to: target }) => from !== region && target !== region),
    fortifying: state.fortifying.filter((other) => other !== region),
    attitudes: guarded ? state.attitudes : coolTowards(state.attitudes, region, state.country),
    relations: relationsOnReturn(passedOver, state.country, to),
    ...standingSightings(
      { ...state, ownership, army, intel: { ...state.intel, [state.country]: seen } },
      world,
    ),
  };
}
