import type { Declaration } from './ai.ts';
import { ALLIANCE } from './alliance-rules.ts';
import { areFree, partedWith } from './alliances.ts';
import {
  alliesOf,
  areAllied,
  countriesAtWar,
  countryTotals,
  enemies,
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
 * called against, if any.
 */
export function enemyToCallAgainst(
  state: GameState,
  world: World,
  country: CountryId,
): CountryId | undefined {
  const { country: player } = state;
  return strongest(
    state,
    enemies(state, player).filter((enemy) => mayBeCalled(state, world, country, player, enemy)),
  );
}

/**
 * Calls `country` to the player's help against `enemy`, which it answers as the turn ends. Throws
 * `RangeError` for one that `mayBeCalled` no more.
 */
export function callForHelp(state: GameState, world: World, { country, enemy }: Help): GameState {
  const fights = warBetween(state, state.country, enemy) !== undefined;
  if (!fights || !mayBeCalled(state, world, country, state.country, enemy)) {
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
  return areAllied(state, state.country, country) || areFree(state, state.country, country);
}

/**
 * The state once the player has answered the call of `country`. Agreeing allies the two where they are
 * not, and pledges help within `ALLIANCE.callTurns`: a war on the enemy, or an army in the land of the
 * ally. Refusing one that `obliges` ends the alliance as `partedWith` gives, for `ALLIANCE.refusing`;
 * any other costs nothing, and a country that is no ally calls again after `ALLIANCE.pause` turns at
 * the earliest. Throws `RangeError` without a call, and for one the player `mayAgree` to no more.
 */
export function answerCall(state: GameState, country: CountryId, agreed: boolean): GameState {
  const call = state.calls.find((other) => other.country === country);
  if (!call) throw new RangeError(`${country} has not called ${state.country} for help`);
  if (agreed && !mayAgree(state, country)) {
    throw new RangeError(`${state.country} has no room for an alliance with ${country}`);
  }
  const sides = sidesOf(state.country, country);
  const answered = {
    ...state,
    calls: state.calls.filter((other) => other !== call),
    answered: [...state.answered, { country, agreed }],
  };
  const allied = areAllied(state, state.country, country);
  if (!agreed) {
    if (call.obliged) return partedWith(answered, country, ALLIANCE.refusing);
    if (allied) return answered;
    const alliance = { kind: 'refused', since: state.turn } as const;
    return withRoom({
      ...answered,
      relations: withRelations(state.relations, [[sides, { alliance }]]),
    });
  }
  const alliance = { kind: 'standing', since: state.turn } as const;
  const until = state.turn + ALLIANCE.callTurns;
  return withRoom({
    ...answered,
    pledges: [...state.pledges, { country, enemy: call.enemy, until }],
    relations: allied ? state.relations : withRelations(state.relations, [[sides, { alliance }]]),
  });
}

/** `state` without the offers of alliances and the calls that what stands between countries forbids. */
function withRoom(state: GameState): GameState {
  const free = (country: CountryId) => areFree(state, state.country, country);
  return {
    ...state,
    allianceOffers: state.allianceOffers.filter(free),
    allianceOffered: state.allianceOffered.filter(free),
    asked: state.asked.filter(({ country }) => mayAgree(state, country)),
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
 * player called answer, by the `helpChance` of `played`. Then each country attacked calls its allies,
 * in the order of their ids. Then the calls to the player and their pledges are settled: one whose war
 * is over, or whom the player helps, is done with; an ally's call that obliges waits for
 * `ALLIANCE.callTurns`, as a pledge does, and any other while the caller is in danger. Last, each
 * other country at war calls one of those it may, the likeliest to come, with a chance that rises with
 * the danger as `ALLIANCE.calls` tells. A country the AI plays that comes goes to war with the enemy at
 * once and allies with the caller; the player's call waits in `calls`. An ally that refuses where it is
 * obliged to come ends the alliance.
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
  /** Has `country`, which the AI plays, answer the call of `caller`, at `chance`. */
  const answer = (country: CountryId, caller: CountryId, enemy: CountryId, chance: number) => {
    const agreed = dice.roll() < chance;
    if (agreed) come(country, caller, enemy);
    else if (obliges(now, country, caller, enemy)) fail(country, caller, 'refused');
    return agreed;
  };

  const helpAnswers = played.asked.flatMap(({ country, enemy }) => {
    if (!holds(country) || !holds(enemy)) return [];
    if (!warBetween(now, player, enemy) || !mayBeCalled(now, world, country, player, enemy)) {
      return [];
    }
    const agreed = answer(
      country,
      player,
      enemy,
      helpChance(played, world, country, player, enemy),
    );
    return [{ country, enemy, agreed }];
  });

  for (const { country: foe, enemy: attacked } of attacks) {
    if (attacked === player || !warBetween(now, foe, attacked)) continue;
    for (const ally of alliesOf(now, attacked)) {
      if (!holds(ally) || !mayCome(now, ally, attacked, foe)) continue;
      if (ally !== player) {
        answer(ally, attacked, foe, chanceToCome(now, found, ally, attacked, foe));
      } else if (!helps(now, player, attacked, foe)) {
        calls.push({ country: attacked, enemy: foe, since: after.turn, obliged: true });
      }
    }
  }

  const over = ({ country, enemy }: Help) =>
    !holds(country) ||
    !warBetween(now, country, enemy) ||
    warBetween(now, country, player) !== undefined ||
    helps(now, player, country, enemy);
  const unanswered: CountryId[] = [];
  for (const call of played.calls) {
    if (over(call) || calls.some(({ country }) => country === call.country)) continue;
    if (call.obliged) {
      if (after.turn - call.since < ALLIANCE.callTurns) calls.push(call);
      else if (areAllied(now, player, call.country)) fail(player, call.country, 'refused');
    } else if (pressure(now, found, call.country) < ALLIANCE.calls.from) {
      unanswered.push(call.country);
    } else calls.push(call);
  }
  for (const pledge of played.pledges) {
    if (over(pledge) || !areAllied(now, player, pledge.country)) continue;
    if (after.turn < pledge.until) pledges.push(pledge);
    else fail(player, pledge.country, 'broken');
  }

  const bound = (country: CountryId) =>
    [...calls, ...pledges].some((other) => other.country === country);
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
      const chance = chanceToCome(now, found, country, caller, enemy);
      if (!best || chance > best.chance) best = { country, chance };
    }
    if (!best) continue;
    if (best.country !== player) answer(best.country, caller, enemy, best.chance);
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
    calls,
    pledges,
  };
}

/**
 * `relations` once the `events` of the calls of `turn` are told in them: the alliances that help
 * began, those a failure ended with what it costs, `ALLIANCE.unanswered` for a neighbour the player
 * left without an answer and `ALLIANCE.deserting` for an ally left at war, and the refusal that keeps
 * a neighbour the player called, or one they did not answer, from calling or being called again for
 * `ALLIANCE.pause` turns.
 */
export function relationsOnCalls(
  relations: readonly Relation[],
  events: CallEvents,
  player: CountryId,
  turn: number,
): Relation[] {
  let now = [...relations];
  for (const sides of events.pacts) {
    now = withRelations(now, [[sides, { alliance: { kind: 'standing', since: turn } }]]);
  }
  for (const { country, ally, reason } of events.failures) {
    const cost = reason === 'broken' ? ALLIANCE.breaking : ALLIANCE.refusing;
    now = relationsOnLeaving(now, sidesOf(country, ally), turn - 1, cost);
  }
  for (const country of events.unanswered) {
    now = withGrievance(now, sidesOf(player, country), ALLIANCE.unanswered);
  }
  const refused = events.helpAnswers.filter(({ agreed }) => !agreed).map(({ country }) => country);
  for (const country of [...refused, ...events.unanswered]) {
    const sides = sidesOf(player, country);
    if (relationsHold(now, sides)) continue;
    now = withRelations(now, [[sides, { alliance: { kind: 'refused', since: turn - 1 } }]]);
  }
  for (const { country, ally } of events.deserted) {
    now = withGrievance(now, sidesOf(country, ally), ALLIANCE.deserting);
  }
  return now;
}

/** Whether anything stands of an alliance between `sides`, or of the end of one. */
const relationsHold = (relations: readonly Relation[], sides: Relation['sides']): boolean =>
  relations.some(
    ({ sides: [one, other], alliance }) =>
      one === sides[0] && other === sides[1] && alliance !== undefined,
  );
