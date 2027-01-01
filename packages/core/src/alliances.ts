import { ALLIANCE } from './alliance-rules.ts';
import { alliesOf, areAllied, armiesAbroad, enemies, sidesOf, warBetween } from './game.ts';
import type { Alliance, GameState, Relation } from './game.ts';
import type { CountryId, RegionId, World } from './model.ts';
import { between } from './random.ts';
import type { Dice } from './random.ts';
import { allianceOf, relationsBetween, relationsOnLeaving, withRelations } from './relations.ts';
import { neighbourCountries } from './trade.ts';
import { esteem } from './treaties.ts';
import type { TrustState } from './treaties.ts';

/**
 * The chance that `country` agrees to an alliance with `other`: it rises with their relations as
 * `ALLIANCE.trust` tells, times what the reputation of `other` leaves.
 */
export function allianceChance(state: TrustState, country: CountryId, other: CountryId): number {
  const { from, full } = ALLIANCE.trust;
  return between(relationsBetween(state, country, other), from, full) * esteem(state, other);
}

/** The chance that `country` agrees to the player's offer; one that offered the same is certain to. */
export function allianceOfferChance(
  state: TrustState & Pick<GameState, 'country' | 'allianceOffered'>,
  country: CountryId,
): number {
  return state.allianceOffered.includes(country)
    ? 1
    : allianceChance(state, country, state.country);
}

/** What tells whether two countries may ally. */
type Free = Pick<GameState, 'wars' | 'relations'>;

/**
 * Whether `one` and `other` may sign an alliance: neighbours at peace that are not allied yet, nor
 * parted or refused one in the last `ALLIANCE.pause` turns, each with room for one more ally.
 */
export function mayAlly(
  state: Free & Pick<GameState, 'ownership'>,
  world: World,
  one: CountryId,
  other: CountryId,
): boolean {
  return neighbourCountries(state, world, one).has(other) && areFree(state, one, other);
}

/** Whether nothing between `one` and `other` but the want of a common border keeps them from it. */
export function areFree(state: Free, one: CountryId, other: CountryId): boolean {
  return (
    !warBetween(state, one, other) &&
    allianceOf(state, one, other) === undefined &&
    haveRoom(state, one, other)
  );
}

/** Whether `one` and `other` have room for one more ally each. */
export function haveRoom(
  state: Pick<GameState, 'relations'>,
  one: CountryId,
  other: CountryId,
): boolean {
  return [one, other].every((side) => alliesOf(state, side).length < ALLIANCE.most);
}

/**
 * Offers `country` an alliance, which it answers as the turn ends. Throws `RangeError` for a country
 * the player `mayAlly` with no more.
 */
export function offerAlliance(state: GameState, world: World, country: CountryId): GameState {
  if (!mayAlly(state, world, state.country, country)) {
    throw new RangeError(`${state.country} may sign no alliance with ${country}`);
  }
  if (state.allianceOffers.includes(country)) return state;
  return { ...state, allianceOffers: [...state.allianceOffers, country] };
}

/** Takes back the offer to `country`; without one the state stays as it is. */
export function withdrawAllianceOffer(state: GameState, country: CountryId): GameState {
  if (!state.allianceOffers.includes(country)) return state;
  return { ...state, allianceOffers: state.allianceOffers.filter((other) => other !== country) };
}

/**
 * Ends the player's alliance with `country` at once, as `partedWith` gives: for `ALLIANCE.leaving`,
 * or what it costs not to help where the player owes an answer or help. Throws `RangeError` where
 * there is none, or where the player has only just agreed to help.
 */
export function leaveAlliance(state: GameState, country: CountryId): GameState {
  if (!mayLeave(state, country)) {
    throw new RangeError(`${state.country} may leave no alliance with ${country}`);
  }
  const owes = (list: readonly { readonly country: CountryId }[]) =>
    list.some((other) => other.country === country);
  return partedWith(
    state,
    country,
    owes(state.pledges)
      ? ALLIANCE.breaking
      : owes(state.calls.filter(({ obliged }) => obliged))
        ? ALLIANCE.refusing
        : ALLIANCE.leaving,
  );
}

/** Whether the player may leave an alliance with `country`: not one they agreed to help this turn. */
export function mayLeave(
  state: Pick<GameState, 'country' | 'relations' | 'answered'>,
  country: CountryId,
): boolean {
  return (
    areAllied(state, state.country, country) &&
    !state.answered.some((answer) => answer.country === country && answer.agreed)
  );
}

/**
 * The state once the player's alliance with `country` is over, which takes `cost` from their
 * relations. It drops the player's orders into its regions, which would attack them now, and out of
 * them, but for those that lead home, the forts ordered beside its guards, and what the two asked of
 * each other.
 */
export function partedWith(state: GameState, country: CountryId, cost: number): GameState {
  const sides = sidesOf(state.country, country);
  const holderOf = (region: RegionId) => state.ownership[region];
  const ofOthers = <T extends { readonly country: CountryId }>(list: readonly T[]) =>
    list.filter((other) => other.country !== country);
  return {
    ...state,
    relations: relationsOnLeaving(state.relations, sides, state.turn, cost),
    orders: state.orders.filter(
      ({ from, to }) =>
        holderOf(to) !== country && (holderOf(from) !== country || holderOf(to) === state.country),
    ),
    fortifying: state.fortifying.filter(
      (region) => armiesAbroad(state, region)[country] === undefined,
    ),
    calls: ofOthers(state.calls),
    pledges: ofOthers(state.pledges),
    asked: ofOthers(state.asked),
  };
}

