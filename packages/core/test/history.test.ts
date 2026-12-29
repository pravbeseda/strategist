import { describe, expect, it } from 'vitest';

import {
  budget,
  BUDGET_LINES,
  budgetIn,
  endTurn,
  fromHistory,
  frameOf,
  HISTORY_VERSION,
  mustered,
  newGame,
  placeIn,
  RANKED_STATS,
  recordFrame,
  REPUTATION_LIMIT,
  resumeHistory,
  startHistory,
  valueIn,
  withBudget,
} from '../src/index.ts';
import type { GameHistory, GameState } from '../src/index.ts';
import { funds, rhine as world } from './worlds.ts';

const start = newGame(world, 'FRA', 7);

/** The game `turns` turns on, its values as they were: the history looks at the turn alone. */
const later = (turns: number): GameState => ({ ...start, turn: start.turn + turns, seed: turns });

/** The history of a game `turns` turns long. */
const historyOf = (turns: number): GameHistory =>
  Array.from({ length: turns }, (_, index) => later(index + 1)).reduce(
    (history, state) => recordFrame(history, { state, paid: undefined }),
    startHistory(start),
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
  const frame = frameOf(state);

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
    const without = frameOf(conquered);

    expect(valueIn(without, 'CHE', 'welfare')).toBeUndefined();
    expect(placeIn(without, 'CHE', 'welfare')).toBeUndefined();
    expect(placeIn(without, 'CHE', 'treasury')).toBeUndefined();
  });
});

describe('the budget of a frame', () => {
  it('is what the turn paid, to six digits, once the turn has ended', () => {
    const turn = endTurn(start, world);
    const [first, second] = recordFrame(startHistory(start), turn).frames;
    const { taxes = 0, upkeep = 0 } = turn.paid ?? {};

    expect(first && budgetIn(first)).toMatchObject({
      taxes: +taxes.toPrecision(6),
      upkeep: +upkeep.toPrecision(6),
    });
    expect(second && budgetIn(second)).toBeUndefined();
  });

  it('has nothing collected when the sanctions withhold everything, however the lines round', () => {
    const outcast: GameState = {
      ...start,
      population: { ...start.population, normandy: 3_404_242.3718 },
      countries: { ...start.countries, FRA: { ...funds(0), reputation: -REPUTATION_LIMIT } },
    };

    const kept = budgetIn(withBudget(frameOf(outcast), budget(outcast, world, 'FRA')));

    expect(kept?.taxes).toBeGreaterThan(0);
    expect(kept?.collected).toBe(0);
  });

  it('is the one given of a turn still being played', () => {
    const planned = budget(mustered(start), world, 'FRA');
    const frame = withBudget(frameOf(start), planned);

    expect(budgetIn(frame)?.trade).toBe(+planned.trade.toPrecision(6));
    expect(frame.countries).toEqual(frameOf(start).countries);
  });
});

describe('a history', () => {
  it('adds a frame a turn', () => {
    const turn = endTurn(start, world);
    const history = recordFrame(startHistory(start), turn);

    expect(turnsOf(history)).toEqual([1, 2]);
    expect(history.frames[1]).toEqual(frameOf(turn.state));
  });

  it('keeps the last 100 turns in full and every fifth of those before', () => {
    const turns = turnsOf(historyOf(119));

    expect(turns.slice(0, 5)).toEqual([1, 6, 11, 16, 21]);
    expect(turns.slice(4)).toEqual(Array.from({ length: 100 }, (_, index) => 21 + index));
  });

  it('goes on with its own game only', () => {
    const history = historyOf(3);

    expect(resumeHistory(history, later(3))).toBe(history);
    for (const other of [undefined, historyOf(2)]) {
      expect(turnsOf(resumeHistory(other, later(3)))).toEqual([4]);
    }
    expect(turnsOf(resumeHistory(history, { ...later(3), seed: 99 }))).toEqual([4]);
  });
});

describe('a stored history', () => {
  const history = recordFrame(historyOf(1), {
    state: later(2),
    paid: budget(start, world, 'FRA'),
  });
  const stored = () => JSON.parse(JSON.stringify(history)) as Record<string, unknown>;
  const [first, second, third] = history.frames;
  const standing = RANKED_STATS.map(() => 1);

  it('loads as it was, with the budgets it has', () => {
    expect(history.frames.map((frame) => budgetIn(frame) !== undefined)).toEqual([
      false,
      true,
      false,
    ]);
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
    ['a budget short', { ...stored(), frames: [{ ...first, budget: [1] }] }],
    [
      'a budget that is no number',
      { ...stored(), frames: [{ ...first, budget: BUDGET_LINES.map(() => null) }] },
    ],
  ])('is dropped with %s', (_, value) => {
    expect(fromHistory(world, value)).toBeUndefined();
  });
});
