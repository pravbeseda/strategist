import { describe, expect, it } from 'vitest';

import { alliancesAfter } from '../src/alliances.ts';
import { callsAfter, relationsOnCalls } from '../src/calls.ts';
import {
  ALLIANCE,
  allianceOf,
  answerCall,
  areAllied,
  callForHelp,
  callPause,
  desertedBy,
  endTurn,
  enemyToCallAgainst,
  fromRecord,
  fromSave,
  handOver,
  giveOrder,
  GRIEVANCE_HEALING,
  helpChance,
  leaveAlliance,
  makePeace,
  mayAgree,
  mayLeave,
  obliges,
  offerAlliance,
  recordTurn,
  relationsReasons,
  replay,
  startRecord,
  toSave,
  TRUCE_TURNS,
  warBetween,
  withdrawCall,
} from '../src/index.ts';
import type { Call, CountryId, GameState, Pledge, Relation, War } from '../src/index.ts';
import type { Dice } from '../src/random.ts';
import { against, alps, frugalGame, funds, loaded, rhine, standing } from './worlds.ts';

const TURN = 41;
/** France, the player, Germany and Switzerland are neighbours of each other. */
const start: GameState = {
  ...frugalGame(rhine, 'FRA', 7),
  turn: TURN,
  countries: { FRA: funds(0), DEU: funds(0), CHE: funds(0) },
};
const pair = (
  one: CountryId,
  other: CountryId,
  value = 0,
  extra: Partial<Relation> = {},
): Relation => ({ ...standing(one, other, value), peaceSince: TURN, ...extra });
const allied = (one: CountryId, other: CountryId, value = 0) =>
  pair(one, other, value, { alliance: { kind: 'standing', since: 2 } });
/** A war `by` began by an attack for `turn`, or one somebody joined. */
const war = (one: CountryId, other: CountryId, by?: CountryId, turn = TURN): War => ({
  sides: one < other ? [one, other] : [other, one],
  calmSince: 2,
  ...(by !== undefined && { attack: { by, turn } }),
});
const game = (relations: Relation[], wars: War[], changes: Partial<GameState> = {}): GameState => ({
  ...start,
  relations: [...relations].sort((a, b) => (a.sides.join() < b.sides.join() ? -1 : 1)),
  wars,
  ...changes,
});
const grievanceOf = (state: GameState, other: CountryId, one: CountryId = 'FRA') =>
  relationsReasons(state, one, other).find(({ kind }) => kind === 'grievance')?.value ?? 0;
const atWar = (state: GameState, one: CountryId, other: CountryId) =>
  warBetween(state, one, other) !== undefined;
/** The calls of a turn that did nothing else, from `state` played to the next turn. */
const settle = (
  state: GameState,
  dice = against(),
  changes: Partial<GameState> = {},
  world = rhine,
) => callsAfter(state, { ...state, turn: TURN + 1, ...changes }, world, dice, [], []);
/** Nobody of them is beaten: every army is worth as much. */
const even = { alsace: 5_000, lorraine: 5_000, saarland: 5_000, baden: 5_000, basel: 10_000 };
const { help, obliged, callTurns } = ALLIANCE;

describe('obliges', () => {
  it('holds for an ally attacked of late, not for one that began the war or joined it', () => {
    const in1 = (wars: War[], relations = [allied('CHE', 'FRA')]) =>
      obliges(game(relations, wars), 'CHE', 'FRA', 'DEU');

    expect(in1([war('DEU', 'FRA', 'DEU')])).toBe(true);
    expect(in1([war('DEU', 'FRA', 'DEU')], [])).toBe(false);
    expect(in1([war('DEU', 'FRA', 'FRA')])).toBe(false);
    expect(in1([war('DEU', 'FRA')])).toBe(false);
    expect(in1([war('DEU', 'FRA', 'DEU', TURN - callTurns + 1)])).toBe(true);
    expect(in1([war('DEU', 'FRA', 'DEU', TURN - callTurns)])).toBe(false);
  });
});

describe('helpChance', () => {
  const chance = (relations: Relation[], army: Partial<GameState['army']>, by?: CountryId) =>
    helpChance(
      game(relations, [war('DEU', 'FRA', by)], { army: { ...even, ...army } }),
      rhine,
      'CHE',
      'FRA',
      'DEU',
    );

  it('goes by the relations with the two and the odds of both for one that nothing obliges', () => {
    // 10,000 French and as many Swiss against 10,000 Germans: more than enough.
    expect(chance([pair('CHE', 'FRA', help.trust.full)], {})).toBe(1);
    expect(chance([pair('CHE', 'FRA', 10), pair('CHE', 'DEU')], {})).toBeCloseTo(
      (30 / 60) * (30 / 40),
    );
    expect(chance([pair('CHE', 'FRA', 10), pair('CHE', 'DEU', 30)], {})).toBe(0);
    // As many as the enemies together: half of the way.
    expect(chance([pair('CHE', 'FRA', 40)], { saarland: 15_000 })).toBeCloseTo(0.5);
  });

  it('keeps a little in a hopeless war, and has the interest alone do where the caller is desperate', () => {
    expect(chance([pair('CHE', 'FRA', 40)], { saarland: 4_000_000 })).toBeCloseTo(
      help.interest.least,
    );
    // Germany is six times as strong as France alone, and no match for both.
    const desperate = { alsace: 1_000, lorraine: 0, saarland: 6_000, baden: 0 };
    expect(chance([pair('CHE', 'FRA', -90)], desperate)).toBeCloseTo(help.desperate.most);
    expect(chance([pair('CHE', 'FRA', -90)], {})).toBe(0);
  });

  it('is never small for an ally it obliges, and goes by the odds alone', () => {
    const hated = [allied('CHE', 'FRA', -90)];

    expect(chance(hated, {}, 'DEU')).toBe(1);
    expect(chance(hated, { saarland: 4_000_000 }, 'DEU')).toBe(obliged.least);
    expect(chance(hated, {}, 'FRA')).toBe(0);
  });
});

