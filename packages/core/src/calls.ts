import type { Declaration } from './ai.ts';
import { ALLIANCE } from './alliance-rules.ts';
import { areFree, haveRoom, partedWith } from './alliances.ts';
import {
  alliesOf,
  areAllied,
  countriesAtWar,
  countryTotals,
  enemies,
  relationOf,
  sidesOf,
  warBetween,
} from './game.ts';
import type { Call, GameState, Help, Pledge, Relation, War } from './game.ts';
import type { CountryId, World } from './model.ts';
import { between } from './random.ts';
import type { Dice } from './random.ts';
import { relationsBetween, relationsOnLeaving, withGrievance, withRelations } from './relations.ts';
import { attackerStrength } from './strength.ts';
import { neighbourCountries } from './trade.ts';
import { esteem } from './treaties.ts';

/** What the calls of a turn ask of the map again and again, each found once. */
interface Survey {
  readonly near: (country: CountryId) => ReadonlySet<CountryId>;
  /** What the army of a country is worth at its `attackerStrength`, wherever it stands. */
  readonly worth: (country: CountryId) => number;
  readonly holds: (country: CountryId) => boolean;
}

/** The `Survey` of `state`, which its wars and its relations do not change. */
function survey(state: GameState, world: World): Survey {
  const holders = new Set(Object.values(state.ownership));
  const once = <T>(find: (country: CountryId) => T) => {
    const found = new Map<CountryId, T>();
    return (country: CountryId): T => {
      const known = found.get(country) ?? find(country);
      found.set(country, known);
      return known;
    };
  };
  return {
    near: once((country) => neighbourCountries(state, world, country)),
    worth: once((country) => countryTotals(state, country).army * attackerStrength(state, country)),
    holds: (country) => holders.has(country),
  };
}

/** What tells how two countries stand. */
type Stands = Pick<GameState, 'wars' | 'relations'>;

/**
 * How many times what `caller` and its allies at war with them are worth its enemies next to it are,
 * `enemy` among them wherever it stands, and `helper` beside the caller, if given; 0 without an enemy.
 * Who calls for help tells how things stand, so this goes by the armies as they are.
 */
function pressure(
  state: Stands,
  { near, worth }: Survey,
  caller: CountryId,
  { enemy, helper }: { readonly enemy?: CountryId; readonly helper?: CountryId } = {},
): number {
  const foes = enemies(state, caller).filter((foe) => near(caller).has(foe) || foe === enemy);
  const friends = alliesOf(state, caller).filter((ally) =>
    foes.some((foe) => warBetween(state, ally, foe)),
  );
  const side = new Set([caller, ...friends, ...(helper === undefined ? [] : [helper])]);
  const all = (countries: Iterable<CountryId>) =>
    [...countries].reduce((sum, country) => sum + worth(country), 0);
  const against = all(foes);
  return against === 0 ? 0 : against / all(side);
}

/**
 * Whether its alliance obliges `country` to help `caller` against `enemy`: one that has attacked the
 * caller no more than `ALLIANCE.callTurns` ago, so no war the caller began or joined itself, and none
 * the country has left since.
 */
export function obliges(
  state: Pick<GameState, 'turn' | 'relations' | 'wars'>,
  country: CountryId,
  caller: CountryId,
  enemy: CountryId,
): boolean {
  const attack = warBetween(state, caller, enemy)?.attack;
  return (
    areAllied(state, country, caller) &&
    attack?.by === enemy &&
    state.turn - attack.turn < ALLIANCE.callTurns
  );
}

/**
 * The chance that `country` comes to the help of `caller` against `enemy`. One it `obliges` rises
 * with the odds of both against the enemies of the caller, as `ALLIANCE.obliged` tells. Any other
 * goes by `ALLIANCE.help`: its trust, by its relations with the caller, by how much better they are
 * than those with the enemy and by the reputation of the caller, times its interest, by the same odds;
 * the more desperate the caller, the more of its interest alone may be enough.
 */
export function helpChance(
  state: GameState,
  world: World,
  country: CountryId,
  caller: CountryId,
  enemy: CountryId,
): number {
  return chanceToCome(state, survey(state, world), country, caller, enemy);
}

