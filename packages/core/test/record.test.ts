import { describe, expect, it } from 'vitest';

import {
  answerCall,
  cancelOrder,
  closeBorders,
  endTurn,
  fortify,
  fromRecord,
  handOver,
  giveOrder,
  leaveAlliance,
  makePeace,
  newGame,
  offerAlliance,
  offerBorders,
  RECORD_VERSION,
  recordTurn,
  replay,
  ReplayError,
  resumeRecord,
  SAVE_VERSION,
  setDisbanding,
  setMission,
  setRecruitment,
  setShares,
  startRecord,
  toSave,
} from '../src/index.ts';
import type { GameRecord, GameState, RecordPart, Relation, Turn } from '../src/index.ts';
import { rhine, standing } from './worlds.ts';

/** France on the Rhine at turn 10, at war with Germany long enough to make peace, Lorraine's 1,000 ordered into Alsace. */
const start: GameState = giveOrder(
  { ...newGame(rhine, 'FRA', 7), turn: 10, wars: [{ sides: ['DEU', 'FRA'], calmSince: 2 }] },
  rhine,
  { from: 'lorraine', to: 'alsace', size: 1_000 },
);

/** What the player does in each turn played from `start`. */
const moves: readonly ((state: GameState) => GameState)[] = [
  (state) => {
    const peaceful = makePeace(cancelOrder(state, 'lorraine', 'alsace'), 'DEU');
    const ordered = giveOrder(peaceful, rhine, { from: 'alsace', to: 'lorraine', size: 2_000 });
    return setShares(fortify(setRecruitment(ordered, 'alsace', 500), 'lorraine'), {
      welfare: 5,
      espionage: 40,
      culture: 0,
      training: 0,
    });
  },
  (state) =>
    setMission(
      setShares(giveOrder(state, rhine, { from: 'alsace', to: 'basel', size: 8_000 }), {
        welfare: 60,
        espionage: 10,
        culture: 30,
        training: 0,
      }),
      rhine,
      'DEU',
    ),
  (state) =>
    setMission(
      setShares(state, { welfare: 5, espionage: 0, culture: 95, training: 0 }),
      rhine,
      undefined,
    ),
];

/** The game played from `start` on one commit, recorded as the client records it. */
function play(): { record: GameRecord; part: RecordPart; turns: Turn[]; state: GameState } {
  let record = startRecord(start, 'abc123');
  let state = start;
  const turns: Turn[] = [];
  for (const move of moves) {
    state = move(state);
    const turn = endTurn(state, rhine);
    record = recordTurn(record, state, turn.state);
    turns.push(turn);
    state = turn.state;
  }
  const [part] = record.parts;
  if (!part) throw new Error('a record has a part');
  return { record, part, turns, state };
}