describe("the player's call for help", () => {
  const alone = game([pair('CHE', 'FRA', 40)], [war('DEU', 'FRA', 'DEU')], { army: even });
  const call = { country: 'CHE', enemy: 'DEU' };

  it('goes to a neighbour or an ally against an enemy it may fight, and may be taken back', () => {
    expect(enemyToCallAgainst(alone, rhine, 'CHE')).toBe('DEU');
    expect(enemyToCallAgainst(alone, rhine, 'DEU')).toBeUndefined();
    expect(enemyToCallAgainst({ ...alone, wars: [] }, rhine, 'CHE')).toBeUndefined();
    const sided = { ...alone, relations: [allied('CHE', 'DEU'), pair('CHE', 'FRA', 40)] };
    expect(enemyToCallAgainst(sided, rhine, 'CHE')).toBeUndefined();

    const called = callForHelp(alone, rhine, call);
    expect(called.asked).toEqual([call]);
    expect(callForHelp(called, rhine, call)).toBe(called);
    expect(withdrawCall(called, 'CHE').asked).toEqual([]);
    expect(withdrawCall(alone, 'CHE')).toBe(alone);
    expect(() => callForHelp(sided, rhine, call)).toThrow(RangeError);
    expect(makePeace({ ...called, wars: [war('DEU', 'FRA')] }, 'DEU').asked).toEqual([]);
  });

  it('brings one that agrees to war at once, as an ally, and costs it no reputation', () => {
    const { state, helpAnswers, joined, pacts } = endTurn(callForHelp(alone, rhine, call), rhine);

    expect(helpAnswers).toEqual([{ ...call, agreed: true }]);
    expect(joined).toContainEqual(call);
    expect(pacts).toEqual([['CHE', 'FRA']]);
    expect(atWar(state, 'CHE', 'DEU')).toBe(true);
    expect(warBetween(state, 'CHE', 'DEU')?.attack).toBeUndefined();
    // It fights for its ally alone, and Germany for nothing of its.
    expect(warBetween(state, 'CHE', 'DEU')?.goals).toEqual({
      CHE: { ally: 'FRA' },
      DEU: { over: TURN + 1 },
    });
    expect(allianceOf(state, 'CHE', 'FRA')).toEqual({ kind: 'standing', since: TURN + 1 });
    expect(state.countries['CHE']?.reputation).toBe(0);
    expect(state.asked).toEqual([]);
  });

  it('keeps one that refuses from being called for a while, at no cost', () => {
    const cold = { ...alone, relations: [pair('CHE', 'FRA', -40)] };
    const { state, helpAnswers } = endTurn(callForHelp(cold, rhine, call), rhine);

    expect(helpAnswers).toEqual([{ ...call, agreed: false }]);
    expect(grievanceOf(state, 'CHE')).toBe(-40 + GRIEVANCE_HEALING);
    expect(callPause(state, 'CHE', 'FRA', 'DEU')).toBe(ALLIANCE.pause - 1);
    expect(() => callForHelp(state, rhine, call)).toThrow(RangeError);
    const later = { ...state, turn: TURN + ALLIANCE.pause };
    expect(callForHelp(later, rhine, call).asked).toEqual([call]);
  });

  it('keeps an ally that refuses from it too, where its alliance does not oblige it', () => {
    const own = game([allied('CHE', 'FRA')], [war('DEU', 'FRA', 'FRA')], {
      army: { ...even, saarland: 4_000_000 },
    });
    const events = settle(callForHelp(own, rhine, call));
    expect(events.failures).toEqual([]);

    const after = { ...own, turn: TURN + 1 };
    const state = { ...after, relations: relationsOnCalls(own.relations, events, after) };
    expect(areAllied(state, 'CHE', 'FRA')).toBe(true);
    expect(() => callForHelp(state, rhine, call)).toThrow(RangeError);
    // An attack on the player obliges it all the same.
    const struck = { ...state, wars: [war('DEU', 'FRA', 'DEU')] };
    expect(callForHelp(struck, rhine, call).asked).toEqual([call]);
    // And the refusal is forgotten in time.
    const long = { ...after, turn: TURN + ALLIANCE.pause };
    const forgotten = relationsOnCalls(state.relations, { ...events, helpAnswers: [] }, long);
    expect(forgotten.every(({ refusedHelp }) => refusedHelp === undefined)).toBe(true);
  });

  it('keeps strangers from it as long, with nothing else between the two', () => {
    const strangers = game([], [war('CHE', 'DEU', 'DEU', 2)], {
      army: { ...even, basel: 90_000 },
      calls: [{ ...call, since: TURN, obliged: false }],
    });
    let state = answerCall(strangers, 'CHE', false);
    for (let turn = 1; turn < ALLIANCE.pause; turn++) {
      state = endTurn(state, rhine).state;
      expect(callPause(state, 'CHE', 'FRA', 'DEU')).toBe(ALLIANCE.pause - turn);
    }
  });

  it('brings no call of one that refuses in the same turn', () => {
    // Germany would come to no help against its ally, so Switzerland has France alone to call.
    const relations = [pair('CHE', 'FRA'), allied('DEU', 'ITA')];
    const both = game(relations, [war('DEU', 'FRA', 'FRA'), war('CHE', 'ITA')], {
      army: { ...even, basel: 10, piedmont: 90_000 },
      ownership: { ...start.ownership, piedmont: 'ITA' },
    });
    const events = callsAfter(
      callForHelp(both, alps, call),
      { ...both, turn: TURN + 1 },
      alps,
      loaded(1 - 2 ** -32, 0),
      [],
      [],
    );

    expect(events.helpAnswers).toEqual([{ ...call, agreed: false }]);
    expect(events.calls).toEqual([]);
  });

  it('ends the alliance with one that refuses though it obliges', () => {
    const allies = game([allied('CHE', 'FRA', 20)], [war('DEU', 'FRA', 'DEU')], {
      army: { ...even, saarland: 4_000_000 },
    });
    const events = settle(callForHelp(allies, rhine, call), loaded(obliged.least));

    expect(events.helpAnswers).toEqual([{ ...call, agreed: false }]);
    expect(events.failures).toEqual([{ country: 'CHE', ally: 'FRA', reason: 'refused' }]);
  });

  it('refused so, ends what the player owes that ally too, at no cost', () => {
    const wars = [war('DEU', 'FRA', 'DEU'), war('CHE', 'ITA', 'ITA')];
    const allies = game([allied('CHE', 'FRA', 20)], wars, {
      army: { ...even, saarland: 4_000_000 },
    });
    const owed = { country: 'CHE', enemy: 'ITA' };
    for (const changes of [
      { pledges: [{ ...owed, until: TURN + 2 }] },
      { pledges: [{ ...owed, until: TURN + 1 }] },
      { calls: [{ ...owed, since: TURN, obliged: true }] },
      { calls: [{ ...owed, since: TURN + 1 - callTurns, obliged: true }] },
    ]) {
      const events = settle(callForHelp({ ...allies, ...changes }, rhine, call));

      expect(events.pledges).toEqual([]);
      expect(events.calls).toEqual([]);
      expect(events.failures).toEqual([{ country: 'CHE', ally: 'FRA', reason: 'refused' }]);
    }
  });
});

