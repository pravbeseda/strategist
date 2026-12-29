import type { Budget } from './budget.ts';
import type { GameState } from './game.ts';
import type { CountryId, World } from './model.ts';
import { isSeed } from './random.ts';
import type { Seed } from './random.ts';
import { isPublicStat, RANKED_STATS, ranking } from './ranking.ts';
import type { RankedStat } from './ranking.ts';
import { isRecord as isObject } from './save.ts';
import type { Turn } from './turn.ts';

/**
 * Raised whenever older histories no longer fit the shape, `RANKED_STATS` or `BUDGET_LINES`; they
 * are then dropped.
 */
export const HISTORY_VERSION = 1;

/** The last turns a history keeps in full; of those before it keeps one in `HISTORY_STEP`. */
const HISTORY_RECENT = 100;
const HISTORY_STEP = 5;

/**
 * What a history keeps of a budget, in this order: where its coins came from and where they went.
 * What was collected is among them, since the rounded lines before it need not leave it exactly.
 */
export const BUDGET_LINES = [
  'taxes',
  'trade',
  'sanctions',
  'collected',
  'mission',
  'upkeep',
  'welfare',
  'espionage',
  'culture',
  'training',
  'income',
] as const satisfies readonly (keyof Budget)[];

export type BudgetLine = (typeof BUDGET_LINES)[number];

/** Where the countries stood on a turn. */
export interface HistoryFrame {
  readonly turn: number;
  /**
   * For each country that held a region, a number for each of `RANKED_STATS`: what `ranking` tells
   * of it, the value where that is for everyone to see and the place where it is not.
   */
  readonly countries: Readonly<Record<CountryId, readonly number[]>>;
  /**
   * The budget the player's country was paid by as the turn ended, a number for each of
   * `BUDGET_LINES`; left out until then, and of a turn played before the history kept them.
   */
  readonly budget?: readonly number[];
}

/** Where the countries stood on the turns of a game, for the charts of the statistics. */
export interface GameHistory {
  readonly version: typeof HISTORY_VERSION;
  /** The seed of the game on the turn of the last frame, which tells whose history it is. */
  readonly seed: Seed;
  /** From the oldest; never empty. */
  readonly frames: readonly HistoryFrame[];
  /** Set once the turns it lacked were looked for in the record of the game. */
  readonly pastSought?: true;
}

/** Where the countries stand now, the values to six digits. */
export function frameOf(state: GameState): HistoryFrame {
  const countries: Record<CountryId, number[]> = {};
  for (const stat of RANKED_STATS) {
    for (const { country, place, value } of ranking(state, stat)) {
      (countries[country] ??= []).push(value === undefined ? place : sixDigits(value));
    }
  }
  return { turn: state.turn, countries };
}

const sixDigits = (value: number): number => +value.toPrecision(6);

/** The frame with the player's budget of its turn, to six digits. */
export function withBudget(frame: HistoryFrame, budget: Budget): HistoryFrame {
  return { ...frame, budget: BUDGET_LINES.map((line) => sixDigits(budget[line])) };
}

/** What `frame` holds of the player's budget, if it does. */
export function budgetIn({
  budget,
}: HistoryFrame): Readonly<Record<BudgetLine, number>> | undefined {
  if (!budget) return undefined;
  const lines = BUDGET_LINES.map((line, index) => [line, budget[index] ?? 0]);
  return Object.fromEntries(lines) as Record<BudgetLine, number>;
}

/** What `frame` holds of `country`: its value by a public `stat`, its place by a secret one. */
export function valueIn(
  frame: HistoryFrame,
  country: CountryId,
  stat: RankedStat,
): number | undefined {
  return frame.countries[country]?.[RANKED_STATS.indexOf(stat)];
}

/** The place of `country` by `stat` in `frame`, equal values sharing one. */
export function placeIn(
  frame: HistoryFrame,
  country: CountryId,
  stat: RankedStat,
): number | undefined {
  const own = valueIn(frame, country, stat);
  if (own === undefined || !isPublicStat(stat)) return own;
  const above = Object.keys(frame.countries).filter(
    (other) => (valueIn(frame, other, stat) ?? own) > own,
  );
  return above.length + 1;
}

/** A history that begins with the game as it stands. */
export function startHistory(state: GameState): GameHistory {
  return { version: HISTORY_VERSION, seed: state.seed, frames: [frameOf(state)] };
}

/**
 * The history once a turn has ended in `state`: with what was `paid` in it, and with the turn
 * `state` begins, its older turns thinned out.
 */
export function recordFrame(
  history: GameHistory,
  { state, paid }: Pick<Turn, 'state' | 'paid'>,
): GameHistory {
  const played = history.frames.map((frame) =>
    paid && frame.turn === state.turn - 1 ? withBudget(frame, paid) : frame,
  );
  return { ...history, seed: state.seed, frames: thinned([...played, frameOf(state)]) };
}

/** Of `frames`, from the oldest, those a history keeps. */
export function thinned(frames: readonly HistoryFrame[]): readonly HistoryFrame[] {
  const last = frames.at(-1)?.turn ?? 0;
  return frames.filter(
    ({ turn }) => turn > last - HISTORY_RECENT || (turn - 1) % HISTORY_STEP === 0,
  );
}

/**
 * The history to go on with for the game in `state`: the one given when it ends on the game's turn
 * with the game's seed, as `resumeRecord` tells a record's game, and a new one otherwise.
 */
export function resumeHistory(history: GameHistory | undefined, state: GameState): GameHistory {
  const ofGame = history?.seed === state.seed && history.frames.at(-1)?.turn === state.turn;
  return ofGame ? history : startHistory(state);
}

/**
 * The history a stored value holds, or `undefined` when it does not fit: another version, no seed,
 * no frame, frames out of order, a frame without a number for each indicator of each of its
 * countries, all of the world, or one with a budget without a number for each of its lines.
 */
export function fromHistory(world: World, value: unknown): GameHistory | undefined {
  if (!isObject(value) || value['version'] !== HISTORY_VERSION) return undefined;
  const { seed, frames, pastSought } = value;
  if (!isSeed(seed) || !Array.isArray(frames) || frames.length === 0) return undefined;
  const read = frames as readonly unknown[];
  if (!read.every((frame): frame is HistoryFrame => isFrame(world, frame))) return undefined;
  if (read.some(({ turn }, index) => turn <= (read[index - 1]?.turn ?? 0))) return undefined;
  return {
    version: HISTORY_VERSION,
    seed,
    frames: read,
    ...(pastSought === true && { pastSought }),
  };
}

function isFrame(world: World, value: unknown): value is HistoryFrame {
  if (!isObject(value) || !Number.isSafeInteger(value['turn'])) return false;
  const { countries, budget } = value;
  return (
    isObject(countries) &&
    Object.entries(countries).every(
      ([country, standing]) =>
        world.countries.has(country) && areNumbers(standing, RANKED_STATS.length),
    ) &&
    (budget === undefined || areNumbers(budget, BUDGET_LINES.length))
  );
}

const areNumbers = (value: unknown, count: number): boolean =>
  Array.isArray(value) && value.length === count && value.every(Number.isFinite);
