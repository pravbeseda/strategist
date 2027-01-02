import { ALLIANCE } from './alliance-rules.ts';
import {
  areAllied,
  countriesAtWar,
  enemies,
  relationOf,
  sidesOf,
  TURNS_PER_YEAR,
  WAR_CHANCE,
  warBetween,
} from './game.ts';
import type { Alliance, Borders, GameState, Relation } from './game.ts';
import type { CountryId } from './model.ts';

/** The best relations two countries can have, and below 0 the worst. */
export const RELATIONS_LIMIT = 100;

/** The most the years of peace add, a point each, short of what makes two countries friendly. */
export const PEACE_RELATIONS_LIMIT = 30;

/** The most the years of open borders give, on top of that. */
export const OPEN_BORDERS_LIMIT = 5;

/** What a war started takes from the relations of its two countries. */
export const WAR_GRIEVANCE = 40;

/** What a region one country takes from another takes from their relations. */
export const CAPTURE_GRIEVANCE = 5;

/** What a region that leaves one country for another by a rebellion takes from their relations. */
export const JOINING_GRIEVANCE = 20;

/** What a region given back adds to the relations of the two countries. */
export const RETURN_GRATITUDE = 20;

/** The most the regions given back add to the relations of the two countries. */
export const GRATITUDE_LIMIT = 50;

/** What a turn at peace takes off a grievance. */
export const GRIEVANCE_HEALING = 1;

/** The turns of truce that follow a war, by `truceTurnsLeft`. */
export const TRUCE_TURNS = 8;

/** What a turn adds to the relations of two countries at peace that fight one same country. */
export const SHARED_ENEMY_GAIN = 3;

/** The most the enemies two countries share add to their relations. */
export const SHARED_ENEMY_LIMIT = 50;

/**
 * What a turn of a mission adds to the relations of the two countries, and a turn without takes.
 */
export const MISSION_GAIN = 1;

/**
 * The most a mission adds to the relations of the two countries; each may keep one with the other.
 */
export const MISSION_LIMIT = 20;

/** The relations from which two countries are friendly, and no longer declare war on each other. */
export const FRIENDLY_RELATIONS = 40;

/** The relations down from which two countries are hostile. */
export const HOSTILE_RELATIONS = -50;

/** The grade of the relations of two countries. */
export type RelationsLevel = 'hostile' | 'neutral' | 'friendly';

/** One of the reasons two countries stand as they do, and the points it adds or, below 0, takes. */
export interface RelationsReason {
  /** `ownMission` is that of the country named first, `theirMission` that of the other. */
  readonly kind:
    | 'peace'
    | 'openBorders'
    | 'alliance'
    | 'sideBySide'
    | 'sharedEnemy'
    | 'gratitude'
    | 'ownMission'
    | 'theirMission'
    | 'grievance';
  readonly value: number;
}

/** What stands of a treaty of open borders between `one` and `other`. */
export function bordersOf(
  state: Pick<GameState, 'relations'>,
  one: CountryId,
  other: CountryId,
): Borders | undefined {
  return relationOf(state, one, other)?.borders;
}

/** Whether a treaty keeps the borders of `one` and `other` open. */
export function hasOpenBorders(
  state: Pick<GameState, 'relations'>,
  one: CountryId,
  other: CountryId,
): boolean {
  return bordersOf(state, one, other)?.kind === 'open';
}

/** What stands of an alliance between `one` and `other`. */
export function allianceOf(
  state: Pick<GameState, 'relations'>,
  one: CountryId,
  other: CountryId,
): Alliance | undefined {
  return relationOf(state, one, other)?.alliance;
}

/** `relations` with what `changes` give each pair, in the order of the pairs. */
export function withRelations(
  relations: readonly Relation[],
  changes: readonly (readonly [Relation['sides'], Partial<Omit<Relation, 'sides'>>])[],
): Relation[] {
  const pairs = new Map(relations.map((relation) => [relation.sides.join(), relation]));
  for (const [sides, change] of changes) {
    pairs.set(sides.join(), { ...(pairs.get(sides.join()) ?? unmet(sides)), ...change });
  }
  return inOrder([...pairs.values()]);
}

