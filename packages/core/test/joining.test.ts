import { describe, expect, it } from 'vitest';

import { callsAfter } from '../src/calls.ts';
import {
  ALLIANCE,
  answerCall,
  callPause,
  consent,
  declinePetition,
  dowryOf,
  endTurn,
  fromRecord,
  fromSave,
  giveOrder,
  leaveAlliance,
  likingOf,
  makePeace,
  recordTurn,
  relationsReasons,
  replay,
  startRecord,
  toSave,
  turnChanges,
  warBetween,
} from '../src/index.ts';
import type { Call, CountryId, GameState, Petition, Relation, War } from '../src/index.ts';
import { joiningsAfter } from '../src/joining.ts';
import { against, alps, frugalGame, funds, loaded, standing } from './worlds.ts';

const TURN = 41;
/** France, the player, and three neighbours: Germany of two regions, Switzerland and Italy of one. */
const start: GameState = {
  ...frugalGame(alps, 'FRA', 7),
  turn: TURN,
  countries: { FRA: funds(1_000), DEU: funds(0), CHE: funds(500), ITA: funds(0) },
};
const pair = (one: CountryId, other: CountryId, extra: Partial<Relation> = {}): Relation => ({
  ...standing(one, other, 0),
  peaceSince: TURN,
  ...extra,
});
const allied = (one: CountryId, other: CountryId) =>
  pair(one, other, { alliance: { kind: 'standing', since: 2 } });
const war = (one: CountryId, other: CountryId): War => ({
  sides: one < other ? [one, other] : [other, one],
  calmSince: 2,
});
/** Switzerland, which likes France, is about to be lost to Germany. */
const lost: GameState = {
  ...start,
  wars: [war('CHE', 'DEU')],
  army: {
    alsace: 20_000,
    lorraine: 20_000,
    saarland: 5_000,
    baden: 15_000,
    basel: 2_000,
    piedmont: 0,
  },
  attitudes: { ...start.attitudes, basel: { CHE: 50, FRA: 50 } },
};
const petition: Petition = { country: 'CHE', since: TURN - 1, agreed: false };
const asking: GameState = { ...lost, petitions: [petition] };
const call: Call = { country: 'CHE', enemy: 'DEU', since: TURN - 1, obliged: false };
const turn = (state: GameState, dice = loaded(0), played = state) =>
  joiningsAfter(played, state, alps, dice);
const atWar = (state: GameState, one: CountryId, other: CountryId) =>
  warBetween(state, one, other) !== undefined;

