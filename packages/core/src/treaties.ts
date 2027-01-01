import { REPUTATION_LIMIT, sidesOf, warBetween } from './game.ts';
import type { Borders, GameState, Relation } from './game.ts';
import type { CountryId, World } from './model.ts';
import { between } from './random.ts';
import type { Dice } from './random.ts';
import {
  allianceOf,
  bordersOf,
  FRIENDLY_RELATIONS,
  hasOpenBorders,
  relationsBetween,
  withRelations,
} from './relations.ts';
import { neighbourCountries } from './trade.ts';

/** The turns after a refusal or a closing in which two countries sign no treaty of open borders. */
export const BORDERS_PAUSE = 8;

/** The turns after a closing in which a war on the other is still a betrayal. */
export const BETRAYAL_TURNS = 4;

/** The part of its chance to agree with which a country the AI plays offers a treaty in a turn. */
export const AI_OFFER_RATE = 0.02;

/** The chance a turn that it closes its borders with a partner it has no trust in left. */
export const AI_CLOSING_RATE = 0.05;

/** The relations, below 0, at which it has none in any partner. */
export const AI_CLOSING_RELATIONS = -40;

/** What the trust of others in `country` follows. */
export type TrustState = Pick<GameState, 'turn' | 'wars' | 'relations' | 'countries'>;

/** What its reputation leaves `country` of the trust of others: the square of what it is short of the worst. */
export function esteem(state: Pick<GameState, 'countries'>, country: CountryId): number {
  return (1 - Math.abs(state.countries[country]?.reputation ?? 0) / REPUTATION_LIMIT) ** 2;
}

/**
 * The chance that `country` agrees to open its borders with `other`: it rises with their relations,
 * from none at 0 to a certainty between friends, times what the reputation of `other` leaves.
 */
export function agreementChance(state: TrustState, country: CountryId, other: CountryId): number {
  return (
    between(relationsBetween(state, country, other), 0, FRIENDLY_RELATIONS) * esteem(state, other)
  );
}

/** The chance that `country` agrees to the player's offer; one that offered the same is certain to. */
export function offerChance(
  state: TrustState & Pick<GameState, 'country' | 'offered'>,
  country: CountryId,
): number {
  return state.offered.includes(country) ? 1 : agreementChance(state, country, state.country);
}

/**
 * Whether `one` and `other` may sign a treaty of open borders: neighbours at peace whose borders are
 * not open yet, nor closed or refused in the last `BORDERS_PAUSE` turns.
 */
export function maySign(
  state: Pick<GameState, 'wars' | 'relations' | 'ownership'>,
  world: World,
  one: CountryId,
  other: CountryId,
): boolean {
  return neighbourCountries(state, world, one).has(other) && areFree(state, one, other);
}

/** Whether nothing between `one` and `other` but the want of a common border keeps them from signing. */
function areFree(
  state: Pick<GameState, 'wars' | 'relations'>,
  one: CountryId,
  other: CountryId,
): boolean {
  return !warBetween(state, one, other) && bordersOf(state, one, other) === undefined;
}

/**
 * Offers `country` open borders, which it answers as the turn ends. Throws `RangeError` for a
 * country the player `maySign` no treaty with.
 */
export function offerBorders(state: GameState, world: World, country: CountryId): GameState {
  if (!maySign(state, world, state.country, country)) {
    throw new RangeError(`${state.country} may sign no treaty with ${country}`);
  }
  if (state.offers.includes(country)) return state;
  return { ...state, offers: [...state.offers, country] };
}

/** Takes back the offer to `country`; without one the state stays as it is. */
export function withdrawOffer(state: GameState, country: CountryId): GameState {
  if (!state.offers.includes(country)) return state;
  return { ...state, offers: state.offers.filter((other) => other !== country) };
}

/**
 * Closes the borders of the player with `country` at once. Throws `RangeError` where they are not
 * open.
 */
export function closeBorders(state: GameState, country: CountryId): GameState {
  if (!hasOpenBorders(state, state.country, country)) {
    throw new RangeError(`${state.country} has no open borders with ${country}`);
  }
  const closed: Borders = { kind: 'closed', since: state.turn };
  return {
    ...state,
    relations: withRelations(state.relations, [
      [sidesOf(state.country, country), { borders: closed }],
    ]),
  };
}

/** The countries the player has closed their borders with this turn. */
export function closedThisTurn(
  state: Pick<GameState, 'turn' | 'country' | 'relations'>,
): CountryId[] {
  return state.relations.flatMap(({ sides, borders }) =>
    sides.includes(state.country) && borders?.kind === 'closed' && borders.since === state.turn
      ? sides.filter((side) => side !== state.country)
      : [],
  );
}