describe('the game record', () => {
  it('starts with a part from the save of its turn, with the commit and no turns', () => {
    expect(startRecord(start, 'abc123')).toEqual({
      version: RECORD_VERSION,
      parts: [{ commit: 'abc123', start: toSave(start), turns: [] }],
    });
  });

  it('adds the wars, the orders, the recruits, the forts ordered, the shares of the budget and the mission as the player ends each turn, and the seed it ends with', () => {
    const { part, turns } = play();

    expect(part.turns[0]).toEqual({
      seed: turns[0]?.state.seed,
      wars: [],
      givenBack: [],
      closed: [],
      offers: [],
      orders: [{ from: 'alsace', to: 'lorraine', size: 2_000 }],
      recruits: { alsace: 500 },
      fortifying: ['lorraine'],
      shares: { welfare: 5, espionage: 40, culture: 0, training: 0 },
    });
    expect(part.turns.map(({ shares }) => shares.culture)).toEqual([0, 30, 95]);
    expect(part.turns.map(({ mission }) => mission)).toEqual([undefined, 'DEU', undefined]);
  });

  it('adds what the turn left of the shares the treasury could not pay for, and only then', () => {
    const over = { welfare: 60, espionage: 10, culture: 50, training: 0 };
    const spending = (treasury: number): GameState => {
      const france = start.countries.FRA;
      if (!france) throw new Error('no France');
      return {
        ...start,
        countries: { ...start.countries, FRA: { ...france, treasury, shares: over } },
      };
    };
    const recorded = (played: GameState) =>
      recordTurn(startRecord(played, 'abc123'), played, endTurn(played, rhine).state);
    const record = recorded(spending(0));
    const [lowered] = record.parts[0]?.turns ?? [];
    const [paid] = recorded(spending(100_000_000)).parts[0]?.turns ?? [];

    expect(lowered?.shares).toEqual(over);
    expect(lowered?.sharesLeft).toEqual({ ...over, espionage: 0, welfare: 50 });
    expect(paid?.shares).toEqual(over);
    expect(paid).not.toHaveProperty('sharesLeft');
    expect(fromRecord(rhine, JSON.parse(JSON.stringify(record)))).toEqual(record);
  });

  it('adds the soldiers the player disbands, only where there are any, and disbands them again', () => {
    const played = setDisbanding(start, 'alsace', 300);
    const ended = endTurn(played, rhine);
    const record = recordTurn(startRecord(start, 'abc123'), played, ended.state);
    const part = record.parts[0];
    if (!part) throw new Error('the record has a part');

    expect(part.turns[0]?.disbanding).toEqual({ alsace: 300 });
    expect(fromRecord(rhine, JSON.parse(JSON.stringify(record)))).toEqual(record);
    expect([...replay(rhine, part)]).toEqual([{ played, turn: ended }]);
    expect(play().part.turns[0]).not.toHaveProperty('disbanding');
  });

  it('refuses to replay a turn whose region recruits and disbands at once', () => {
    const played = setDisbanding(start, 'alsace', 300);
    const record = recordTurn(startRecord(start, 'abc123'), played, endTurn(played, rhine).state);
    const [part] = record.parts;
    const [entry] = part?.turns ?? [];
    if (!part || !entry) throw new Error('the record has a turn');
    const both = { ...part, turns: [{ ...entry, recruits: { alsace: 100 } }] };

    expect(() => [...replay(rhine, both)]).toThrow(ReplayError);
  });

  it('adds a turn to the last part only', () => {
    const { record, state } = play();
    const resumed = resumeRecord(record, state, 'def456');

    const [earlier, later] = recordTurn(resumed, state, endTurn(state, rhine).state).parts;

    expect(earlier?.turns).toHaveLength(3);
    expect(later?.turns).toHaveLength(1);
  });
});

describe('resumeRecord', () => {
  it("goes on with the record on its commit when it ends on the game's turn and seed", () => {
    const { record, state } = play();

    expect(resumeRecord(record, state, 'abc123')).toBe(record);
  });

  it('leaves aside the input of the turn in progress: orders, recruits and peace', () => {
    const { record, state } = play();
    const ordered = giveOrder(state, rhine, { from: 'lorraine', to: 'alsace', size: 1_000 });
    const playing = setRecruitment({ ...ordered, wars: [] }, 'lorraine', 100);

    expect(resumeRecord(record, playing, 'abc123')).toBe(record);
  });

  it('goes on in a new part from the game when it resumes on another commit', () => {
    const { record, state } = play();

    expect(resumeRecord(record, state, 'def456')).toEqual({
      version: RECORD_VERSION,
      parts: [...record.parts, { commit: 'def456', start: toSave(state), turns: [] }],
    });
  });

  it('starts a new record, on any commit, when the record ends on another seed', () => {
    const { record, state } = play();
    const other = { ...state, seed: state.seed + 1 };

    expect(resumeRecord(record, other, 'abc123')).toEqual(startRecord(other, 'abc123'));
    expect(resumeRecord(record, other, 'def456')).toEqual(startRecord(other, 'def456'));
  });

  it('starts a new record for another country or turn, or with none kept', () => {
    const { record, state } = play();
    const later = { ...state, turn: state.turn + 1 };
    const german = { ...state, country: 'DEU' };

    expect(resumeRecord(record, later, 'abc123')).toEqual(startRecord(later, 'abc123'));
    expect(resumeRecord(record, german, 'abc123')).toEqual(startRecord(german, 'abc123'));
    expect(resumeRecord(undefined, state, 'abc123')).toEqual(startRecord(state, 'abc123'));
  });

  it('takes a part without turns to end on the seed of its start', () => {
    const fresh = startRecord(start, 'abc123');

    expect(resumeRecord(fresh, start, 'def456').parts).toHaveLength(2);
    expect(resumeRecord(fresh, { ...start, seed: 8 }, 'def456').parts).toHaveLength(1);
  });
});