/** `helpChance`, by a survey at hand. */
function chanceToCome(
  state: GameState,
  found: Survey,
  country: CountryId,
  caller: CountryId,
  enemy: CountryId,
): number {
  const odds = 1 / pressure(state, found, caller, { enemy, helper: country });
  if (obliges(state, country, caller, enemy)) {
    const { least, from, full } = ALLIANCE.obliged;
    return least + (1 - least) * between(odds, from, full);
  }
  const { trust, liking, interest, desperate } = ALLIANCE.help;
  const relations = relationsBetween(state, country, caller);
  const better = relations - relationsBetween(state, country, enemy);
  const trusted =
    between(relations, trust.from, trust.full) *
    between(better, liking.from, liking.full) *
    esteem(state, caller);
  const interested = Math.max(interest.least, between(odds, interest.from, interest.full));
  const despair = between(
    pressure(state, found, caller, { enemy }),
    desperate.from,
    desperate.full,
  );
  return interested * (trusted + (1 - trusted) * despair * desperate.most);
}

/** Whether `country` helps `caller` against `enemy` already: by a war, or an army in its land. */
function helps(
  state: Pick<GameState, 'wars' | 'abroad' | 'ownership'>,
  country: CountryId,
  caller: CountryId,
  enemy: CountryId,
): boolean {
  return (
    warBetween(state, country, enemy) !== undefined ||
    Object.entries(state.abroad).some(
      ([region, armies]) => state.ownership[region] === caller && armies[country] !== undefined,
    )
  );
}

/**
 * Whether `caller` may call `country` to its help against `enemy`: a neighbour or an ally that holds a
 * region, at peace with both and no ally of the enemy, with which it may ally where it has not.
 */
export function mayBeCalled(
  state: Stands & Pick<GameState, 'ownership'>,
  world: World,
  country: CountryId,
  caller: CountryId,
  enemy: CountryId,
): boolean {
  return (
    Object.values(state.ownership).includes(country) &&
    mayCome(state, country, caller, enemy) &&
    (areAllied(state, country, caller) || neighbourCountries(state, world, caller).has(country))
  );
}

/** Whether nothing between them but the distance keeps `country` from the help of `caller`. */
function mayCome(state: Stands, country: CountryId, caller: CountryId, enemy: CountryId): boolean {
  return (
    country !== enemy &&
    country !== caller &&
    (areAllied(state, country, caller) || areFree(state, country, caller)) &&
    !warBetween(state, country, caller) &&
    !warBetween(state, country, enemy) &&
    !areAllied(state, country, enemy)
  );
}

/**
 * The turns before `caller` may call `country` against `enemy` again, since a refusal of one of the
 * two; 0 without one of late, and for one its alliance `obliges`.
 */
export function callPause(
  state: Pick<GameState, 'turn' | 'relations' | 'wars'>,
  country: CountryId,
  caller: CountryId,
  enemy: CountryId,
): number {
  const refused = relationOf(state, country, caller)?.refusedHelp;
  if (refused === undefined || obliges(state, country, caller, enemy)) return 0;
  return Math.max(0, refused + ALLIANCE.pause - state.turn);
}

/** The one of `countries` with the largest army, the first among equals, as everyone may know. */
function strongest(state: GameState, countries: readonly CountryId[]): CountryId | undefined {
  const army = (country: CountryId) => countryTotals(state, country).army;
  return countries.reduce<CountryId | undefined>(
    (best, country) => (best !== undefined && army(country) <= army(best) ? best : country),
    undefined,
  );
}

/**
 * The enemy the player would call `country` to their help against: the strongest of those it may be
 * called against, if any, one without a `callPause` before the others.
 */
export function enemyToCallAgainst(
  state: GameState,
  world: World,
  country: CountryId,
): CountryId | undefined {
  const { country: player } = state;
  const against = enemies(state, player).filter((enemy) =>
    mayBeCalled(state, world, country, player, enemy),
  );
  const now = against.filter((enemy) => callPause(state, country, player, enemy) === 0);
  return strongest(state, now.length > 0 ? now : against);
}

/**
 * Calls `country` to the player's help against `enemy`, which it answers as the turn ends. Throws
 * `RangeError` for one that `mayBeCalled` no more, or not before a `callPause`.
 */