describe('a country about to be lost', () => {
  const asks = (changes: Partial<GameState>, dice = loaded(0)) =>
    turn({ ...lost, ...changes }, dice).state.petitions;
  const fresh = [{ ...petition, since: TURN }];

  it('asks a large neighbour its people like, by chance', () => {
    expect(asks({}, against())).toEqual(fresh);
    // Both are worth twice Germany, so nothing but the liking and the reputation lowers the chance.
    const halved = { ...lost.attitudes, basel: { FRA: ALLIANCE.joining.liking.full / 2 } };
    expect(asks({ attitudes: halved }, loaded(0.49))).toEqual(fresh);
    expect(asks({ attitudes: halved }, loaded(0.51))).toEqual([]);
    const countries = { ...lost.countries, FRA: { ...funds(0), reputation: -25 } };
    expect(asks({ countries }, loaded(0.49))).toEqual(fresh);
    expect(asks({ countries }, loaded(0.51))).toEqual([]);
  });

  it('asks nobody while it may hold, nor one too small, at war with it or allied with its enemy', () => {
    for (const changes of [
      { army: { ...lost.army, basel: 7_000 } },
      { army: { ...lost.army, alsace: 2_000, lorraine: 2_000 } },
      { ownership: { ...lost.ownership, lorraine: 'DEU' } },
      { wars: [...lost.wars, war('CHE', 'FRA')] },
      { relations: [allied('DEU', 'FRA')] },
      { countries: { ...lost.countries, FRA: { ...funds(0), reputation: -50 } } },
    ]) {
      expect(asks(changes)).toEqual([]);
    }
  });

  it('asks the player once at a time, in place of a call that obliges to nothing', () => {
    const calling = turn({ ...lost, calls: [call] });
    expect(calling.state.petitions).toEqual(fresh);
    expect(calling.state.calls).toEqual([]);

    const friends = { ...lost, relations: [allied('CHE', 'FRA')] };
    expect(turn({ ...friends, calls: [{ ...call, obliged: true }] }).state.petitions).toEqual([]);
    const pledges = [{ country: 'CHE', enemy: 'DEU', until: TURN + 1 }];
    expect(turn({ ...friends, pledges }).state.petitions).toEqual([]);
    const refused = { ...lost, relations: [pair('CHE', 'FRA', { refusedHelp: TURN - 1 })] };
    expect(turn(refused).state.petitions).toEqual([]);
    // Nor does it call for help beside its petition.
    const calls = callsAfter(asking, { ...asking, turn: TURN + 1 }, alps, loaded(0), [], []).calls;
    expect(calls).toEqual([]);
  });

  it('calls an ally that has refused it as one attacked of late, and not before', () => {
    const attack = { by: 'DEU', turn: TURN };
    const state: GameState = {
      ...asking,
      wars: [{ sides: ['CHE', 'DEU'], calmSince: TURN, attack }],
      relations: [allied('CHE', 'FRA')],
    };
    const called = (played: GameState) =>
      callsAfter(played, { ...played, turn: TURN + 1 }, alps, loaded(0), [], []).calls;

    expect(called(state)).toEqual([]);
    expect(called(declinePetition(state, 'CHE'))).toMatchObject([
      { country: 'CHE', obliged: true },
    ]);
  });
});

describe('a petition to the player', () => {
  it('waits while the danger lasts, and costs a little if it passes unanswered', () => {
    expect(turn(asking, against()).state.petitions).toEqual([petition]);

    const safe = { ...asking, army: { ...lost.army, basel: 30_000 } };
    expect(turn(safe).unanswered).toEqual(['CHE']);
    expect(turn(safe).state.petitions).toEqual([]);
    const { state, unanswered } = endTurn(safe, alps);
    expect(unanswered).toEqual(['CHE']);
    const reasons = relationsReasons(state, 'CHE', 'FRA');
    expect(reasons).toContainEqual({ kind: 'grievance', value: -ALLIANCE.unanswered });
    expect(callPause(state, 'FRA', 'CHE', 'DEU')).toBe(ALLIANCE.pause - 1);
  });

  it('is refused at no cost, and is not made again for a while', () => {
    const refused = declinePetition(consent(asking, 'CHE'), 'CHE');

    expect(refused.petitions).toEqual([]);
    expect(refused.answered).toEqual([{ country: 'CHE', agreed: false, allied: false }]);
    expect(relationsReasons(refused, 'CHE', 'FRA')).toEqual(relationsReasons(asking, 'CHE', 'FRA'));
    expect(turn(refused).state.petitions).toEqual([]);
    expect(() => declinePetition(refused, 'CHE')).toThrow(RangeError);
    expect(() => consent(refused, 'CHE')).toThrow(RangeError);
  });

  it('is over once its country has joined another, fallen, or has an ally of the player for an enemy', () => {
    const ownership = { ...lost.ownership, lorraine: 'ITA' };
    const army = { ...lost.army, piedmont: 40_000 };
    const attitudes = { ...lost.attitudes, basel: { ITA: 50 } };
    const elsewhere = turn({ ...asking, ownership, army, attitudes });
    // One put off that joins another has nothing more to ask.
    const wars = [...lost.wars, war('CHE', 'NONE')];
    const late = { ...consent(asking, 'CHE'), ownership, army, attitudes };
    expect(turn({ ...late, wars }, loaded(0), late).postponed).toEqual([]);
    expect(elsewhere.joinings).toMatchObject([{ country: 'CHE', to: 'ITA' }]);
    expect(elsewhere.state.petitions).toEqual([]);

    const agreed = consent(asking, 'CHE');
    const fallen = turn({ ...agreed, ownership: { ...lost.ownership, basel: 'DEU' } });
    expect(fallen.joinings).toEqual([]);
    expect(fallen.state.petitions).toEqual([]);
    expect(turn({ ...agreed, relations: [allied('DEU', 'FRA')] }).joinings).toEqual([]);

    // Whichever of the two the player agrees to first.
    const calls: Call[] = [{ country: 'DEU', enemy: 'CHE', since: TURN, obliged: false }];
    for (const state of [asking, agreed]) {
      expect(answerCall({ ...state, calls }, 'DEU', true).petitions).toEqual([]);
    }
  });
});