/** The countries whose alliance the player has left this turn. */
export function leftThisTurn(
  state: Pick<GameState, 'turn' | 'country' | 'relations'>,
): CountryId[] {
  return state.relations.flatMap(({ sides, alliance }) =>
    sides.includes(state.country) && alliance?.kind === 'ended' && alliance.since === state.turn
      ? sides.filter((side) => side !== state.country)
      : [],
  );
}

/** What a turn did to the alliances. */
export interface AllianceEvents {
  /**
   * The answers to the player's offers, in the order given; one dropped by a war, a lost border or
   * the want of room for one more ally has none.
   */
  readonly allianceAnswers: readonly { readonly country: CountryId; readonly agreed: boolean }[];
  /** The alliances a country the AI plays left. */
  readonly departures: readonly { readonly country: CountryId; readonly partner: CountryId }[];
  /** The pairs that allied, the player's among them, for the turn that begins. */
  readonly allied: readonly Relation['sides'][];
}

/** The chance a turn that an alliance at `relations` ends, no enemy of both making it needed. */
function leavingChance(relations: number): number {
  const { most, least, trust } = ALLIANCE.leaves;
  return Math.max(least, most * (1 - between(relations, 0, trust)));
}

/**
 * The alliances as a turn ends: `played` is the state the player ended it in, `after` the one it
 * leaves, its turn the one that begins. The ends and the refusals of `ALLIANCE.pause` turns ago are
 * forgotten. Then each alliance without a common enemy ends by its `leavingChance`, left by the side
 * the AI plays, the first of two, unless that waits for an answer of the player or for help pledged.
 * Last, the pairs that `mayAlly`, in the order of their ids: a country the player made an offer answers
 * it by the `allianceOfferChance` of `played`, any other offers the player an alliance for the turn
 * that begins with `ALLIANCE.signs` of its `allianceChance`, and two the AI plays sign one with as much
 * of theirs, by the reputations of both.
 */
export function alliancesAfter(
  played: GameState,
  after: GameState,
  world: World,
  dice: Dice,
): AllianceEvents & Pick<GameState, 'relations' | 'allianceOffered'> {
  const player = after.country;
  let { relations } = after;
  const change = (sides: Relation['sides'], alliance?: Alliance) => {
    relations = withRelations(relations, [[sides, { alliance }]]);
  };

  const departures: { country: CountryId; partner: CountryId }[] = [];
  const waiting = new Set(
    [...after.calls, ...after.pledges, ...after.petitions].map(({ country }) => country),
  );
  for (const { sides, alliance } of after.relations) {
    if (!alliance) continue;
    const [one, other] = sides;
    if (alliance.kind !== 'standing') {
      if (after.turn - alliance.since >= ALLIANCE.pause) change(sides);
      continue;
    }
    const foes = new Set(enemies(after, one));
    if (enemies(after, other).some((enemy) => foes.has(enemy))) continue;
    if (sides.includes(player) && waiting.has(one === player ? other : one)) continue;
    if (dice.roll() >= leavingChance(relationsBetween(after, one, other))) continue;
    departures.push(
      one === player ? { country: other, partner: one } : { country: one, partner: other },
    );
    relations = relationsOnLeaving(relations, sides, played.turn);
  }

  const answers = new Map<CountryId, boolean>();
  const allianceOffered: CountryId[] = [];
  const allied: Relation['sides'][] = [];
  const ally = (sides: Relation['sides']) => {
    allied.push(sides);
    change(sides, { kind: 'standing', since: after.turn });
  };
  for (const one of [...world.countries.keys()].sort()) {
    for (const other of [...neighbourCountries(after, world, one)].sort()) {
      if (one > other || !areFree({ wars: after.wars, relations }, one, other)) continue;
      const sides = sidesOf(one, other);
      if (one !== player && other !== player) {
        const chance = allianceChance(after, one, other) * esteem(after, one);
        if (dice.roll() < ALLIANCE.signs * chance) ally(sides);
        continue;
      }
      const country = one === player ? other : one;
      if (played.allianceOffers.includes(country)) {
        const agreed = dice.roll() < allianceOfferChance(played, country);
        answers.set(country, agreed);
        if (agreed) ally(sides);
        else change(sides, { kind: 'refused', since: played.turn });
      } else if (dice.roll() < ALLIANCE.signs * allianceChance(after, country, player)) {
        allianceOffered.push(country);
      }
    }
  }
  return {
    relations,
    // A later pair may have taken the last room of either side.
    allianceOffered: allianceOffered.filter((country) =>
      areFree({ wars: after.wars, relations }, country, player),
    ),
    allianceAnswers: played.allianceOffers.flatMap((country) => {
      const agreed = answers.get(country);
      return agreed === undefined ? [] : [{ country, agreed }];
    }),
    departures,
    allied,
  };
}