describe('the allies of a country attacked', () => {
  const league = game([allied('CHE', 'DEU', 40)], [], { army: { ...even, alsace: 90_000 } });
  const attack = giveOrder(league, rhine, { from: 'alsace', to: 'baden', size: 60_000 });

  it('come to its help against the player too, or end the alliance', () => {
    const turns = Array.from({ length: 40 }, (_, seed) =>
      endTurn({ ...attack, seed: seed + 1 }, rhine),
    );
    const came = turns.filter(({ state }) => atWar(state, 'CHE', 'FRA'));
    const refused = turns.filter(({ failures }) => failures.length > 0);

    expect(came.length).toBeGreaterThan(0);
    expect(refused.length).toBeGreaterThan(0);
    for (const { joined } of came) expect(joined).toEqual([{ country: 'CHE', enemy: 'FRA' }]);
    for (const { failures, state } of refused) {
      expect(failures).toEqual([{ country: 'CHE', ally: 'DEU', reason: 'refused' }]);
      expect(areAllied(state, 'CHE', 'DEU')).toBe(false);
      expect(grievanceOf(state, 'DEU', 'CHE')).toBe(-ALLIANCE.refusing);
    }
  });

  it('are not called where the ally holds no region any more', () => {
    const gone = { ...league, ownership: { ...league.ownership, basel: 'DEU' } };
    const events = callsAfter(
      gone,
      { ...gone, turn: TURN + 1, wars: [war('DEU', 'FRA', 'FRA', TURN + 1)] },
      rhine,
      loaded(0),
      [{ country: 'FRA', enemy: 'DEU' }],
      [],
    );

    expect(events.joined).toEqual([]);
    expect(events.failures).toEqual([]);
  });
});