/**
 * The turns of truce left to `one` and `other`, at peace since their last war: as long as any are, the
 * AI declares no war between them, and neither comes to the help of another against the other. 0 at
 * war, and for two that never fought.
 */
export function truceTurnsLeft(
  state: Pick<GameState, 'turn' | 'wars' | 'relations'>,
  one: CountryId,
  other: CountryId,
): number {
  const since = relationOf(state, one, other)?.peaceSince ?? 1;
  return since === 1 || warBetween(state, one, other)
    ? 0
    : Math.max(0, since + TRUCE_TURNS - state.turn);
}

/** The turns `one` and `other` have been at peace, since the game began or their last war; 0 at war. */
export function peaceTurns(
  state: Pick<GameState, 'turn' | 'wars' | 'relations'>,
  one: CountryId,
  other: CountryId,
): number {
  if (warBetween(state, one, other)) return 0;
  return state.turn - (relationOf(state, one, other)?.peaceSince ?? 1);
}

/**
 * The reasons for the relations of `one` and `other`, those of no points left out: a point for each
 * whole year since their last war, or since the game began, up to `PEACE_RELATIONS_LIMIT` and none
 * at war; one for each whole year their borders have been open, up to `OPEN_BORDERS_LIMIT`; what
 * the years of their alliance gave, and the battles they fought side by side; what the enemies they
 * shared gave; what the regions given back gave; what the mission of `one` gave
 * and that of `other`; and what their wars and the regions that left took.
 */
export function relationsReasons(
  state: Pick<GameState, 'turn' | 'wars' | 'relations'>,
  one: CountryId,
  other: CountryId,
): RelationsReason[] {
  const found = relationOf(state, one, other);
  const years = Math.floor(peaceTurns(state, one, other) / TURNS_PER_YEAR);
  const open = found?.borders?.kind === 'open' ? state.turn - found.borders.since : 0;
  const [first = 0, second = 0] = found?.missions ?? [];
  const [own, their] = found?.sides[0] === one ? [first, second] : [second, first];
  const reasons: RelationsReason[] = [
    { kind: 'peace', value: Math.min(PEACE_RELATIONS_LIMIT, years) },
    {
      kind: 'openBorders',
      value: Math.min(OPEN_BORDERS_LIMIT, Math.floor(open / TURNS_PER_YEAR)),
    },
    { kind: 'alliance', value: found?.bond ?? 0 },
    { kind: 'sideBySide', value: found?.sideBySide ?? 0 },
    { kind: 'sharedEnemy', value: found?.sharedEnemy ?? 0 },
    { kind: 'gratitude', value: found?.gratitude ?? 0 },
    { kind: 'ownMission', value: own },
    { kind: 'theirMission', value: their },
    { kind: 'grievance', value: -(found?.grievance ?? 0) },
  ];
  return reasons.filter(({ value }) => value !== 0);
}

/**
 * The relations of `one` and `other`: the sum of their reasons, held to the best there are. A
 * grievance is held to the worst by itself.
 */
export function relationsBetween(
  state: Pick<GameState, 'turn' | 'wars' | 'relations'>,
  one: CountryId,
  other: CountryId,
): number {
  const sum = relationsReasons(state, one, other).reduce((total, { value }) => total + value, 0);
  return Math.min(RELATIONS_LIMIT, sum);
}

/** The grade of the relations of `one` and `other`, hostile for as long as they are at war. */
export function relationsLevel(
  state: Pick<GameState, 'turn' | 'wars' | 'relations'>,
  one: CountryId,
  other: CountryId,
): RelationsLevel {
  if (warBetween(state, one, other)) return 'hostile';
  const value = relationsBetween(state, one, other);
  if (value <= HOSTILE_RELATIONS) return 'hostile';
  return value < FRIENDLY_RELATIONS ? 'neutral' : 'friendly';
}

