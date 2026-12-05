import { describe, expect, it } from 'vitest';

import {
  cancelOrder,
  endTurn,
  fromRecord,
  giveOrder,
  makePeace,
  newGame,
  RECORD_VERSION,
  recordFits,
  recordTurn,
  replay,
  ReplayError,
  setRecruitment,
  startRecord,
  toSave,
} from '../src/index.ts';
import type { GameRecord, GameState, Turn } from '../src/index.ts';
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

/** The game played from `start`, recorded as the client records it. */
function play(): { record: GameRecord; turns: Turn[]; state: GameState } {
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
  return { record, turns, state };
}

describe('the game record', () => {
  it('starts from the save of its turn, with the commit and no turns', () => {
    expect(startRecord(start, 'abc123')).toEqual({
      version: RECORD_VERSION,
      commit: 'abc123',
      start: toSave(start),
      turns: [],
    });
  });

  it('adds the seed, the wars, the orders and the recruits as the player ends each turn', () => {
    const { record } = play();

    expect(record.turns[0]).toEqual({
      seed: start.seed,
      wars: [],
      orders: [{ from: 'alsace', to: 'lorraine', size: 2_000 }],
      recruits: { alsace: 500 },
    });
    expect(record.turns).toHaveLength(3);
  });

  it('fits the game it leads to, and no other turn or country', () => {
    const { record, state } = play();

    expect(recordFits(record, state)).toBe(true);
    expect(recordFits(record, { ...state, turn: state.turn + 1 })).toBe(false);
    expect(recordFits(record, { ...state, country: 'DEU' })).toBe(false);
  });
});

describe('replay', () => {
  it('plays every turn again to the very turns and state the game reached', () => {
    const { record, turns, state } = play();
    const replayed = [...replay(rhine, record)];

    expect(replayed.map(({ turn }) => turn)).toEqual(turns);
    expect(replayed.at(-1)?.turn.state).toEqual(state);
  });

  it('gives the state each turn was ended in, from the recorded input and not the orders the start held', () => {
    const { record } = play();
    const [first] = replay(rhine, record);

    expect(first?.played.orders).toEqual([{ from: 'alsace', to: 'lorraine', size: 2_000 }]);
    expect(first?.played.recruits).toEqual({ alsace: 500 });
    expect(first?.played.wars).toEqual([]);
  });

  it('stops at the first turn whose seed differs from the recorded one', () => {
    const { record } = play();
    const [first, second] = record.turns;
    if (!first || !second) throw new Error('two turns were played');
    const diverged = { ...record, turns: [first, { ...second, seed: second.seed + 1 }] };
    const turns = replay(rhine, diverged);

    expect(turns.next().done).toBe(false);
    expect(() => turns.next()).toThrow(
      new ReplayError(11, 'the seed differs from the recorded one'),
    );
  });

  it('stops at a turn whose input the rules forbid', () => {
    const { record } = play();
    const [first] = record.turns;
    if (!first) throw new Error('a turn was played');
    const marching = { ...first, orders: [{ from: 'alsace', to: 'saarland', size: 99_000 }] };
    const atWar = { ...first, wars: ['CHE'] };

    expect(() => [...replay(rhine, { ...record, turns: [marching] })]).toThrow(ReplayError);
    expect(() => [...replay(rhine, { ...record, turns: [atWar] })]).toThrow(
      new ReplayError(10, 'CHE is not at war with FRA'),
    );
  });
});

describe('fromRecord', () => {
  const { record } = play();
  const stored = JSON.parse(JSON.stringify(record)) as Record<string, unknown>;
  const [entry] = record.turns;
  const withEntry = (changes: Record<string, unknown>) => ({
    ...stored,
    turns: [{ ...entry, ...changes }],
  });

  it('reads a stored record back', () => {
    expect(fromRecord(rhine, stored)).toEqual(record);
  });

  it('refuses another version, no commit, or a start that does not fit the world', () => {
    expect(fromRecord(rhine, { ...stored, version: RECORD_VERSION + 1 })).toBeUndefined();
    expect(fromRecord(rhine, { ...stored, commit: '' })).toBeUndefined();
    expect(
      fromRecord(rhine, { ...stored, start: { ...record.start, country: 'ITA' } }),
    ).toBeUndefined();
    expect(fromRecord(rhine, 'record')).toBeUndefined();
  });

  it('refuses a turn of the wrong shape', () => {
    expect(fromRecord(rhine, { ...stored, turns: 'none' })).toBeUndefined();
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