describe("an ally's call to the player", () => {
  const attacked = game([allied('CHE', 'FRA')], [war('CHE', 'DEU', 'DEU', TURN + 1)], {
    army: even,
  });
  const called = (state: GameState) =>
    callsAfter(
      { ...state, wars: [] },
      { ...state, turn: TURN + 1 },
      rhine,
      against(),
      [{ country: 'DEU', enemy: 'CHE' }],
      [],
    );
  const call: Call = { country: 'CHE', enemy: 'DEU', since: TURN, obliged: true };

  it('comes as it is attacked, unless the player helps it already', () => {
    expect(called(attacked).calls).toEqual([{ ...call, since: TURN + 1 }]);
    expect(called({ ...attacked, abroad: { basel: { FRA: 1 } } }).calls).toEqual([]);
    expect(called({ ...attacked, wars: [...attacked.wars, war('DEU', 'FRA')] }).calls).toEqual([]);
  });

  it('comes once from an ally that two attack at once, and keeps its turns', () => {
    const both = [
      { country: 'DEU', enemy: 'CHE' },
      { country: 'ITA', enemy: 'CHE' },
    ];
    const wars = [war('CHE', 'DEU', 'DEU', TURN + 1), war('CHE', 'ITA', 'ITA', TURN + 1)];
    const struck = (changes: Partial<GameState>) => {
      const state = { ...attacked, ...changes };
      return callsAfter(state, { ...state, wars, turn: TURN + 1 }, rhine, against(), both, []);
    };

    expect(struck({ wars: [] }).calls).toEqual([{ ...call, since: TURN + 1 }]);
    expect(struck({ wars: [war('CHE', 'DEU', 'DEU')], calls: [call] }).calls).toEqual([call]);
    const pledges = [{ country: 'CHE', enemy: 'DEU', until: TURN + 2 }];
    const pledged = struck({ wars: [war('CHE', 'DEU', 'DEU')], pledges });
    expect(pledged.calls).toEqual([]);
    expect(pledged.pledges).toEqual(pledges);
  });

  it('does not come from one whom the player has marched to help another against', () => {
    const wars = [war('CHE', 'DEU')];
    const state = { ...attacked, wars };
    const attacks = [{ country: 'DEU', enemy: 'CHE' }];
    const events = callsAfter(state, { ...state, turn: TURN + 1 }, rhine, against(), attacks, []);

    expect(events.calls).toEqual([]);
  });

  it('keeps the ally from leaving while it waits, as help pledged does', () => {
    const cold = { ...attacked, relations: [allied('CHE', 'FRA', -50)], turn: TURN + 1 };
    const departures = (changes: Partial<GameState>) =>
      alliancesAfter(attacked, { ...cold, ...changes }, rhine, loaded(0)).departures;

    expect(departures({})).toEqual([{ country: 'CHE', partner: 'FRA' }]);
    expect(departures({ calls: [call] })).toEqual([]);
    expect(departures({ pledges: [{ ...call, until: TURN + 2 }] })).toEqual([]);
  });

  it('is over once the caller has come to the help of an enemy of the player', () => {
    const calls: Call[] = [{ ...call, obliged: false }];
    const state: GameState = {
      ...frugalGame(alps, 'FRA', 7),
      turn: TURN,
      wars: [war('CHE', 'DEU', 'DEU', 2), war('FRA', 'ITA', 'FRA')],
      relations: [allied('CHE', 'ITA', 40)],
      army: { ...even, alsace: 90_000, baden: 20_000, piedmont: 5_000 },
      calls,
    };
    const events = callsAfter(state, { ...state, turn: TURN + 1 }, alps, loaded(0), [], []);

    expect(events.joined).toContainEqual({ country: 'CHE', enemy: 'FRA' });
    expect(events.calls).toEqual([]);
  });

  it('left without an answer ends no alliance with one at war with the player by then', () => {
    const events = {
      ...{ helpAnswers: [], joined: [], pacts: [], unanswered: [], deserted: [] },
      failures: [{ country: 'FRA', ally: 'CHE', reason: 'refused' as const }],
    };
    const wars = [war('CHE', 'FRA')];
    const after = { ...attacked, turn: TURN + 1, wars, relations: [pair('CHE', 'FRA')] };
    const state = { ...after, relations: relationsOnCalls(after.relations, events, after) };

    expect(allianceOf(state, 'CHE', 'FRA')).toBeUndefined();
    expect(grievanceOf(state, 'CHE')).toBe(-ALLIANCE.refusing);
  });

  it('waits for some turns, and is a refusal then', () => {
    const waiting = (since: number) =>
      settle({ ...attacked, wars: [war('CHE', 'DEU', 'DEU')], calls: [{ ...call, since }] });

    expect(waiting(TURN + 2 - callTurns).calls).toHaveLength(1);
    const late = waiting(TURN + 1 - callTurns);
    expect(late.calls).toEqual([]);
    expect(late.failures).toEqual([{ country: 'FRA', ally: 'CHE', reason: 'refused' }]);
  });

  it('is done with once its war is over, or the player has come', () => {
    const state = { ...attacked, calls: [call] };

    for (const changes of [
      { wars: [] },
      { wars: [war('CHE', 'DEU', 'DEU'), war('DEU', 'FRA')] },
      { wars: [war('CHE', 'DEU', 'DEU')], abroad: { basel: { FRA: 500 } } },
    ]) {
      const events = settle(state, against(), changes);
      expect(events.calls).toEqual([]);
      expect(events.failures).toEqual([]);
    }
  });

  it('refused ends the alliance at once, for more than leaving it costs', () => {
    const refused = answerCall({ ...attacked, calls: [call] }, 'CHE', false);

    expect(allianceOf(refused, 'CHE', 'FRA')).toEqual({ kind: 'ended', since: TURN });
    expect(grievanceOf(refused, 'CHE')).toBe(-ALLIANCE.refusing);
    expect(refused.calls).toEqual([]);
    expect(refused.answered).toEqual([{ country: 'CHE', agreed: false, allied: false }]);
    // Nor is leaving the alliance instead any cheaper.
    const left = leaveAlliance({ ...attacked, calls: [call] }, 'CHE');
    expect(grievanceOf(left, 'CHE')).toBe(-ALLIANCE.refusing);
    expect(left.calls).toEqual([]);
  });
});