describe('replay', () => {
  it('plays every turn of a part again to the very turns and state the game reached', () => {
    const { part, turns, state } = play();
    const replayed = [...replay(rhine, part)];

    expect(replayed.map(({ turn }) => turn)).toEqual(turns);
    expect(replayed.at(-1)?.turn.state).toEqual(state);
  });

  it('gives the state each turn was ended in, from the recorded input and not the orders the start held', () => {
    const { part } = play();
    const [first] = replay(rhine, part);

    expect(first?.played.orders).toEqual([{ from: 'alsace', to: 'lorraine', size: 2_000 }]);
    expect(first?.played.recruits).toEqual({ alsace: 500 });
    expect([...replay(rhine, part)].map(({ played }) => played.countries.FRA?.shares)).toEqual([
      { welfare: 5, espionage: 40, culture: 0, training: 0 },
      { welfare: 60, espionage: 10, culture: 30, training: 0 },
      { welfare: 5, espionage: 0, culture: 95, training: 0 },
    ]);
    expect(first?.played.wars).toEqual([]);
  });

  it('gives back the regions the player gave back in their order, which a mission may hang on', () => {
    // France holds Saarland, just come from Switzerland, and Alsace, just come from Germany, beside
    // Lorraine: with Saarland given back first, France still borders Switzerland once Alsace is.
    const left: GameState = {
      ...start,
      ownership: { alsace: 'FRA', lorraine: 'FRA', saarland: 'FRA', baden: 'DEU', basel: 'CHE' },
      joined: { alsace: 'DEU', saarland: 'CHE' },
      wars: [],
      orders: [],
      missions: { FRA: 'CHE', CHE: 'FRA' },
    };
    const given = (...regions: ('alsace' | 'saarland')[]) =>
      regions.reduce(
        (state, region) =>
          handOver(state, rhine, region, { alsace: 'DEU', saarland: 'CHE' }[region]),
        left,
      );
    const played = given('saarland', 'alsace');
    const { state: ended } = endTurn(played, rhine);
    const [part] = recordTurn(startRecord(left, 'abc123'), played, ended).parts;
    const [turn] = part?.turns ?? [];
    if (!part || !turn) throw new Error('a turn was played');

    expect(played.missions).toEqual(left.missions);
    expect(given('alsace', 'saarland').missions).toEqual({});
    expect(turn.givenBack).toMatchObject([
      { region: 'saarland', to: 'CHE' },
      { region: 'alsace', to: 'DEU' },
    ]);
    expect([...replay(rhine, part)].map((replayed) => replayed.turn.state)).toEqual([ended]);
    // A part that starts within the turn, after the first of the two went back, gives back the rest.
    const resumed = recordTurn(startRecord(given('saarland'), 'def456'), played, ended).parts[0];
    if (!resumed) throw new Error('a turn was played');
    expect([...replay(rhine, resumed)].map((replayed) => replayed.turn.state)).toEqual([ended]);

    // Builds before the handovers told no recipient, and gave each back to who waited for it.
    const before = { ...part, turns: [{ ...turn, givenBack: ['saarland', 'alsace'] }] };
    expect([...replay(rhine, before)].map((replayed) => replayed.turn.state)).toEqual([ended]);

    const strange = { ...part, turns: [{ ...turn, givenBack: ['lorraine'] }] };
    expect(() => [...replay(rhine, strange)]).toThrow(ReplayError);
  });

  it('hands a region over after what the player had done by then, and before what they did next', () => {
    // France holds Baden, which was Germany's and is two fifths Swiss by now.
    const holding = (changes: Partial<GameState>): GameState => ({
      ...start,
      turn: 9,
      ownership: { ...start.ownership, baden: 'FRA' },
      nations: { ...start.nations, baden: { CHE: 0.4, DEU: 0.6 } },
      wars: [],
      orders: [],
      relations: [],
      ...changes,
    });
    const allied = (one: string, other: string): Relation => ({
      ...standing(one, other, 9),
      alliance: { kind: 'standing', since: 2 },
    });
    const give = (to: string) => (state: GameState) => handOver(state, rhine, 'baden', to);
    const leave = (country: string) => (state: GameState) => leaveAlliance(state, country);
    const agree = (state: GameState) => answerCall(state, 'DEU', true);
    const called = holding({
      wars: [{ sides: ['CHE', 'DEU'], calmSince: 9 }],
      calls: [{ country: 'DEU', enemy: 'CHE', since: 9, obliged: false }],
    });
    const waiting = holding({
      wars: [{ sides: ['CHE', 'FRA'], calmSince: 2 }],
      joined: { baden: 'CHE' },
    });
    const allies = holding({ relations: [allied('DEU', 'FRA')] });
    const spoils = holding({ relations: [allied('CHE', 'FRA')], spoils: { baden: 'CHE' } });

    for (const [from, ...acts] of [
      [allies, leave('DEU'), give('DEU')],
      [allies, give('DEU'), leave('DEU')],
      [spoils, leave('CHE'), give('DEU')],
      [spoils, give('DEU'), leave('CHE')],
      [called, agree, give('DEU')],
      [called, give('DEU'), agree],
      [waiting, give('DEU'), (state: GameState) => makePeace(state, 'CHE')],
      [waiting, (state: GameState) => makePeace(state, 'CHE'), give('DEU')],
    ] as const) {
      const played = acts.reduce((state, act) => act(state), from);
      const { state: ended } = endTurn(played, rhine);
      const [part] = recordTurn(startRecord(from, 'abc123'), played, ended).parts;
      if (!part) throw new Error('a turn was played');
      const read = fromRecord(
        rhine,
        JSON.parse(JSON.stringify({ version: RECORD_VERSION, parts: [part] })),
      );

      expect([...replay(rhine, part)].map(({ turn }) => turn.state)).toEqual([ended]);
      expect(read?.parts).toEqual([part]);
      // A part may start within the turn, after the first of the two.
      const [resumed] = recordTurn(startRecord(acts[0](from), 'def456'), played, ended).parts;
      if (!resumed) throw new Error('a turn was played');
      expect([...replay(rhine, resumed)].map(({ turn }) => turn.state)).toEqual([ended]);
    }
  });

  it('closes the borders the player closed and offers the treaties they offered', () => {
    const peace: Relation = { ...standing('DEU', 'FRA', 9), borders: { kind: 'open', since: 5 } };
    const partners: GameState = { ...start, wars: [], orders: [], relations: [peace] };
    const closed = closeBorders(partners, 'DEU');
    const played = offerBorders(closed, rhine, 'CHE');
    const { state: ended } = endTurn(played, rhine);
    const replayed = (from: GameState) => {
      const [part] = recordTurn(startRecord(from, 'abc123'), played, ended).parts;
      if (!part) throw new Error('a turn was played');
      return { part, states: [...replay(rhine, part)].map(({ turn }) => turn.state) };
    };
    const { part, states } = replayed(partners);

    expect(part.turns[0]).toMatchObject({ closed: ['DEU'], offers: ['CHE'] });
    expect(states).toEqual([ended]);
    // A part that starts within the turn, after the borders closed or the treaty was offered.
    expect(replayed(closed).states).toEqual([ended]);
    expect(replayed(played).states).toEqual([ended]);

    const strange = { ...part, turns: part.turns.map((turn) => ({ ...turn, closed: ['CHE'] })) };
    expect(() => [...replay(rhine, strange)]).toThrow(ReplayError);
  });

  it('leaves the alliances the player left and offers those they offered', () => {
    const allies: GameState = {
      ...start,
      wars: [],
      orders: [],
      relations: [
        { ...standing('DEU', 'FRA', 50), alliance: { kind: 'standing', since: 5 }, bond: 3 },
      ],
    };
    const left = leaveAlliance(allies, 'DEU');
    const played = offerAlliance(left, rhine, 'CHE');
    const { state: ended } = endTurn(played, rhine);
    const replayed = (from: GameState) => {
      const [part] = recordTurn(startRecord(from, 'abc123'), played, ended).parts;
      if (!part) throw new Error('a turn was played');
      return { part, states: [...replay(rhine, part)].map(({ turn }) => turn.state) };
    };
    const { part, states } = replayed(allies);

    expect(part.turns[0]).toMatchObject({ alliancesLeft: ['DEU'], allianceOffers: ['CHE'] });
    expect(states).toEqual([ended]);
    expect(replayed(left).states).toEqual([ended]);
    expect(replayed(played).states).toEqual([ended]);
    const record = startRecord(allies, 'abc123');
    expect(fromRecord(rhine, { ...record, parts: [part] })?.parts).toEqual([part]);
    for (const strange of [{ alliancesLeft: ['ATL'] }, { allianceOffers: 'CHE' }]) {
      const turns = part.turns.map((turn) => ({ ...turn, ...strange }));
      expect(fromRecord(rhine, { ...record, parts: [{ ...part, turns }] })).toBeUndefined();
    }
    const unknown = {
      ...part,
      turns: part.turns.map((turn) => ({ ...turn, alliancesLeft: ['CHE'] })),
    };
    expect(() => [...replay(rhine, unknown)]).toThrow(ReplayError);
  });

  it('stops at the first turn whose seed differs from the recorded one', () => {
    const { part } = play();
    const [first, second] = part.turns;
    if (!first || !second) throw new Error('two turns were played');
    const diverged = { ...part, turns: [first, { ...second, seed: second.seed + 1 }] };
    const turns = replay(rhine, diverged);

    expect(turns.next().done).toBe(false);
    expect(() => turns.next()).toThrow(
      new ReplayError(11, 'the seed differs from the recorded one'),
    );
  });

  it('stops at a turn whose input the rules forbid', () => {
    const { part } = play();
    const [first] = part.turns;
    if (!first) throw new Error('a turn was played');
    const marching = { ...first, orders: [{ from: 'alsace', to: 'saarland', size: 99_000 }] };
    const atWar = { ...first, wars: ['CHE'] };

    expect(() => [...replay(rhine, { ...part, turns: [marching] })]).toThrow(ReplayError);
    expect(() => [...replay(rhine, { ...part, turns: [atWar] })]).toThrow(
      new ReplayError(10, 'CHE is not at war with FRA'),
    );
  });
});

