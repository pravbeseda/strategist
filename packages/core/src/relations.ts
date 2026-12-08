import { countriesAtWar, enemies, sidesOf, warBetween } from './game.ts';
import type { GameState, Relation } from './game.ts';
import type { CountryId } from './model.ts';

/** The best relations two countries can have, and below 0 the worst. */
export const RELATIONS_LIMIT = 100;

/** What a war started takes from the relations of its two countries. */
export const WAR_GRIEVANCE = 40;

/** What a region one country takes from another takes from their relations. */
export const CAPTURE_GRIEVANCE = 5;

/** What a turn adds to the relations of two countries at peace that fight one same country. */
export const SHARED_ENEMY_GAIN = 3;

/** What a turn moves the relations of any other two countries at peace towards 0. */
export const RELATIONS_HEALING = 1;

/** The relations from which two countries are friendly, and below 0 hostile. */
export const FRIENDLY_RELATIONS = 50;

/** The relations short of which, either side of 0, two countries are neutral. */
const NEUTRAL_RELATIONS = 10;

/** Relations in a word, from the worst to the best. */
export type RelationsLevel = 'hostile' | 'strained' | 'neutral' | 'warm' | 'friendly';

/** The relations of `one` and `other`: 0 until something moves them. */
export function relationsBetween(
  state: Pick<GameState, 'relations'>,
  one: CountryId,
  other: CountryId,
): number {
  const [first, second] = sidesOf(one, other);
  const found = state.relations.find(({ sides }) => sides[0] === first && sides[1] === second);
  return found?.value ?? 0;
}

/** The word for relations of `value`. */
export function relationsLevel(value: number): RelationsLevel {
  if (value <= -FRIENDLY_RELATIONS) return 'hostile';
  if (value <= -NEUTRAL_RELATIONS) return 'strained';
  if (value < NEUTRAL_RELATIONS) return 'neutral';
  return value < FRIENDLY_RELATIONS ? 'warm' : 'friendly';
}

/**
 * The chance a turn gives a country that finds a target on a neighbour to declare war on it, from
 * `base`, the chance at relations of 0: a straight line up to twice the base at the worst
 * relations, and another down to nothing from `FRIENDLY_RELATIONS`.
 */
export function declarationChance(base: number, relations: number): number {
  const span = relations < 0 ? RELATIONS_LIMIT : FRIENDLY_RELATIONS;
  return base * Math.max(0, 1 - relations / span);
}

/** What a turn did between two countries, as far as their relations follow it. */
export interface TurnEvents {
  readonly battles: readonly {
    readonly attacker: CountryId;
    readonly defender: CountryId;
    readonly captured: boolean;
  }[];
  readonly declarations: readonly { readonly country: CountryId; readonly enemy: CountryId }[];
}

/**
 * The wars a turn started, each once, with the country that started it: whoever first attacked a
 * country at peace with it as the turn began, then whoever declared a war.
 */
export function warsStarted(
  before: Pick<GameState, 'wars'>,
  turn: TurnEvents,
): { aggressor: CountryId; target: CountryId }[] {
  const started = new Map<string, { aggressor: CountryId; target: CountryId }>();
  const start = (aggressor: CountryId, target: CountryId) => {
    const pair = sidesOf(aggressor, target).join();
    if (!started.has(pair)) started.set(pair, { aggressor, target });
  };
  for (const { attacker, defender } of turn.battles) {
    if (!warBetween(before, attacker, defender)) start(attacker, defender);
  }
  for (const { country, enemy } of turn.declarations) start(country, enemy);
  return [...started.values()];
}

/**
 * The relations a turn leaves, in the order of the pairs. `before` is the state it began in, `turn`
 * what it did and `after` the state it ends in. A war started, by a declaration or by a battle
 * between two countries at peace as the turn began, takes `WAR_GRIEVANCE` from its pair, once, and
 * each region one of a pair took from the other takes `CAPTURE_GRIEVANCE`. Then, by the wars the
 * turn ends with: a pair at war keeps its relations, a pair at peace whose countries are both at
 * war with one same country gains `SHARED_ENEMY_GAIN`, once however many they share, and any other
 * pair moves `RELATIONS_HEALING` towards 0. A value stays within `RELATIONS_LIMIT`, a pair at 0 is
 * left out, and so is a pair of a country that holds no region, save the player's.
 */
export function relationsAfter(
  before: Pick<GameState, 'relations' | 'wars'>,
  turn: TurnEvents,
  after: Pick<GameState, 'country' | 'wars' | 'ownership'>,
): Relation[] {
  const pairs = new Map<string, Relation>(
    before.relations.map((relation) => [relation.sides.join(), relation]),
  );
  const move = (sides: Relation['sides'], change: number) => {
    const value = (pairs.get(sides.join())?.value ?? 0) + change;
    pairs.set(sides.join(), {
      sides,
      value: Math.max(-RELATIONS_LIMIT, Math.min(RELATIONS_LIMIT, value)),
    });
  };

  for (const { attacker, defender, captured } of turn.battles) {
    if (captured) move(sidesOf(attacker, defender), -CAPTURE_GRIEVANCE);
  }
  for (const { aggressor, target } of warsStarted(before, turn)) {
    move(sidesOf(aggressor, target), -WAR_GRIEVANCE);
  }

  const atWar = new Set(after.wars.map(({ sides }) => sides.join()));
  const sharing = new Map<string, Relation['sides']>();
  for (const country of countriesAtWar(after)) {
    const foes = enemies(after, country);
    for (const [index, one] of foes.entries()) {
      for (const other of foes.slice(index + 1)) {
        const sides = sidesOf(one, other);
        if (!atWar.has(sides.join())) sharing.set(sides.join(), sides);
      }
    }
  }
  for (const [key, { sides, value }] of pairs) {
    if (atWar.has(key) || sharing.has(key)) continue;
    move(sides, -Math.sign(value) * Math.min(RELATIONS_HEALING, Math.abs(value)));
  }
  for (const sides of sharing.values()) move(sides, SHARED_ENEMY_GAIN);

  const inGame = new Set([after.country, ...Object.values(after.ownership)]);
  return [...pairs]
    .filter(([, { sides, value }]) => value !== 0 && sides.every((side) => inGame.has(side)))
    .sort(([one], [other]) => (one < other ? -1 : 1))
    .map(([, relation]) => relation);
}