export function callForHelp(state: GameState, world: World, { country, enemy }: Help): GameState {
  const fights = warBetween(state, state.country, enemy) !== undefined;
  const may =
    mayBeCalled(state, world, country, state.country, enemy) &&
    callPause(state, country, state.country, enemy) === 0;
  if (!fights || !may) {
    throw new RangeError(`${state.country} may not call ${country} for help against ${enemy}`);
  }
  if (state.asked.some((other) => other.country === country)) return state;
  return { ...state, asked: [...state.asked, { country, enemy }] };
}

/** Takes back the call to `country`; without one the state stays as it is. */
export function withdrawCall(state: GameState, country: CountryId): GameState {
  const asked = state.asked.filter((other) => other.country !== country);
  return asked.length === state.asked.length ? state : { ...state, asked };
}

/** Whether the player may agree to the call of `country`: an ally, or with room for one more. */
export function mayAgree(state: GameState, country: CountryId): boolean {
  return areAllied(state, state.country, country) || haveRoom(state, state.country, country);
}

/**
 * The state once the player has answered the call of `country`. Agreeing allies the two where they are
 * not, and pledges help within `ALLIANCE.callTurns`: a war on the enemy, or an army in the land of the
 * ally. Refusing one that `obliges` ends the alliance as `partedWith` gives, for `ALLIANCE.refusing`;
 * any other costs nothing, and the two call each other again after `callPause` at the earliest. Throws
 * `RangeError` without a call, and for one the player `mayAgree` to no more.
 */
export function answerCall(state: GameState, country: CountryId, agreed: boolean): GameState {
  const call = state.calls.find((other) => other.country === country);
  if (!call) throw new RangeError(`${country} has not called ${state.country} for help`);
  if (agreed && !mayAgree(state, country)) {
    throw new RangeError(`${state.country} has no room for an alliance with ${country}`);
  }
  const sides = sidesOf(state.country, country);
  const allies = agreed && !areAllied(state, state.country, country);
  const answered = {
    ...state,
    calls: state.calls.filter((other) => other !== call),
    answered: [...state.answered, { country, agreed, allied: allies }],
  };
  if (!agreed) {
    if (call.obliged) return partedWith(answered, country, ALLIANCE.refusing);
    return {
      ...withdrawCall(answered, country),
      relations: withRelations(state.relations, [[sides, { refusedHelp: state.turn }]]),
    };
  }
  const alliance = { kind: 'standing', since: state.turn } as const;
  const until = state.turn + ALLIANCE.callTurns;
  return withRoom({
    ...answered,
    pledges: [...state.pledges, { country, enemy: call.enemy, until }],
    relations: allies ? withRelations(state.relations, [[sides, { alliance }]]) : state.relations,
  });
}

/** `state` without the offers of alliances and the calls that what stands between countries forbids. */
function withRoom(state: GameState): GameState {
  const free = (country: CountryId) => areFree(state, state.country, country);
  return {
    ...state,
    allianceOffers: state.allianceOffers.filter(free),
    allianceOffered: state.allianceOffered.filter(free),
    asked: state.asked.filter(
      ({ country }) => areAllied(state, state.country, country) || free(country),
    ),
  };
}

/** What a turn did between countries that call and those they call. */
export interface CallEvents {
  /** The answers to the player's calls, in the order given; one a turn has settled has none. */
  readonly helpAnswers: readonly {
    readonly country: CountryId;
    readonly enemy: CountryId;
    readonly agreed: boolean;
  }[];
  /** The wars on the enemy of a caller that those who agreed to help it began. */
  readonly joined: readonly Declaration[];
  /** The pairs that allied as one came to the help of the other. */
  readonly pacts: readonly Relation['sides'][];
  /** Who ended an alliance by leaving the call of an ally without help, and how. */
  readonly failures: readonly {
    readonly country: CountryId;
    readonly ally: CountryId;
    readonly reason: 'refused' | 'broken';
  }[];
  /** The neighbours whose danger has passed with their call to the player unanswered. */
  readonly unanswered: readonly CountryId[];
  /** Who made peace with an enemy and left an ally at war with it. */
  readonly deserted: readonly {
    readonly country: CountryId;
    readonly ally: CountryId;
    readonly enemy: CountryId;
  }[];
}