describe("a neighbour's call to the player", () => {
  const call: Call = { country: 'CHE', enemy: 'DEU', since: TURN - 9, obliged: false };
  const beaten = game([pair('CHE', 'FRA', 10)], [war('CHE', 'DEU', 'DEU', 2)], {
    army: { ...even, basel: 1_000 },
    calls: [call],
  });

  it('comes from one in danger, and waits while it is', () => {
    const fresh = settle({ ...beaten, calls: [] }, loaded(0));
    expect(fresh.calls).toEqual([{ ...call, since: TURN + 1 }]);
    expect(settle(beaten).calls).toEqual([call]);

    const safe = settle(beaten, against(), { army: { ...even, basel: 12_000 } });
    expect(safe.calls).toEqual([]);
    expect(safe.unanswered).toEqual(['CHE']);
  });

  it('left unanswered costs a little, and refused nothing', () => {
    const passed = { ...beaten, army: { ...even, basel: 90_000, saarland: 10, baden: 10 } };
    const { state: silent } = endTurn(passed, rhine);
    expect(grievanceOf(silent, 'CHE')).toBe(-ALLIANCE.unanswered);
    expect(callPause(silent, 'CHE', 'FRA', 'DEU')).toBe(ALLIANCE.pause - 1);

    const refused = answerCall(beaten, 'CHE', false);
    expect(grievanceOf(refused, 'CHE')).toBe(0);
    expect(callPause(refused, 'FRA', 'CHE', 'DEU')).toBe(ALLIANCE.pause);
    // Which keeps it from calling again at once.
    expect(settle(refused, loaded(0)).calls).toEqual([]);
  });

  it('left unanswered does not come anew as the same turn ends, whoever joins the war', () => {
    // Switzerland, in danger, has Italy come, and Germany is in danger again.
    const state = game([allied('CHE', 'ITA', 40)], [war('CHE', 'DEU', 'DEU', 2)], {
      army: { ...even, baden: 30_000, basel: 20_000, saarland: 60_000, piedmont: 60_000 },
      ownership: { ...start.ownership, saarland: 'ITA', piedmont: 'ITA' },
      calls: [{ country: 'DEU', enemy: 'CHE', since: TURN - 3, obliged: false }],
    });
    const events = callsAfter(state, { ...state, turn: TURN + 1 }, alps, loaded(0), [], []);

    expect(events.joined).toContainEqual({ country: 'ITA', enemy: 'DEU' });
    expect(events.unanswered).toEqual(['DEU']);
    expect(events.calls).toEqual([]);
  });

  it('agreed to allies the two at once, with a pledge, and drops what may not stand beside it', () => {
    const offering = offerAlliance(beaten, rhine, 'CHE');
    const agreed = answerCall(offering, 'CHE', true);

    expect(allianceOf(agreed, 'CHE', 'FRA')).toEqual({ kind: 'standing', since: TURN });
    expect(agreed.pledges).toEqual([{ country: 'CHE', enemy: 'DEU', until: TURN + callTurns }]);
    expect(agreed.allianceOffers).toEqual([]);
    expect(atWar(agreed, 'DEU', 'FRA')).toBe(false);
    expect(mayLeave(agreed, 'CHE')).toBe(false);
    expect(() => leaveAlliance(agreed, 'CHE')).toThrow(RangeError);
    expect(() => answerCall(agreed, 'CHE', true)).toThrow(RangeError);
  });

  it('may not be agreed to without room for an ally', () => {
    const many = Array.from({ length: ALLIANCE.most }, (_, i) => allied(`A${String(i)}`, 'FRA'));
    const full = { ...beaten, relations: [...many, ...beaten.relations] };

    expect(mayAgree(full, 'CHE')).toBe(false);
    expect(() => answerCall(full, 'CHE', true)).toThrow(RangeError);
  });
});