describe('a country that joins another', () => {
  const agreed = consent(asking, 'CHE');

  it('asks again once the player has made peace with an enemy of it, whom they fought till then', () => {
    const wars = [war('CHE', 'DEU'), war('DEU', 'FRA')];
    const peaceful = makePeace({ ...agreed, wars }, 'DEU');

    expect(peaceful.petitions).toEqual([petition]);
    // Who knows of the war may take it up anew.
    expect(turn(consent(peaceful, 'CHE')).joinings).toMatchObject([{ enemies: ['DEU'] }]);
    const other = makePeace({ ...agreed, wars: [war('CHE', 'DEU'), war('FRA', 'ITA')] }, 'ITA');
    expect(other.petitions).toEqual(agreed.petitions);
  });

  it('waits for the end of the turn, and may be told no till then', () => {
    expect(agreed.petitions).toEqual([{ ...petition, agreed: true }]);
    expect(agreed.ownership).toEqual(asking.ownership);
    expect(consent(agreed, 'CHE')).toBe(agreed);
    expect(consent(agreed, 'CHE', false)).toEqual(asking);
  });

  it('brings its regions, garrisons, coins, armies abroad and wars', () => {
    const state: GameState = {
      ...agreed,
      wars: [war('CHE', 'DEU'), war('CHE', 'ITA'), war('DEU', 'FRA')],
      relations: [allied('CHE', 'FRA')],
      abroad: {
        basel: { DEU: 700, FRA: 300 },
        baden: { CHE: 400, FRA: 100 },
        alsace: { CHE: 50 },
      },
    };
    expect(dowryOf(state, 'CHE', 'FRA')).toEqual({
      regions: ['basel'],
      people: 2_000_000,
      soldiers: 2_450,
      coins: 500,
      enemies: ['ITA'],
    });
    const { state: one, joinings } = turn(state, against());

    expect(joinings).toMatchObject([{ country: 'CHE', to: 'FRA', soldiers: 2_450 }]);
    expect(one.ownership['basel']).toBe('FRA');
    expect(one.army).toMatchObject({ basel: 2_300, alsace: 20_050 });
    expect(one.abroad).toEqual({ basel: { DEU: 700 }, baden: { FRA: 500 } });
    expect(one.countries['FRA']?.treasury).toBe(1_500);
    expect(one.countries['CHE']?.treasury).toBe(0);
    // The war the player has already goes on as it was, and the other begins calm.
    expect(one.wars).toEqual([
      war('DEU', 'FRA'),
      { sides: ['FRA', 'ITA'], calmSince: TURN, goals: { ITA: { over: TURN } } },
    ]);
    expect(one.relations).toEqual([]);
    expect(one.petitions).toEqual([]);
  });

  it('asks again where the turn has brought it a war the player could not know of', () => {
    const wars = [...agreed.wars, war('CHE', 'ITA')];
    const { joinings, postponed, state } = turn({ ...agreed, wars }, against(), agreed);

    expect(joinings).toEqual([]);
    expect(postponed).toEqual([{ country: 'CHE', enemies: ['ITA'] }]);
    expect(state.petitions).toEqual([petition]);
    expect(atWar(state, 'FRA', 'ITA')).toBe(false);
    // Italy joins an ally of the player in the same turn, its war with it: nothing is left to ask.
    const dropped = turn(
      {
        ...agreed,
        wars: [war('CHE', 'NONE'), war('CHE', 'ITA')],
        ownership: { ...lost.ownership, alsace: 'DEU' },
        relations: [allied('DEU', 'FRA')],
        attitudes: { ...lost.attitudes, piedmont: { DEU: 50 } },
      },
      loaded(0),
      { ...agreed, wars: [war('CHE', 'NONE')] },
    );
    expect(dropped.joinings).toMatchObject([{ country: 'ITA', to: 'DEU' }]);
    expect(dropped.state.petitions).toEqual([]);
    expect(dropped.postponed).toEqual([]);
    // One the player is in already is no news.
    const fighting = { ...agreed, wars: [...wars, war('FRA', 'ITA')] };
    expect(turn(fighting, against(), agreed).joinings).toHaveLength(1);
  });

  it('takes its guards home from the land of an ally the other is no ally of, and lets theirs go', () => {
    const state: GameState = {
      ...agreed,
      wars: [war('CHE', 'DEU'), war('FRA', 'ITA')],
      relations: [allied('CHE', 'ITA')],
      abroad: { piedmont: { CHE: 400 }, basel: { ITA: 300 } },
    };
    const { joinings, state: after } = turn(state, against());

    expect(joinings).toMatchObject([{ country: 'CHE', to: 'FRA' }]);
    expect(after.abroad).toEqual({});
    expect(after.army['piedmont']).toBe(300);
    const french = ['alsace', 'lorraine', 'basel'].map((region) => after.army[region] ?? 0);
    expect(french.reduce((sum, soldiers) => sum + soldiers, 0)).toBe(42_400);
  });

  it('leaves the levels of the two their means by the people, and no more spies', () => {
    const levels = { welfare: 40, culture: 80, espionage: 90, training: 70 };
    const countries = { ...agreed.countries, CHE: { ...funds(0), ...levels } };
    const own = { ...funds(0), welfare: 60, culture: 20, espionage: 30, training: 10 };
    const { state } = turn({ ...agreed, countries: { ...countries, FRA: own } });
    const { alsace = 0, lorraine = 0, basel = 0 } = agreed.population;
    const part = basel / (alsace + lorraine + basel);

    expect(state.countries['FRA']?.welfare).toBeCloseTo(60 - 20 * part, 6);
    expect(state.countries['FRA']?.culture).toBeCloseTo(20 + 60 * part, 6);
    expect(state.countries['FRA']?.espionage).toBeCloseTo(30 * (1 - part), 6);
    expect(state.countries['FRA']?.training).toBe(10);
  });

  it('has its enemies meet the one it joins, the player among them', () => {
    const ownership = { ...lost.ownership, lorraine: 'ITA' };
    const state: GameState = {
      ...lost,
      ownership,
      wars: [war('CHE', 'FRA')],
      army: { ...lost.army, piedmont: 40_000 },
      attitudes: { ...lost.attitudes, basel: { ITA: 50 } },
      calls: [{ country: 'ITA', enemy: 'DEU', since: TURN, obliged: false }],
    };
    const { joinings, state: after } = turn(state);

    expect(joinings).toMatchObject([{ country: 'CHE', to: 'ITA', enemies: ['FRA'] }]);
    expect(atWar(after, 'FRA', 'ITA')).toBe(true);
    expect(after.calls).toEqual([]);
  });

  it('ends what the player has pledged against it', () => {
    const state: GameState = {
      ...agreed,
      relations: [allied('FRA', 'ITA')],
      wars: [war('CHE', 'DEU')],
      pledges: [{ country: 'ITA', enemy: 'CHE', until: TURN + 2 }],
    };
    expect(turn(state).state.pledges).toEqual([]);
  });

  it('is told in what the turn changed, and costs the reputation nothing', () => {
    // Strong enough to last the turn: who has agreed asks no more whether the danger has passed.
    // By this seed its war goes on too.
    const strong = { ...agreed, seed: 3, army: { ...lost.army, basel: 60_000 } };
    const ended = endTurn(strong, alps);
    const { treasury, army, population } = turnChanges(strong, ended);

    expect(ended.joinings).toMatchObject([{ country: 'CHE', to: 'FRA', enemies: ['DEU'] }]);
    expect(ended.destroyed).toEqual([]);
    expect(ended.state.countries['FRA']?.reputation).toBe(0);
    expect(atWar(ended.state, 'DEU', 'FRA')).toBe(true);
    expect(ended.state.relations.some(({ sides }) => sides.includes('CHE'))).toBe(false);
    expect(treasury.causes.joined).toBe(ended.joinings[0]?.coins);
    expect(army.causes.joined).toBe(ended.joinings[0]?.soldiers);
    for (const { before, after, causes } of [treasury, army, population]) {
      const told = Object.values(causes).reduce((sum, cause) => sum + cause, before);
      expect(told).toBeCloseTo(after, 3);
    }
  });

  it('is liked by its people as the mean of its regions', () => {
    const state = {
      ...lost,
      attitudes: { ...lost.attitudes, saarland: { FRA: 38 }, baden: { FRA: 0 } },
    };
    expect(likingOf(state, 'DEU', 'FRA')).toBeCloseTo(10, 6);
    expect(likingOf(state, 'NONE', 'FRA')).toBe(0);
  });
});