/**
 * The chance a turn gives a country that finds a target on a neighbour to declare war on it, from
 * `WAR_CHANCE` at relations of 0: a straight line up to twice that at the worst relations, and
 * another down to nothing from `FRIENDLY_RELATIONS`.
 */
export function declarationChance(relations: number): number {
  const span = relations < 0 ? RELATIONS_LIMIT : FRIENDLY_RELATIONS;
  return WAR_CHANCE * Math.max(0, 1 - relations / span);
}

/** What a turn did between two countries, as far as their relations follow it. */
export interface TurnEvents {
  readonly battles: readonly {
    readonly attacker: CountryId;
    readonly defender: CountryId;
    readonly captured: boolean;
  }[];
  /** The wars declared, and those an order to attack began, by the country that did. */
  readonly declarations: readonly { readonly country: CountryId; readonly enemy: CountryId }[];
}

/** The regions rebels won in a turn, `returned` those given back to the defender. */
export interface RebelEvents {
  readonly rebelBattles: readonly {
    readonly attacker: CountryId;
    readonly defender: CountryId;
    readonly captured: boolean;
    readonly returned: boolean;
  }[];
}

/** What a turn did between countries that stand together. */
export interface AllyEvents {
  /** The pairs that fought on one side in a battle. */
  readonly comrades: readonly Relation['sides'][];
  /** The regions a country the AI plays won whose people like an ally of it best, `given` or kept. */
  readonly freed: readonly {
    readonly country: CountryId;
    readonly ally: CountryId;
    readonly given: boolean;
  }[];
}

/** What stands between two countries that never met. */
const unmet = (sides: Relation['sides']): Relation => ({
  sides,
  peaceSince: 1,
  grievance: 0,
  sharedEnemy: 0,
  gratitude: 0,
  missions: [0, 0],
});

/** `relations` in the order of their pairs. */
const inOrder = (relations: readonly Relation[]): Relation[] =>
  [...relations].sort((one, other) => (one.sides.join() < other.sides.join() ? -1 : 1));

const aggrieved = ({ grievance }: Relation, cost: number) => ({
  grievance: Math.min(RELATIONS_LIMIT, grievance + cost),
});

const thankful = ({ gratitude }: Relation) => ({
  gratitude: Math.min(GRATITUDE_LIMIT, gratitude + RETURN_GRATITUDE),
});

/**
 * What a region that left `other` for `one` will take from their relations as the turn ends, if kept:
 * `JOINING_GRIEVANCE`, or less where the grievance, healed for the turn, nears its limit.
 */
export function joiningCost(
  state: Pick<GameState, 'relations'>,
  one: CountryId,
  other: CountryId,
): number {
  const grievance = relationOf(state, one, other)?.grievance ?? 0;
  return Math.min(JOINING_GRIEVANCE, RELATIONS_LIMIT - Math.max(0, grievance - GRIEVANCE_HEALING));
}

/** `relations` with the `RETURN_GRATITUDE` of a region one of the two countries gave the other back. */
export function relationsOnReturn(
  relations: readonly Relation[],
  one: CountryId,
  other: CountryId,
): Relation[] {
  const pair = relationOf({ relations }, one, other) ?? unmet(sidesOf(one, other));
  return [...relations.filter((relation) => relation !== pair), { ...pair, ...thankful(pair) }];
}

/**
 * `relations` once one of `sides` has left their alliance in `turn`: it is over, and takes `cost`
 * from their relations.
 */
export function relationsOnLeaving(
  relations: readonly Relation[],
  sides: Relation['sides'],
  turn: number,
  cost: number = ALLIANCE.leaving,
): Relation[] {
  const pair = relationOf({ relations }, ...sides) ?? unmet(sides);
  const alliance: Alliance = { kind: 'ended', since: turn };
  return withRelations(relations, [[sides, { ...aggrieved(pair, cost), alliance }]]);
}