describe('a pledge', () => {
  const pledge: Pledge = { country: 'CHE', enemy: 'DEU', until: TURN + 1 };
  const pledged = game([allied('CHE', 'FRA')], [war('CHE', 'DEU', 'DEU', 2)], {
    army: even,
    pledges: [pledge],
  });

  it('is kept by a war on the enemy or an army in the land of the ally', () => {
    for (const changes of [
      { wars: [...pledged.wars, war('DEU', 'FRA')] },
      { abroad: { basel: { FRA: 1 } } },
      { wars: [] },
    ]) {
      const events = settle(pledged, against(), changes);
      expect([events.pledges, events.failures]).toEqual([[], []]);
    }
  });

  it('waits until its turn, and costs the alliance and the most once broken', () => {
    const later = { ...pledged, pledges: [{ ...pledge, until: TURN + 2 }] };
    expect(settle(later).pledges).toHaveLength(1);

    // Germany fights on for Basel.
    const wars = pledged.wars.map((other) => ({
      ...other,
      goals: { DEU: { region: 'basel', since: TURN } },
    }));
    const { state, failures } = endTurn({ ...pledged, wars }, rhine);
    expect(failures).toContainEqual({ country: 'FRA', ally: 'CHE', reason: 'broken' });
    expect(areAllied(state, 'CHE', 'FRA')).toBe(false);
    expect(grievanceOf(state, 'CHE')).toBe(-ALLIANCE.breaking);
    expect(grievanceOf(leaveAlliance(later, 'CHE'), 'CHE')).toBe(-ALLIANCE.breaking);
  });
});

describe('a peace alone', () => {
  const both = game([allied('CHE', 'FRA', 30)], [war('CHE', 'DEU'), war('DEU', 'FRA')]);

  it('costs the relations with each ally left at war, whatever the player does first', () => {
    expect(desertedBy(both, 'DEU')).toEqual(['CHE']);
    expect(grievanceOf(makePeace(both, 'DEU'), 'CHE')).toBe(-ALLIANCE.deserting);
    expect(desertedBy({ ...both, relations: [pair('CHE', 'FRA', 30)] }, 'DEU')).toEqual([]);

    const peaceFirst = leaveAlliance(makePeace(both, 'DEU'), 'CHE');
    const leftFirst = makePeace(leaveAlliance(both, 'CHE'), 'DEU');
    expect(peaceFirst.relations).toEqual(leftFirst.relations);

    // A call agreed to costs an ally of old no less, and one it allies the two with nothing.
    const calls: Call[] = [{ country: 'CHE', enemy: 'ITA', since: TURN, obliged: false }];
    const wars = [...both.wars, war('CHE', 'ITA', 'ITA')];
    for (const [relations, cost] of [
      [both.relations, ALLIANCE.deserting],
      [[pair('CHE', 'FRA', 30)], 0],
    ] as const) {
      const called = { ...both, wars, relations, calls };
      const agreedLast = answerCall(makePeace(called, 'DEU'), 'CHE', true);
      const peaceLast = makePeace(answerCall(called, 'CHE', true), 'DEU');
      expect(peaceLast.relations).toEqual(agreedLast.relations);
      expect(grievanceOf(peaceLast, 'CHE')).toBe(cost === 0 ? 0 : -cost);
    }
  });

  it('costs an AI as much', () => {
    const after = { ...both, turn: TURN + 1, wars: [war('DEU', 'FRA')] };
    const events = callsAfter(both, after, rhine, against(), [], [['CHE', 'DEU']]);

    expect(events.deserted).toEqual([{ country: 'CHE', ally: 'FRA', enemy: 'DEU' }]);
  });
});