/**
 * Whether a war between `one` and `other` at `turn` betrays a treaty or an alliance: it stands, or
 * was ended, by either, no more than `BETRAYAL_TURNS` ago.
 */
export function isBetrayal(
  state: Pick<GameState, 'turn' | 'relations'>,
  one: CountryId,
  other: CountryId,
): boolean {
  return [bordersOf(state, one, other), allianceOf(state, one, other)].some((treaty) => {
    if (treaty?.kind === 'open' || treaty?.kind === 'standing') return true;
    const broken = treaty?.kind === 'closed' || treaty?.kind === 'ended';
    return broken && state.turn - treaty.since <= BETRAYAL_TURNS;
  });
}

/** What a turn did to the treaties of open borders. */
export interface TreatyEvents {
  /** The answers to the player's offers, in the order given; one a war or a lost border dropped has none. */
  readonly answers: readonly { readonly country: CountryId; readonly agreed: boolean }[];
  /** The borders a country the AI plays closed with a partner. */
  readonly closings: readonly { readonly country: CountryId; readonly partner: CountryId }[];
  /** The pairs that opened their borders, the player's among them, for the turn that begins. */
  readonly opened: readonly Relation['sides'][];
}

/**
 * The treaties as a turn ends: `played` is the state the player ended it in, `after` the one it
 * leaves, its turn the one that begins. A treaty across no common border lapses, and so do the
 * closings and the refusals of `BORDERS_PAUSE` turns ago. Then each country the AI plays closes its
 * borders with a partner by a chance that rises to `AI_CLOSING_RATE` as the partner's reputation and
 * their relations below 0 fall. Last, the pairs that `maySign`, in the order of their ids: a country
 * the player made an offer answers it by the `offerChance` of `played`, any other offers the player a
 * treaty for the turn that begins with `AI_OFFER_RATE` of its `agreementChance`, and two the AI
 * plays sign one with as much of theirs, by the reputations of both.
 */
export function treatiesAfter(
  played: GameState,
  after: GameState,
  world: World,
  dice: Dice,
): TreatyEvents & Pick<GameState, 'relations' | 'offered'> {
  const player = after.country;
  const changes = new Map<string, [Relation['sides'], Pick<Relation, 'borders'>]>();
  const change = (sides: Relation['sides'], borders?: Borders) =>
    changes.set(sides.join(), [sides, { borders }]);
  const neighbours = new Map(
    [...world.countries.keys()]
      .sort()
      .map((country) => [country, neighbourCountries(after, world, country)] as const),
  );

  const closings: { country: CountryId; partner: CountryId }[] = [];
  for (const { sides, borders } of after.relations) {
    if (!borders) continue;
    const [one, other] = sides;
    if (borders.kind !== 'open') {
      if (after.turn - borders.since >= BORDERS_PAUSE) change(sides);
      continue;
    }
    if (!neighbours.get(one)?.has(other)) {
      change(sides);
      continue;
    }
    const relations = between(relationsBetween(after, one, other), AI_CLOSING_RELATIONS, 0);
    for (const [country, partner] of [
      [one, other],
      [other, one],
    ] as const) {
      if (country === player) continue;
      if (dice.roll() >= AI_CLOSING_RATE * (1 - esteem(after, partner) * relations)) continue;
      closings.push({ country, partner });
      change(sides, { kind: 'closed', since: played.turn });
      break;
    }
  }

  const answers = new Map<CountryId, boolean>();
  const offered: CountryId[] = [];
  const opened: Relation['sides'][] = [];
  const open = (sides: Relation['sides']) => {
    opened.push(sides);
    change(sides, { kind: 'open', since: after.turn });
  };
  const standing = { ...after, relations: withRelations(after.relations, [...changes.values()]) };
  for (const [one, others] of neighbours) {
    for (const other of [...others].sort()) {
      if (one > other || !areFree(standing, one, other)) continue;
      const sides = sidesOf(one, other);
      if (one !== player && other !== player) {
        const chance = agreementChance(after, one, other) * esteem(after, one);
        if (dice.roll() < AI_OFFER_RATE * chance) open(sides);
        continue;
      }
      const country = one === player ? other : one;
      if (played.offers.includes(country)) {
        const agreed = dice.roll() < offerChance(played, country);
        answers.set(country, agreed);
        if (agreed) open(sides);
        else change(sides, { kind: 'refused', since: played.turn });
      } else if (dice.roll() < AI_OFFER_RATE * agreementChance(after, country, player)) {
        offered.push(country);
      }
    }
  }
  return {
    relations: withRelations(after.relations, [...changes.values()]),
    offered,
    answers: played.offers.flatMap((country) => {
      const agreed = answers.get(country);
      return agreed === undefined ? [] : [{ country, agreed }];
    }),
    closings,
    opened,
  };
}