/** `relations` with `cost` more of a grievance between `sides`. */
export function withGrievance(
  relations: readonly Relation[],
  sides: Relation['sides'],
  cost: number,
): Relation[] {
  const pair = relationOf({ relations }, ...sides) ?? unmet(sides);
  return withRelations(relations, [[sides, aggrieved(pair, cost)]]);
}

/**
 * The wars a turn started, each once, with the country that started it: whoever declared it, or
 * ordered an attack on a country at peace, and then whoever first attacked a country at peace with
 * it as the turn began.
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
  for (const { country, enemy } of turn.declarations) start(country, enemy);
  for (const { attacker, defender } of turn.battles) {
    if (!warBetween(before, attacker, defender)) start(attacker, defender);
  }
  return [...started.values()];
}

/**
 * What a turn leaves between the countries, in the order of the pairs. `before` is the state it
 * began in, `turn` what it did and `after` the state it ends in, its turn the one that begins. Each
 * region one of a pair took from the other adds `CAPTURE_GRIEVANCE` to their grievance, and a war
 * started, by a declaration or by a battle between two countries at peace as the turn began, adds
 * `WAR_GRIEVANCE`, once, and takes all a shared enemy and the regions given back gave. The peace of
 * a pair at war as the turn began or as it ends counts from the turn that begins. Then, by the wars
 * the turn ends with, a pair at peace loses `GRIEVANCE_HEALING` of its grievance and gains
 * `SHARED_ENEMY_GAIN` while both are at war with one same country, once however many they share, or
 * else a point less of that as each year of the calendar ends, and of the gratitude too; the
 * mission of each with the other adds `MISSION_GAIN`, and what one gave fades by as much without
 * it, all of it at war, which ends a treaty of open borders and what was left of an alliance too. An
 * alliance adds a point as each year of the calendar ends, up to `ALLIANCE.bond`, and what one gave
 * fades by as much once it is over. A turn of a battle two countries fight on one side adds
 * `ALLIANCE.sideBySide`, at peace with each other, which fades by a point a year too. A region won
 * whose people like an ally best adds `RETURN_GRATITUDE` to the gratitude of the two if given to it,
 * and `ALLIANCE.keeping` to their grievance if kept, by the player through the turn. Last, each region rebels won for a
 * country the AI plays, and each that had joined the player and that they kept through the turn,
 * adds `JOINING_GRIEVANCE` to the grievance of the two; one the AI gave back, the two at peace,
 * adds `RETURN_GRATITUDE` to their gratitude. A pair as one that never met is left out, and so is a
 * pair of a country that holds no region, save the player's.
 */