describe('the truce after a peace', () => {
  // Switzerland has left Germany, its ally, at war with France alone.
  const left = game([allied('CHE', 'DEU', 40), pair('CHE', 'FRA')], [war('DEU', 'FRA', 'FRA')], {
    army: { ...even, alsace: 90_000 },
  });
  const since = (peaceSince: number): GameState => ({
    ...left,
    relations: [allied('CHE', 'DEU', 40), pair('CHE', 'FRA', 0, { peaceSince })],
  });
  /** The turn that ends is the last of the truce, and the first after it. */
  const last = since(TURN + 1 - TRUCE_TURNS);
  const over = since(TURN - TRUCE_TURNS);

  it('keeps a country from coming back to the war of its ally', () => {
    for (const state of [left, last]) expect(settle(state, loaded(0)).joined).toEqual([]);
    expect(settle(over, loaded(0)).joined).toEqual([{ country: 'CHE', enemy: 'FRA' }]);
  });

  it('frees an ally from the help an attack obliges it to, and keeps the alliance', () => {
    const wars = [war('DEU', 'FRA', 'FRA', TURN + 1)];
    const struck = (state: GameState) =>
      callsAfter(
        state,
        { ...state, turn: TURN + 1, wars },
        rhine,
        loaded(0),
        [{ country: 'FRA', enemy: 'DEU' }],
        [],
      );

    for (const state of [left, last]) {
      expect(struck(state)).toMatchObject({ joined: [], failures: [] });
    }
    expect(struck(over).joined).toEqual([{ country: 'CHE', enemy: 'FRA' }]);
  });

  it('has the player wait before they call one against the enemy it made peace with', () => {
    const called = (wars: War[]) =>
      game([allied('CHE', 'FRA', 30), pair('CHE', 'DEU')], wars, { army: even });

    // An attack on the player obliges it no sooner.
    for (const by of ['FRA', 'DEU']) {
      const state = called([war('DEU', 'FRA', by)]);
      expect(callPause(state, 'CHE', 'FRA', 'DEU')).toBe(TRUCE_TURNS);
      expect(() => callForHelp(state, rhine, { country: 'CHE', enemy: 'DEU' })).toThrow(RangeError);
    }
  });

  it('holds for the peace the player makes with one whose ally fights on', () => {
    const wars = [war('CHE', 'FRA'), war('DEU', 'FRA', 'FRA')];
    const both = game([allied('CHE', 'DEU', 40)], wars, { army: { ...even, alsace: 90_000 } });
    for (let seed = 1; seed <= 20; seed++) {
      let state = makePeace(
        { ...both, relations: [...both.relations, pair('CHE', 'FRA')], seed },
        'CHE',
      );
      for (let turn = 1; turn < TRUCE_TURNS; turn++) {
        state = endTurn(state, rhine).state;
        expect(atWar(state, 'CHE', 'FRA')).toBe(false);
      }
    }
  });
});

describe('help from who cannot get to the war', () => {
  /** Lorraine is French, next to Saarland alone; Basel, Swiss, is next to Baden behind it. */
  const far = (country: CountryId, changes: Partial<GameState> = {}): GameState => ({
    ...frugalGame(alps, country, 7),
    turn: TURN,
    ownership: {
      ...{ lorraine: 'FRA', saarland: 'DEU', baden: 'DEU', basel: 'CHE' },
      ...{ alsace: 'ITA', piedmont: 'ITA' },
    },
    army: { ...even, lorraine: 90_000, piedmont: 5_000 },
    relations: [allied('CHE', 'DEU', 40), pair('DEU', 'FRA'), pair('DEU', 'ITA', -90)],
    wars: [war('DEU', 'FRA', 'FRA')],
    ...changes,
  });
  const inBaden = { abroad: { baden: { FRA: 1_000 } } };
  const help = { country: 'CHE', enemy: 'FRA' };
  const struck = (state: GameState, dice: Dice) =>
    callsAfter(
      state,
      { ...state, turn: TURN + 1, wars: [war('DEU', 'FRA', 'FRA', TURN + 1)] },
      alps,
      dice,
      [{ country: 'FRA', enemy: 'DEU' }],
      [],
    );

  it('is not asked of an ally as one is attacked, and ends no alliance', () => {
    for (const dice of [loaded(0), against()]) {
      expect(struck(far('ITA'), dice)).toMatchObject({ joined: [], failures: [] });
    }
    expect(struck(far('CHE'), against()).calls).toEqual([]);
  });

  it('is asked once the enemy fights in a region next to the ally, or is next to one', () => {
    expect(struck(far('ITA', inBaden), loaded(0)).joined).toEqual([help]);
    expect(struck(far('CHE', inBaden), against()).calls).toEqual([
      { country: 'DEU', enemy: 'FRA', since: TURN + 1, obliged: true },
    ]);
    const ownership = { ...far('ITA').ownership, alsace: 'FRA', basel: 'ITA', piedmont: 'CHE' };
    expect(struck(far('ITA', { ownership }), loaded(0)).joined).toEqual([help]);
  });

  it('is not asked by one in danger either', () => {
    expect(settle(far('ITA'), loaded(0), {}, alps).joined).toEqual([]);
    expect(settle(far('ITA', inBaden), loaded(0), {}, alps).joined).toEqual([help]);
    expect(settle(far('CHE'), loaded(0), {}, alps).calls).toEqual([]);
  });

  it('is not for the player to ask', () => {
    const player = far('DEU');
    expect(enemyToCallAgainst(player, alps, 'CHE')).toBeUndefined();
    expect(() => callForHelp(player, alps, help)).toThrow(RangeError);
    expect(enemyToCallAgainst(far('DEU', inBaden), alps, 'CHE')).toBe('FRA');
  });

  it('asked on a build that allowed it is asked no more as the game loads', () => {
    const load = (state: GameState) =>
      fromSave(alps, JSON.parse(JSON.stringify(toSave({ ...state, asked: [help] }))));
    expect(load(far('DEU'))).toEqual(far('DEU'));
    expect(load(far('DEU', inBaden))?.asked).toEqual([help]);
    // Nor is one against a country in a truce with who was called.
    const relations = [allied('CHE', 'DEU', 40), pair('CHE', 'FRA', 0, { peaceSince: TURN })];
    expect(load(far('DEU', { ...inBaden, relations }))?.asked).toEqual([]);
  });

  it('is asked no more once the player gives back the region on the way', () => {
    const { ownership } = far('DEU');
    const through = far('DEU', {
      ownership: { ...ownership, alsace: 'DEU' },
      joined: { alsace: 'ITA' },
    });
    const called = callForHelp(through, alps, help);

    expect(called.asked).toEqual([help]);
    expect(handOver(called, alps, 'alsace', 'ITA').asked).toEqual([]);
  });
});