describe('the save and the record of petitions', () => {
  const through = (state: GameState) => fromSave(alps, JSON.parse(JSON.stringify(toSave(state))));

  it('hold them, and refuse one that may not stand', () => {
    for (const state of [asking, consent(asking, 'CHE')]) expect(through(state)).toEqual(state);
    expect(JSON.stringify(toSave(lost))).not.toContain('petitions');

    const broken: Partial<GameState>[] = [
      { petitions: [petition, petition] },
      { petitions: [{ ...petition, since: TURN + 1 }] },
      { petitions: [{ ...petition, country: 'FRA' }] },
      { petitions: [{ ...petition, country: 'ITA' }] },
      { wars: [war('CHE', 'DEU'), war('CHE', 'FRA')] },
      { relations: [allied('DEU', 'FRA')] },
      { ownership: { ...lost.ownership, basel: 'DEU' } },
    ];
    for (const changes of broken) expect(through({ ...asking, ...changes })).toBeUndefined();
  });

  it('replay the answers, whatever else the player does and in whatever order', () => {
    const fighting: GameState = {
      ...asking,
      wars: [war('CHE', 'DEU'), war('DEU', 'FRA')],
      relations: [allied('CHE', 'FRA')],
      army: { ...lost.army, basel: 60_000 },
    };
    const agreed = consent(fighting, 'CHE');
    const order = { from: 'alsace', to: 'lorraine', size: 10 };
    for (const [from, played] of [
      [fighting, agreed],
      [agreed, agreed],
      [agreed, consent(agreed, 'CHE', false)],
      [fighting, declinePetition(agreed, 'CHE')],
      [fighting, makePeace(agreed, 'DEU')],
      [fighting, consent(makePeace(fighting, 'DEU'), 'CHE')],
      [fighting, leaveAlliance(agreed, 'CHE')],
      [fighting, giveOrder(agreed, alps, order)],
    ] as const) {
      const { state: ended } = endTurn(played, alps);
      const record = recordTurn(startRecord(from, 'abc123'), played, ended);
      const [part] = fromRecord(alps, JSON.parse(JSON.stringify(record)))?.parts ?? [];
      if (!part) throw new Error('the record fits');
      expect([...replay(alps, part)].map(({ turn: now }) => now.state)).toEqual([ended]);
    }
    const { state: ended } = endTurn(agreed, alps);
    const record = recordTurn(startRecord(fighting, 'abc123'), agreed, ended);
    const parts = record.parts.map((part) => ({
      ...part,
      turns: part.turns.map((entry) => ({ ...entry, takenIn: ['ATL'] })),
    }));
    expect(fromRecord(alps, { ...record, parts })).toBeUndefined();
  });
});
