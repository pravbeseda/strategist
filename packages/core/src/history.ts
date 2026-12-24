import type { GameState } from './game.ts';
import type { CountryId, World } from './model.ts';
import { isSeed } from './random.ts';
import type { Seed } from './random.ts';
import { isPublicStat, RANKED_STATS, ranking } from './ranking.ts';
import type { RankedStat } from './ranking.ts';
import { isRecord as isObject } from './save.ts';

/** Raised whenever the shape of a history or `RANKED_STATS` changes; older histories are dropped. */
export const HISTORY_VERSION = 1;

/** The last turns a history keeps in full; of those before it keeps one in `HISTORY_STEP`. */
const HISTORY_RECENT = 100;
const HISTORY_STEP = 5;

/** Where the countries stood on a turn. */
export interface HistoryFrame {
  readonly turn: number;
  /**
   * For each country that held a region, a number for each of `RANKED_STATS`: what `ranking` tells
   * of it, the value where that is for everyone to see and the place where it is not.
   */
  readonly countries: Readonly<Record<CountryId, readonly number[]>>;
}

/** Where the countries stood on the turns of a game, for the charts of the statistics. */
export interface GameHistory {
  readonly version: typeof HISTORY_VERSION;
  /** The seed of the game on the turn of the last frame, which tells whose history it is. */
  readonly seed: Seed;
  /** From the oldest; never empty. */
  readonly frames: readonly HistoryFrame[];
}

/** Where the countries stand now, the values to six digits. */
export function frameOf(state: GameState, world: World): HistoryFrame {
  const countries: Record<CountryId, number[]> = {};
  for (const stat of RANKED_STATS) {
    for (const { country, place, value } of ranking(state, world, stat)) {
      (countries[country] ??= []).push(value === undefined ? place : +value.toPrecision(6));
    }
  }
  return { turn: state.turn, countries };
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
export function startHistory(state: GameState, world: World): GameHistory {
  return { version: HISTORY_VERSION, seed: state.seed, frames: [frameOf(state, world)] };
}

/** The history with the turn `state` begins, its older turns thinned out. */
export function recordFrame(history: GameHistory, state: GameState, world: World): GameHistory {
  const frames = [...history.frames, frameOf(state, world)].filter(
    ({ turn }) => turn > state.turn - HISTORY_RECENT || (turn - 1) % HISTORY_STEP === 0,
  );
  return { ...history, seed: state.seed, frames };
}

/**
 * The history to go on with for the game in `state`: the one given when it ends on the game's turn
 * with the game's seed, as `resumeRecord` tells a record's game, and a new one otherwise.
 */
export function resumeHistory(
  history: GameHistory | undefined,
  state: GameState,
  world: World,
): GameHistory {
  const ofGame = history?.seed === state.seed && history.frames.at(-1)?.turn === state.turn;
  return ofGame ? history : startHistory(state, world);
}

/**
 * The history a stored value holds, or `undefined` when it does not fit: another version, no seed,
 * no frame, frames out of order, or a frame without a number for each indicator of each of its
 * countries, all of the world.
 */
export function fromHistory(world: World, value: unknown): GameHistory | undefined {
  if (!isObject(value) || value['version'] !== HISTORY_VERSION) return undefined;
  const { seed, frames } = value;
  if (!isSeed(seed) || !Array.isArray(frames) || frames.length === 0) return undefined;
  const read = frames as readonly unknown[];
  if (!read.every((frame): frame is HistoryFrame => isFrame(world, frame))) return undefined;
  if (read.some(({ turn }, index) => turn <= (read[index - 1]?.turn ?? 0))) return undefined;
  return { version: HISTORY_VERSION, seed, frames: read };
}

function isFrame(world: World, value: unknown): value is HistoryFrame {
  if (!isObject(value) || !Number.isSafeInteger(value['turn'])) return false;
  const { countries } = value;
  return (
    isObject(countries) &&
    Object.entries(countries).every(
      ([country, standing]) =>
        world.countries.has(country) &&
        Array.isArray(standing) &&
        standing.length === RANKED_STATS.length &&
        standing.every(Number.isFinite),
    )
  );
}