describe('the save and the record', () => {
  const beaten = game(
    [pair('CHE', 'FRA', 10)],
    [war('CHE', 'DEU', 'DEU'), war('DEU', 'FRA', 'DEU')],
    {
      army: { ...even, basel: 1_000 },
    },
  );
  const through = (state: GameState) => fromSave(rhine, JSON.parse(JSON.stringify(toSave(state))));

  it('hold the calls of both sides, the pledges and the answers', () => {
    const calls: Call[] = [{ country: 'CHE', enemy: 'DEU', since: TURN, obliged: false }];
    const called = { ...beaten, wars: [war('CHE', 'DEU', 'DEU')], calls };
    const agreed = answerCall(called, 'CHE', true);
    const refused = answerCall(called, 'CHE', false);
    const asking = callForHelp(game([pair('CHE', 'FRA', 10)], [war('DEU', 'FRA', 'DEU')]), rhine, {
      country: 'CHE',
      enemy: 'DEU',
    });
    for (const state of [called, agreed, refused, asking]) expect(through(state)).toEqual(state);

    const broken: Partial<GameState>[] = [
      { calls: [{ country: 'CHE', enemy: 'DEU', since: TURN + 1, obliged: false }] },
      { calls: [{ country: 'CHE', enemy: 'DEU', since: TURN, obliged: true }] },
      { calls: [...calls, ...calls] },
      { calls, wars: [] },
      { pledges: [{ country: 'CHE', enemy: 'DEU', until: TURN + 1 }] },
      { asked: [{ country: 'CHE', enemy: 'DEU' }] },
      { answered: [{ country: 'ATL', agreed: true, allied: true }] },
      { relations: [{ ...pair('CHE', 'FRA'), refusedHelp: TURN - ALLIANCE.pause }] },
      { wars: [{ ...war('CHE', 'DEU'), attack: { by: 'FRA', turn: TURN } }] },
      { wars: [{ ...war('CHE', 'DEU'), attack: { by: 'DEU', turn: TURN + 1 } }] },
    ];
    for (const changes of broken) expect(through({ ...called, ...changes })).toBeUndefined();
  });

  it('replay the answers and the calls, from within the turn too', () => {
    const calls: Call[] = [{ country: 'CHE', enemy: 'DEU', since: TURN, obliged: false }];
    const called = { ...beaten, wars: [war('CHE', 'DEU', 'DEU')], calls };
    const attacked = game([pair('CHE', 'FRA', 10)], [war('DEU', 'FRA', 'DEU')]);
    const help = { country: 'CHE', enemy: 'DEU' };
    // An ally that began its war obliges the player to nothing, and the alliance may be left apart.
    const friendly = game([allied('CHE', 'FRA')], [war('CHE', 'DEU', 'CHE')], { calls });
    const bound = game([allied('CHE', 'FRA')], [war('CHE', 'DEU', 'DEU')], {
      calls: [{ ...help, since: TURN, obliged: true }],
    });
    for (const [from, played] of [
      [called, answerCall(called, 'CHE', true)],
      [called, answerCall(called, 'CHE', false)],
      [answerCall(called, 'CHE', true), answerCall(called, 'CHE', true)],
      [attacked, callForHelp(attacked, rhine, help)],
      [friendly, leaveAlliance(answerCall(friendly, 'CHE', false), 'CHE')],
      [bound, answerCall(bound, 'CHE', false)],
      [bound, leaveAlliance(bound, 'CHE')],
    ] as const) {
      const { state: ended } = endTurn(played, rhine);
      const record = recordTurn(startRecord(from, 'abc123'), played, ended);
      const [part] = fromRecord(rhine, JSON.parse(JSON.stringify(record)))?.parts ?? [];
      if (!part) throw new Error('the record fits');
      expect([...replay(rhine, part)].map(({ turn }) => turn.state)).toEqual([ended]);
    }
  });

  it('refuse a record whose calls or answers are malformed', () => {
    const { state: ended } = endTurn(beaten, rhine);
    const record = recordTurn(startRecord(beaten, 'abc123'), beaten, ended);
    for (const strange of [
      { asked: ['CHE'] },
      { asked: [{ country: 'CHE', enemy: 'ATL' }] },
      { answered: [{ country: 'CHE' }] },
    ]) {
      const parts = record.parts.map((part) => ({
        ...part,
        turns: part.turns.map((turn) => ({ ...turn, ...strange })),
      }));
      expect(fromRecord(rhine, { ...record, parts })).toBeUndefined();
    }
  });
});