/**
 * The calls for help as a turn ends: `played` is the state the player ended it in, `after` the one
 * after the `attacks` and the `peace` of the turn, its turn the one that begins. First those the
 * player called answer, by the `helpChance` of `played`. Then the pledges of the player and the calls
 * that oblige them are settled: one whose war is over, whom the player helps, or that has just ended
 * the alliance by a refusal, is done with, any other waits for `ALLIANCE.callTurns`. Then each country attacked calls its allies, in the order of
 * their ids. The other calls to the player wait while the caller is in danger. Last, each other country
 * at war calls one of those it may and that no `callPause` keeps from it, the likeliest to come, with a
 * chance that rises with the danger as `ALLIANCE.calls` tells. A country the AI plays that comes goes
 * to war with the enemy at once and allies with the caller; the player's call waits in `calls`, one at
 * most of each country, and none beside a pledge to it. An ally that refuses where it is obliged to
 * come ends the alliance.
 */
export function callsAfter(
  played: GameState,
  after: GameState,
  world: World,
  dice: Dice,
  attacks: readonly Declaration[],
  peace: readonly War['sides'][],
): CallEvents & Pick<GameState, 'wars' | 'calls' | 'pledges'> {
  const player = after.country;
  const found = survey(after, world);
  const { near, holds } = found;
  let now = after;
  const joined: Declaration[] = [];
  const pacts: Relation['sides'][] = [];
  const failures: CallEvents['failures'][number][] = [];
  const calls: Call[] = [];
  const pledges: Pledge[] = [];

  const come = (country: CountryId, caller: CountryId, enemy: CountryId) => {
    joined.push({ country, enemy });
    const war: War = { sides: sidesOf(country, enemy), calmSince: after.turn };
    now = { ...now, wars: [...now.wars, war] };
    if (areAllied(now, country, caller)) return;
    const sides = sidesOf(country, caller);
    const alliance = { kind: 'standing', since: after.turn } as const;
    pacts.push(sides);
    now = { ...now, relations: withRelations(now.relations, [[sides, { alliance }]]) };
  };
  const fail = (country: CountryId, ally: CountryId, reason: 'refused' | 'broken') => {
    failures.push({ country, ally, reason });
    const sides = sidesOf(country, ally);
    now = { ...now, relations: relationsOnLeaving(now.relations, sides, played.turn, 0) };
  };
  /** Has `country`, which the AI plays, answer the call of `caller` as things stand in `state`. */
  const answer = (
    state: GameState,
    country: CountryId,
    caller: CountryId,
    enemy: CountryId,
    chance: number,
  ) => {
    const agreed = dice.roll() < chance;
    if (agreed) come(country, caller, enemy);
    else if (obliges(state, country, caller, enemy)) fail(country, caller, 'refused');
    return agreed;
  };

  /** Keeps `country` and the player from calling each other for the rest of the turn too. */
  const pause = (country: CountryId) => {
    const refusal = [sidesOf(player, country), { refusedHelp: played.turn }] as const;
    now = { ...now, relations: withRelations(now.relations, [refusal]) };
  };

  const helpAnswers = played.asked.flatMap(({ country, enemy }) => {
    if (!holds(country) || !holds(enemy)) return [];
    if (!warBetween(now, player, enemy) || !mayBeCalled(now, world, country, player, enemy)) {
      return [];
    }
    const chance = helpChance(played, world, country, player, enemy);
    const agreed = answer(played, country, player, enemy, chance);
    if (!agreed) pause(country);
    return [{ country, enemy, agreed }];
  });

  const over = ({ country, enemy }: Help) =>
    !holds(country) ||
    !warBetween(now, country, enemy) ||
    warBetween(now, country, player) !== undefined ||
    helps(now, player, country, enemy);
  const bound = (country: CountryId) =>
    [...calls, ...pledges].some((other) => other.country === country);
  for (const pledge of played.pledges) {
    if (over(pledge) || !areAllied(now, player, pledge.country)) continue;
    if (after.turn < pledge.until) pledges.push(pledge);
    else fail(player, pledge.country, 'broken');
  }
  for (const call of played.calls) {
    if (!call.obliged || over(call) || !areAllied(now, player, call.country)) continue;
    if (after.turn - call.since < ALLIANCE.callTurns) calls.push(call);
    else fail(player, call.country, 'refused');
  }

  for (const { country: foe, enemy: attacked } of attacks) {
    // Who came to the help of an ally has attacked nobody.
    if (attacked === player || warBetween(now, foe, attacked)?.attack?.by !== foe) continue;
    for (const ally of alliesOf(now, attacked)) {
      if (!holds(ally) || !mayCome(now, ally, attacked, foe)) continue;
      if (ally !== player) {
        answer(now, ally, attacked, foe, chanceToCome(now, found, ally, attacked, foe));
      } else if (!bound(attacked) && !helps(now, player, attacked, foe)) {
        calls.push({ country: attacked, enemy: foe, since: after.turn, obliged: true });
      }
    }
  }

  const unanswered: CountryId[] = [];
  for (const call of played.calls) {
    if (call.obliged || over(call) || bound(call.country)) continue;
    if (pressure(now, found, call.country) < ALLIANCE.calls.from) {
      unanswered.push(call.country);
      pause(call.country);
    } else calls.push(call);
  }

  for (const caller of countriesAtWar(now)) {
    if (caller === player || !holds(caller)) continue;
    const enemy = strongest(
      now,
      enemies(now, caller).filter((foe) => near(caller).has(foe)),
    );
    if (enemy === undefined) continue;
    const { from, sure } = ALLIANCE.calls;
    if (dice.roll() >= between(pressure(now, found, caller), from, sure)) continue;
    let best: { country: CountryId; chance: number } | undefined;
    for (const country of [...new Set([...near(caller), ...alliesOf(now, caller)])].sort()) {
      if (!holds(country) || !mayCome(now, country, caller, enemy)) continue;
      if (country === player && (bound(caller) || helps(now, player, caller, enemy))) continue;
      if (callPause(now, country, caller, enemy) > 0) continue;
      const chance = chanceToCome(now, found, country, caller, enemy);
      if (!best || chance > best.chance) best = { country, chance };
    }
    if (!best) continue;
    if (best.country !== player) answer(now, best.country, caller, enemy, best.chance);
    else {
      const obliged = obliges(now, player, caller, enemy);
      calls.push({ country: caller, enemy, since: after.turn, obliged });
    }
  }

  const deserted = peace.flatMap(([one, other]) =>
    (
      [
        [one, other],
        [other, one],
      ] as const
    ).flatMap(([country, enemy]) =>
      alliesOf(now, country)
        .filter((ally) => ally !== enemy && warBetween(now, ally, enemy))
        .map((ally) => ({ country, ally, enemy })),
    ),
  );
  return {
    helpAnswers,
    joined,
    pacts,
    failures,
    unanswered,
    deserted,
    wars: now.wars,
    // A caller may have come to the help of an enemy of the player since.
    calls: calls.filter((call) => !over(call)),
    pledges,
  };
}