export function relationsAfter(
  before: Pick<GameState, 'relations' | 'wars' | 'joined' | 'spoils'>,
  turn: TurnEvents & RebelEvents & AllyEvents,
  after: Pick<GameState, 'turn' | 'country' | 'wars' | 'ownership' | 'missions'>,
): Relation[] {
  const pairs = new Map<string, Relation>(
    before.relations.map((relation) => [relation.sides.join(), relation]),
  );
  const change = (
    sides: Relation['sides'],
    to: (relation: Relation) => Partial<Omit<Relation, 'sides'>>,
  ) => {
    const relation = pairs.get(sides.join()) ?? unmet(sides);
    pairs.set(sides.join(), { ...relation, ...to(relation) });
  };

  for (const { attacker, defender, captured } of turn.battles) {
    if (!captured) continue;
    change(sidesOf(attacker, defender), (pair) => aggrieved(pair, CAPTURE_GRIEVANCE));
  }
  for (const { aggressor, target } of warsStarted(before, turn)) {
    change(sidesOf(aggressor, target), (pair) => ({
      ...aggrieved(pair, WAR_GRIEVANCE),
      sharedEnemy: 0,
      gratitude: 0,
    }));
  }

  for (const { sides } of after.wars) {
    change(sides, () => ({
      missions: [0, 0],
      borders: undefined,
      alliance: undefined,
      bond: undefined,
      sideBySide: undefined,
    }));
  }
  // Every pair with a mission has what stands between it told below.
  for (const [from, to] of Object.entries(after.missions)) change(sidesOf(from, to), () => ({}));
  const visited = (from: CountryId, to: CountryId, points: number): number =>
    after.missions[from] === to
      ? Math.min(MISSION_LIMIT, points + MISSION_GAIN)
      : Math.max(0, points - MISSION_GAIN);

  const atWar = new Set(after.wars.map(({ sides }) => sides.join()));
  for (const { sides } of [...before.wars, ...after.wars]) {
    change(sides, () => ({ peaceSince: after.turn }));
  }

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
  const forgotten = (after.turn - 1) % TURNS_PER_YEAR === 0 ? 1 : 0;
  for (const [key, { sides }] of pairs) {
    if (atWar.has(key)) continue;
    const [one, other] = sides;
    change(sides, ({ grievance, sharedEnemy, gratitude, missions: [ofOne, ofOther], ...pair }) => ({
      bond:
        (pair.alliance?.kind === 'standing'
          ? Math.min(ALLIANCE.bond, (pair.bond ?? 0) + forgotten)
          : Math.max(0, (pair.bond ?? 0) - forgotten)) || undefined,
      sideBySide: Math.max(0, (pair.sideBySide ?? 0) - forgotten) || undefined,
      grievance: Math.max(0, grievance - GRIEVANCE_HEALING),
      sharedEnemy: sharing.has(key) ? sharedEnemy : Math.max(0, sharedEnemy - forgotten),
      gratitude: Math.max(0, gratitude - forgotten),
      missions: [visited(one, other, ofOne), visited(other, one, ofOther)],
    }));
  }
  for (const sides of sharing.values()) {
    change(sides, ({ sharedEnemy }) => ({
      sharedEnemy: Math.min(SHARED_ENEMY_LIMIT, sharedEnemy + SHARED_ENEMY_GAIN),
    }));
  }

  for (const sides of turn.comrades) {
    if (atWar.has(sides.join())) continue;
    const { turn: gain, most } = ALLIANCE.sideBySide;
    change(sides, (pair) => ({ sideBySide: Math.min(most, (pair.sideBySide ?? 0) + gain) }));
  }

  const resent = (sides: Relation['sides']) => {
    change(sides, (pair) => aggrieved(pair, JOINING_GRIEVANCE));
  };
  for (const { attacker, defender, captured, returned } of turn.rebelBattles) {
    if (!captured) continue;
    const sides = sidesOf(attacker, defender);
    // The player has a turn to give the region back before its former holder resents its loss.
    if (!returned && attacker !== after.country) resent(sides);
    if (returned && !atWar.has(sides.join())) change(sides, thankful);
  }
  for (const former of Object.values(before.joined)) resent(sidesOf(after.country, former));
  const kept = Object.values(before.spoils).map((ally) => ({
    country: after.country,
    ally,
    given: false,
  }));
  for (const { country, ally, given } of [...turn.freed, ...kept]) {
    const sides = sidesOf(country, ally);
    if (given) change(sides, thankful);
    else if (areAllied(before, country, ally)) {
      change(sides, (pair) => aggrieved(pair, ALLIANCE.keeping));
    }
  }

  const inGame = new Set([after.country, ...Object.values(after.ownership)]);
  const met = ({ peaceSince, grievance, sharedEnemy, gratitude, missions, ...pair }: Relation) =>
    peaceSince > 1 ||
    grievance > 0 ||
    sharedEnemy > 0 ||
    gratitude > 0 ||
    pair.borders !== undefined ||
    pair.alliance !== undefined ||
    pair.bond !== undefined ||
    pair.sideBySide !== undefined ||
    pair.refusedHelp !== undefined ||
    missions.some((points) => points > 0);
  return inOrder(
    [...pairs.values()].filter(
      (relation) => met(relation) && relation.sides.every((side) => inGame.has(side)),
    ),
  );
}
