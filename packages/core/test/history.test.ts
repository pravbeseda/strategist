import { describe, expect, it } from 'vitest';

import {
  endTurn,
  fromHistory,
  frameOf,
  HISTORY_VERSION,
  newGame,
  placeIn,
  RANKED_STATS,
  recordFrame,
  resumeHistory,
  startHistory,
  valueIn,
} from '../src/index.ts';
import type { GameHistory, GameState } from '../src/index.ts';
import { funds, rhine as world } from './worlds.ts';

const start = newGame(world, 'FRA', 7);

/** The game `turns` turns on, its values as they were: the history looks at the turn alone. */
const later = (turns: number): GameState => ({ ...start, turn: start.turn + turns, seed: turns });

/** The history of a game `turns` turns long. */
const historyOf = (turns: number): GameHistory =>
  Array.from({ length: turns }, (_, index) => later(index + 1)).reduce(
    (history, state) => recordFrame(history, state, world),
    startHistory(start, world),
  );

const turnsOf = ({ frames }: GameHistory) => frames.map(({ turn }) => turn);

describe('the frames of a history', () => {
  const state: GameState = {
    ...start,
    countries: {
      FRA: { ...funds(500), welfare: 60.123_456_789 },
      DEU: { ...funds(900), welfare: 70 },
      CHE: { ...funds(500), welfare: 60.123_456_789 },
    },
  };
  const frame = frameOf(state, world);

  it('hold the values that are for everyone to see, to six digits', () => {
    expect(frame.turn).toBe(1);
    expect(valueIn(frame, 'DEU', 'welfare')).toBe(70);
    expect(valueIn(frame, 'FRA', 'welfare')).toBe(60.1235);
    expect(valueIn(frame, 'FRA', 'population')).toBe(4_200_000);
  });

  it('hold the places alone of what is secret', () => {
    expect(['DEU', 'FRA', 'CHE'].map((country) => valueIn(frame, country, 'treasury'))).toEqual([
      1, 2, 2,
    ]);
  });

  it('give a place by every indicator, equal values sharing one', () => {
    expect(['DEU', 'FRA', 'CHE'].map((country) => placeIn(frame, country, 'welfare'))).toEqual([
      1, 2, 2,
    ]);
    expect(['DEU', 'FRA', 'CHE'].map((country) => placeIn(frame, country, 'treasury'))).toEqual([
      1, 2, 2,
    ]);
  });

  it('leave out a country without regions', () => {
    const conquered = { ...state, ownership: { ...state.ownership, basel: 'DEU' } };
    const without = frameOf(conquered, world);

    expect(valueIn(without, 'CHE', 'welfare')).toBeUndefined();
    expect(placeIn(without, 'CHE', 'welfare')).toBeUndefined();
    expect(placeIn(without, 'CHE', 'treasury')).toBeUndefined();
  });
});

describe('a history', () => {
  it('adds a frame a turn', () => {
    const turn = endTurn(start, world);
    const history = recordFrame(startHistory(start, world), turn.state, world);

    expect(turnsOf(history)).toEqual([1, 2]);
    expect(history.frames[1]).toEqual(frameOf(turn.state, world));
  });

  it('keeps the last 100 turns in full and every fifth of those before', () => {
    const turns = turnsOf(historyOf(119));

    expect(turns.slice(0, 5)).toEqual([1, 6, 11, 16, 21]);
    expect(turns.slice(4)).toEqual(Array.from({ length: 100 }, (_, index) => 21 + index));
  });

  it('goes on with its own game only', () => {
    const history = historyOf(3);

    expect(resumeHistory(history, later(3), world)).toBe(history);
    for (const other of [undefined, historyOf(2)]) {
      expect(turnsOf(resumeHistory(other, later(3), world))).toEqual([4]);
    }
    expect(turnsOf(resumeHistory(history, { ...later(3), seed: 99 }, world))).toEqual([4]);
  });
});

describe('a stored history', () => {
  const history = historyOf(2);
  const stored = () => JSON.parse(JSON.stringify(history)) as Record<string, unknown>;
  const [first, second, third] = history.frames;
  const standing = RANKED_STATS.map(() => 1);

  it('loads as it was', () => {
    expect(fromHistory(world, stored())).toEqual(history);
  });

  it.each<[string, unknown]>([
    ['nothing', undefined],
    ['text', 'broken'],
    ['another version', { ...stored(), version: HISTORY_VERSION + 1 }],
    ['no seed', { ...stored(), seed: undefined }],
    ['no frame', { ...stored(), frames: [] }],
    ['frames that are none', { ...stored(), frames: [first, null] }],
    ['turns out of order', { ...stored(), frames: [first, third, second] }],
    ['a part of a turn', { ...stored(), frames: [{ ...first, turn: 0.5 }] }],
    ['a frame without countries', { ...stored(), frames: [{ turn: 1 }] }],
    [
      'a country of another world',
      { ...stored(), frames: [{ turn: 1, countries: { XXX: standing } }] },
    ],
    ['an indicator short', { ...stored(), frames: [{ turn: 1, countries: { FRA: [1] } }] }],
    [
      'a value that is no number',
      { ...stored(), frames: [{ turn: 1, countries: { FRA: RANKED_STATS.map(() => null) } }] },
    ],
  ])('is dropped with %s', (_, value) => {
    expect(fromHistory(world, value)).toBeUndefined();
  });
});