describe('fromRecord', () => {
  const { record, part } = play();
  const stored = JSON.parse(JSON.stringify(record)) as Record<string, unknown>;
  const [entry] = part.turns;
  const withPart = (changes: Record<string, unknown>) => ({
    ...stored,
    parts: [{ ...part, ...changes }],
  });
  const withEntry = (changes: Record<string, unknown>) =>
    withPart({ turns: [{ ...entry, ...changes }] });

  it('reads a stored record back', () => {
    expect(fromRecord(rhine, stored)).toEqual(record);
  });

  it('reads a part that starts from a save of another version, which only its replay refuses', () => {
    const older = { ...part.start, version: SAVE_VERSION - 1 };
    const read = fromRecord(rhine, withPart({ start: older }));

    expect(read?.parts[0]?.start).toEqual(older);
    expect(() => [...replay(rhine, { ...part, start: older })]).toThrow(
      new ReplayError(10, 'the start does not fit the world'),
    );
  });

  it('refuses another version, no part, or a part with no commit or a start without a country of the world, a turn or a seed', () => {
    expect(fromRecord(rhine, { ...stored, version: RECORD_VERSION + 1 })).toBeUndefined();
    expect(fromRecord(rhine, { ...stored, parts: [] })).toBeUndefined();
    expect(fromRecord(rhine, withPart({ commit: '' }))).toBeUndefined();
    expect(fromRecord(rhine, withPart({ start: 'save' }))).toBeUndefined();
    expect(fromRecord(rhine, withPart({ start: { ...part.start, country: 7 } }))).toBeUndefined();
    expect(
      fromRecord(rhine, withPart({ start: { ...part.start, country: 'ITA' } })),
    ).toBeUndefined();
    expect(fromRecord(rhine, withPart({ start: { ...part.start, turn: 0 } }))).toBeUndefined();
    expect(fromRecord(rhine, withPart({ start: { ...part.start, seed: -1 } }))).toBeUndefined();
    expect(fromRecord(rhine, 'record')).toBeUndefined();
  });

  it('refuses a turn of the wrong shape', () => {
    expect(fromRecord(rhine, withPart({ turns: 'none' }))).toBeUndefined();
    expect(fromRecord(rhine, withEntry({ seed: -1 }))).toBeUndefined();
    expect(fromRecord(rhine, withEntry({ wars: 'DEU' }))).toBeUndefined();
    expect(fromRecord(rhine, withEntry({ wars: ['ITA'] }))).toBeUndefined();
    expect(
      fromRecord(rhine, withEntry({ orders: [{ from: 'alsace', to: 'lorraine', size: 0 }] })),
    ).toBeUndefined();
    expect(
      fromRecord(rhine, withEntry({ orders: [{ from: 'alsace', to: 'rome', size: 1 }] })),
    ).toBeUndefined();
    expect(fromRecord(rhine, withEntry({ recruits: { rome: 500 } }))).toBeUndefined();
    expect(fromRecord(rhine, withEntry({ recruits: { alsace: 0.5 } }))).toBeUndefined();
    expect(fromRecord(rhine, withEntry({ disbanding: { rome: 500 } }))).toBeUndefined();
    expect(fromRecord(rhine, withEntry({ disbanding: { alsace: 0 } }))).toBeUndefined();
    expect(fromRecord(rhine, withEntry({ givenBack: undefined }))).toBeUndefined();
    expect(fromRecord(rhine, withEntry({ givenBack: ['rome'] }))).toBeUndefined();
    const given = { region: 'baden', to: 'DEU', wars: [], answered: 0, left: [] };
    expect(fromRecord(rhine, withEntry({ givenBack: [given] }))).toBeDefined();
    for (const broken of [
      { region: 'rome' },
      { to: 'ROM' },
      { wars: ['ROM'] },
      { answered: 0.5 },
      { left: 1 },
    ]) {
      expect(
        fromRecord(rhine, withEntry({ givenBack: [{ ...given, ...broken }] })),
      ).toBeUndefined();
    }
    expect(fromRecord(rhine, withEntry({ closed: undefined }))).toBeUndefined();
    expect(fromRecord(rhine, withEntry({ offers: ['ATL'] }))).toBeUndefined();
    expect(fromRecord(rhine, withEntry({ fortifying: undefined }))).toBeUndefined();
    expect(fromRecord(rhine, withEntry({ fortifying: ['rome'] }))).toBeUndefined();
    expect(fromRecord(rhine, withEntry({ shares: undefined }))).toBeUndefined();
    const shares = { welfare: 50, espionage: 1, culture: 101, training: 0 };
    expect(fromRecord(rhine, withEntry({ shares }))).toBeUndefined();
    expect(fromRecord(rhine, withEntry({ sharesLeft: shares }))).toBeUndefined();
  });
});
