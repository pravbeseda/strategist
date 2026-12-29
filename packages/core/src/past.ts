import type { GameState } from './game.ts';
import { recordFrame, startHistory, thinned } from './history.ts';
import type { GameHistory, HistoryFrame } from './history.ts';
import type { World } from './model.ts';
import { replay, ReplayError } from './record.ts';
import type { GameRecord, RecordPart } from './record.ts';
import { fromSave } from './save.ts';

/**
 * Whether `history` lacks turns that `record` may give it: budgets it did not keep yet when they
 * were played, or turns before it began. A history that was given its past lacks nothing, whatever
 * the record held.
 */
export function lacksPast(history: GameHistory, record: GameRecord): boolean {
  if (history.pastSought) return false;
  const begun = record.parts[0]?.start.turn ?? Infinity;
  return (
    history.frames.slice(0, -1).some(({ budget }) => budget === undefined) ||
    (history.frames[0]?.turn ?? 0) > begun
  );
}

/**
 * The frames of the turns of `record`, played again; `onTurn` is told each turn as it is done. By
 * today's rules a part played by others may come out differently without its seeds telling at once,
 * so a part counts only when it ends with the people and the coins the next one begins with. The
 * past begins after the last that does not, or that cannot be played again, so that it has no gap.
 */
export function pastOf(
  world: World,
  record: GameRecord,
  onTurn: (turn: number) => void = () => undefined,
): HistoryFrame[] {
  const frames = new Map<number, HistoryFrame>();
  for (const [index, part] of record.parts.entries()) {
    const played = framesOf(world, part, record.parts[index + 1], onTurn);
    if (!played) frames.clear();
    for (const frame of played ?? []) {
      // Two parts share a turn, which the later may begin with regions given back already.
      frames.set(frame.turn, { ...frame, ...frames.get(frame.turn) });
    }
  }
  return [...frames.values()];
}

/** The frames of `part`, or `undefined` when today's rules do not play it to where `next` begins. */
function framesOf(
  world: World,
  part: RecordPart,
  next: RecordPart | undefined,
  onTurn: (turn: number) => void,
): readonly HistoryFrame[] | undefined {
  let state = fromSave(world, part.start);
  if (!state) return undefined;
  let history = startHistory(state);
  try {
    for (const { played, turn } of replay(world, part)) {
      history = recordFrame(history, turn);
      state = turn.state;
      onTurn(played.turn);
    }
  } catch (error) {
    if (error instanceof ReplayError) return undefined;
    throw error;
  }
  const begun = next && fromSave(world, next.start);
  return next && !(begun && isSameTurn(state, begun)) ? undefined : history.frames;
}

/** Whether two states are of one turn of one game: what a player does within it changes neither. */
function isSameTurn(state: GameState, other: GameState): boolean {
  return (
    state.turn === other.turn &&
    Object.entries(state.population).every(
      ([region, people]) => people === other.population[region],
    ) &&
    Object.entries(state.countries).every(
      ([country, { treasury }]) => treasury === other.countries[country]?.treasury,
    )
  );
}

/** The history with the `frames` it lacks, and the budgets those it has lack. */
export function withPast(history: GameHistory, frames: readonly HistoryFrame[]): GameHistory {
  const past = new Map(frames.map((frame) => [frame.turn, frame]));
  const [first] = history.frames;
  const whole = [
    ...frames.filter(({ turn }) => turn < (first?.turn ?? Infinity)),
    ...history.frames.map((frame) => ({ ...past.get(frame.turn), ...frame })),
  ];
  return { ...history, pastSought: true, frames: thinned(whole) };
}
