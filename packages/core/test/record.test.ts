import { describe, expect, it } from 'vitest';

import {
  cancelOrder,
  endTurn,
  fromRecord,
  giveOrder,
  makePeace,
  newGame,
  RECORD_VERSION,
  recordTurn,
  replay,
  ReplayError,
  resumeRecord,
  setRecruitment,
  startRecord,
  toSave,
} from '../src/index.ts';
import type { GameRecord, GameState, RecordPart, Turn } from '../src/index.ts';
import { rhine } from './worlds.ts';

/** France on the Rhine at turn 10, at war with Germany long enough to make peace, Lorraine's 1,000 ordered into Alsace. */
const start: GameState = giveOrder(
  { ...newGame(rhine, 'FRA', 7), turn: 10, wars: [{ country: 'DEU', calmSince: 2 }] },
  rhine,
  { from: 'lorraine', to: 'alsace', size: 1_000 },
);

/** What the player does in each turn played from `start`. */
const moves: readonly ((state: GameState) => GameState)[] = [
  (state) => {
    const peaceful = makePeace(cancelOrder(state, 'lorraine', 'alsace'), 'DEU');
    const ordered = giveOrder(peaceful, rhine, { from: 'alsace', to: 'lorraine', size: 2_000 });
    return setRecruitment(ordered, 'alsace', 500);
  },
  (state) => giveOrder(state, rhine, { from: 'alsace', to: 'basel', size: 8_000 }),
  (state) => state,
];

/** The game played from `start` on one commit, recorded as the client records it. */
function play(): { record: GameRecord; part: RecordPart; turns: Turn[]; state: GameState } {
  let record = startRecord(start, 'abc123');
  let state = start;
  const turns: Turn[] = [];
  for (const move of moves) {
    state = move(state);
    record = recordTurn(record, state);
    const turn = endTurn(state, rhine);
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

  it('adds the seed, the wars, the orders and the recruits as the player ends each turn', () => {
    const { part } = play();

    expect(part.turns[0]).toEqual({
      seed: start.seed,
      wars: [],
      orders: [{ from: 'alsace', to: 'lorraine', size: 2_000 }],
      recruits: { alsace: 500 },
    });
    expect(part.turns).toHaveLength(3);
  });

  it('adds a turn to the last part only', () => {
    const { record, state } = play();
    const resumed = resumeRecord(rhine, record, state, 'def456');

    const [earlier, later] = recordTurn(resumed, state).parts;

    expect(earlier?.turns).toHaveLength(3);
    expect(later?.turns).toHaveLength(1);
  });
});

describe('resumeRecord', () => {
  it('goes on with the record on its commit when it replays to the game', () => {
    const { record, state } = play();

    expect(resumeRecord(rhine, record, state, 'abc123')).toBe(record);
  });

  it('leaves aside the input of the turn in progress: orders, recruits and peace', () => {
    const { record, state } = play();
    const ordered = giveOrder(state, rhine, { from: 'lorraine', to: 'alsace', size: 1_000 });
    const playing = setRecruitment({ ...ordered, wars: [] }, 'lorraine', 100);

    expect(resumeRecord(rhine, record, playing, 'abc123')).toBe(record);
  });

  it('starts a new record from the game when the record does not replay to it', () => {
    const { record, state } = play();
    const other = { ...state, army: { ...state.army, alsace: 1 } };

    expect(resumeRecord(rhine, record, other, 'abc123')).toEqual(startRecord(other, 'abc123'));
  });

  it('starts a new record for another country or turn, or with none kept', () => {
    const { record, state } = play();
    const later = { ...state, turn: state.turn + 1 };
    const german = { ...state, country: 'DEU' };

    expect(resumeRecord(rhine, record, later, 'abc123')).toEqual(startRecord(later, 'abc123'));
    expect(resumeRecord(rhine, record, german, 'abc123')).toEqual(startRecord(german, 'abc123'));
    expect(resumeRecord(rhine, undefined, state, 'abc123')).toEqual(startRecord(state, 'abc123'));
  });

  it('goes on in a new part from the game when it resumes on another commit', () => {
    const { record, state } = play();

    expect(resumeRecord(rhine, record, state, 'def456')).toEqual({
      version: RECORD_VERSION,
      parts: [...record.parts, { commit: 'def456', start: toSave(state), turns: [] }],
    });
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
    expect(first?.played.wars).toEqual([]);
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

  it('refuses another version, no part, or a part with no commit or a start that does not fit the world', () => {
    expect(fromRecord(rhine, { ...stored, version: RECORD_VERSION + 1 })).toBeUndefined();
    expect(fromRecord(rhine, { ...stored, parts: [] })).toBeUndefined();
    expect(fromRecord(rhine, withPart({ commit: '' }))).toBeUndefined();
    expect(
      fromRecord(rhine, withPart({ start: { ...part.start, country: 'ITA' } })),
    ).toBeUndefined();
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
  });
});