/**
 * `relations` once the `events` of the calls of a turn are told in them, `after` what it leaves: the
 * alliances that help began, those a failure ended with what it costs, `ALLIANCE.unanswered` for a
 * neighbour the player left without an answer and `ALLIANCE.deserting` for an ally left at war, and
 * the refusals of the player's calls and by their silence, for `callPause`, those of `ALLIANCE.pause`
 * turns ago forgotten. Of an alliance nothing stands between two that are at war by the end.
 */
export function relationsOnCalls(
  relations: readonly Relation[],
  events: CallEvents,
  after: Pick<GameState, 'turn' | 'country' | 'wars'>,
): Relation[] {
  const { turn, country: player } = after;
  let now = relations.map((relation) =>
    turn - (relation.refusedHelp ?? turn) < ALLIANCE.pause
      ? relation
      : { ...relation, refusedHelp: undefined },
  );
  for (const sides of events.pacts) {
    now = withRelations(now, [[sides, { alliance: { kind: 'standing', since: turn } }]]);
  }
  for (const { country, ally, reason } of events.failures) {
    const sides = sidesOf(country, ally);
    const cost = reason === 'broken' ? ALLIANCE.breaking : ALLIANCE.refusing;
    now = warBetween(after, country, ally)
      ? withGrievance(now, sides, cost)
      : relationsOnLeaving(now, sides, turn - 1, cost);
  }
  for (const country of events.unanswered) {
    now = withGrievance(now, sidesOf(player, country), ALLIANCE.unanswered);
  }
  const refused = events.helpAnswers.filter(({ agreed }) => !agreed).map(({ country }) => country);
  for (const country of [...refused, ...events.unanswered]) {
    now = withRelations(now, [[sidesOf(player, country), { refusedHelp: turn - 1 }]]);
  }
  for (const { country, ally } of events.deserted) {
    now = withGrievance(now, sidesOf(country, ally), ALLIANCE.deserting);
  }
  return now;
}
