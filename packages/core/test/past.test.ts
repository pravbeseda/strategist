import { describe, expect, it } from 'vitest';

import {
  budgetIn,
  endTurn,
  fromHistory,
  lacksPast,
  newGame,
  pastOf,
  recordFrame,
  recordTurn,
  resumeHistory,
  resumeRecord,
  setShares,
  startHistory,
  startRecord,
  withPast,
} from '../src/index.ts';
import type { GameHistory, GameRecord, GameState, HistoryFrame } from '../src/index.ts';
import { rhine as world } from './worlds.ts';

interface Played {
  readonly state: GameState;
  readonly record: GameRecord;
  readonly history: GameHistory;
}

const begin = (): Played => {
  const state = newGame(world, 'FRA', 7);
  return { state, record: startRecord(state, 'first'), history: startHistory(state) };
};

/** The game `turns` turns on, played on `commit`, a culture share of its own set each turn. */
function play(game: Played, turns: number, commit: string): Played {
  let { state, history } = game;
  let record = resumeRecord(game.record, state, commit);
  for (let turn = 0; turn < turns; turn++) {
    const shares = { welfare: 10, espionage: 0, culture: state.turn % 50, training: 0 };
    const played = setShares(state, shares);
    const ended = endTurn(played, world);
    record = recordTurn(record, played, ended.state);
    history = recordFrame(history, ended);
    state = ended.state;
  }
  return { state, record, history };
}

/** The history as a build that kept no budgets left it. */
const without = (history: GameHistory): GameHistory => ({
  ...history,
  frames: history.frames.map(({ turn, countries }) => ({ turn, countries })),
});

const turnsWithBudget = (frames: readonly HistoryFrame[]) =>
  frames.filter((frame) => budgetIn(frame)).map(({ turn }) => turn);

describe('the past of a record', () => {
  it('is what the history kept of its turns, over the builds it was played on', () => {
    const { record, history } = play(play(begin(), 3, 'first'), 4, 'second');
    const seen: number[] = [];

    const past = pastOf(world, record, (turn) => seen.push(turn));

    expect(withPast(without(history), past).frames).toEqual(history.frames);
    expect(seen).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it('leaves out a part that ends elsewhere than the next begins: other rules played it', () => {
    const { record } = play(play(begin(), 3, 'first'), 2, 'second');
    const [first, second] = record.parts;
    if (!first || !second) throw new Error('the record has two parts');
    const start = second.start as unknown as GameState;
    const richer = {
      ...start,
      countries: {
        ...start.countries,
        DEU: { ...start.countries.DEU, treasury: (start.countries.DEU?.treasury ?? 0) + 1 },
      },
    };

    const past = pastOf(world, { ...record, parts: [first, { ...second, start: richer }] });

    expect(turnsWithBudget(past)).not.toContain(1);
  });

  it('leaves out a part these rules cannot play again, and one whose start does not fit', () => {
    const { record } = play(play(begin(), 3, 'first'), 2, 'second');
    const [first, second] = record.parts;
    if (!first || !second) throw new Error('the record has two parts');
    const astray = { ...first, turns: first.turns.map((turn) => ({ ...turn, seed: 1 })) };
    const old = { ...first, start: { country: 'FRA', turn: 1, seed: 7 } };

    for (const part of [astray, old]) {
      const past = pastOf(world, { ...record, parts: [part, second] });
      expect(turnsWithBudget(past)).toEqual([4, 5]);
    }
  });
});

describe('a past with a part left out', () => {
  it('begins after it, so that no turns are missing in between', () => {
    const { record } = play(play(play(begin(), 3, 'first'), 3, 'second'), 3, 'third');
    const [first, second, third] = record.parts;
    if (!first || !second || !third) throw new Error('the record has three parts');
    const astray = { ...second, turns: second.turns.map((turn) => ({ ...turn, seed: 1 })) };

    const past = pastOf(world, { ...record, parts: [first, astray, third] });

    expect(past.map(({ turn }) => turn)).toEqual([7, 8, 9, 10]);
    expect(turnsWithBudget(past)).toEqual([7, 8, 9]);
  });
});

describe('a history given its past', () => {
  it('keeps the turns played since, and is thinned as if it had kept them all', () => {
    const early = play(begin(), 30, 'first');
    const late = play({ ...early, history: without(early.history) }, 90, 'first');
    const whole = play(begin(), 120, 'first');

    const filled = withPast(late.history, pastOf(world, early.record));

    expect(filled.frames).toEqual(whole.history.frames);
    expect(filled.seed).toBe(late.history.seed);
  });

  it('has the turns before it began too, when it was lost', () => {
    const { state, record, history } = play(begin(), 6, 'first');

    const filled = withPast(resumeHistory(undefined, state), pastOf(world, record));

    expect(filled.frames).toEqual(history.frames);
  });

  it('lacks nothing afterwards, whatever the record could give, and loads so', () => {
    const { record, history } = play(begin(), 3, 'first');
    expect(lacksPast(history, record)).toBe(false);
    expect(lacksPast(without(history), record)).toBe(true);
    expect(lacksPast(resumeHistory(undefined, play(begin(), 3, 'first').state), record)).toBe(true);

    const sought = withPast(without(history), []);

    expect(lacksPast(sought, record)).toBe(false);
    const loaded = fromHistory(world, JSON.parse(JSON.stringify(sought)));
    expect(loaded && lacksPast(loaded, record)).toBe(false);
    const turn = endTurn(play(begin(), 3, 'first').state, world);
    expect(lacksPast(recordFrame(sought, turn), record)).toBe(false);
  });
});
