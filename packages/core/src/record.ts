import { giveOrder, makePeace, setRecruitment } from './game.ts';
import type { GameState, Order } from './game.ts';
import type { CountryId, RegionId, World } from './model.ts';
import { isSeed } from './random.ts';
import type { Seed } from './random.ts';
import { fromSave, isRecord as isObject, toSave } from './save.ts';
import type { SavedGame } from './save.ts';
import { endTurn } from './turn.ts';
import type { Turn } from './turn.ts';

/** Raised whenever the shape of a game record changes; older records are then refused. */
export const RECORD_VERSION = 1;

/** The player's part of a turn, as they ended it. */
export interface RecordedTurn {
  /** The seed the turn was played with, which decides every chance in it. */
  readonly seed: Seed;
  /** The countries still at war with the player. */
  readonly wars: readonly CountryId[];
  readonly orders: readonly Order[];
  readonly recruits: Readonly<Record<RegionId, number>>;
}

/**
 * A game as it can be played again: the save of the turn it began on and each turn the player has
 * ended since, to be replayed by the rules of the commit it was played on.
 */
export interface GameRecord {
  readonly version: number;
  /** The commit the game was played on, `dev` outside a release. */
  readonly commit: string;
  readonly start: SavedGame;
  readonly turns: readonly RecordedTurn[];
}

export function startRecord(state: GameState, commit: string): GameRecord {
  return { version: RECORD_VERSION, commit, start: toSave(state), turns: [] };
}

/** Adds the turn the player ends in `state`. */
export function recordTurn(record: GameRecord, state: GameState): GameRecord {
  const { seed, wars, orders, recruits } = state;
  const turn = { seed, wars: wars.map(({ country }) => country), orders, recruits };
  return { ...record, turns: [...record.turns, turn] };
}

/** Whether `record` leads to the game in `state`: the same country, up to the same turn. */
export function recordFits(record: GameRecord, state: GameState): boolean {
  return (
    record.start.country === state.country && record.start.turn + record.turns.length === state.turn
  );
}

/**
 * The record a stored value holds, or `undefined` when it does not fit: another version, no commit,
 * a start `fromSave` refuses, or a turn not of the shape `RecordedTurn` gives, with countries and
 * regions of the world. Whether the rules allow each turn's input only its replay tells.
 */
export function fromRecord(world: World, value: unknown): GameRecord | undefined {
  if (!isObject(value) || value['version'] !== RECORD_VERSION) return undefined;
  const { commit, start, turns } = value;
  if (typeof commit !== 'string' || commit === '' || !fromSave(world, start)) return undefined;
  if (!Array.isArray(turns)) return undefined;
  const entries = turns as readonly unknown[];
  if (!entries.every((turn): turn is RecordedTurn => isRecordedTurn(world, turn))) return undefined;
  return { version: RECORD_VERSION, commit, start: start as SavedGame, turns: entries };
}

function isRecordedTurn(world: World, value: unknown): value is RecordedTurn {
  if (!isObject(value)) return false;
  const { seed, wars, orders, recruits } = value;
  return (
    isSeed(seed) &&
    Array.isArray(wars) &&
    wars.every((country) => typeof country === 'string' && world.countries.has(country)) &&
    Array.isArray(orders) &&
    orders.every(
      (order) =>
        isObject(order) &&
        typeof order['from'] === 'string' &&
        world.regions.has(order['from']) &&
        typeof order['to'] === 'string' &&
        world.regions.has(order['to']) &&
        isSoldiers(order['size']),
    ) &&
    isObject(recruits) &&
    Object.entries(recruits).every(
      ([region, size]) => world.regions.has(region) && isSoldiers(size),
    )
  );
}

const isSoldiers = (value: unknown): boolean =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 1;

/** A turn played again: the state the player ended it in, and what the turn did. */
export interface ReplayedTurn {
  readonly played: GameState;
  readonly turn: Turn;
}

/** A turn of a record that cannot be played again as it was. */
export class ReplayError extends Error {
  readonly turn: number;

  constructor(turn: number, reason: string) {
    super(`Turn ${String(turn)}: ${reason}`);
    this.name = 'ReplayError';
    this.turn = turn;
  }
}

/**
 * Plays the record's turns again, one by one: from the state the last left, it makes peace with
 * every country no longer at war, gives the orders in their order and sets the recruits, through
 * the rules the client plays by, then ends the turn. Throws `ReplayError` at the first turn whose
 * seed differs from the recorded one, which means the rules differ from those it was played by, or
 * whose input the rules forbid.
 */
export function* replay(world: World, record: GameRecord): Generator<ReplayedTurn, void, void> {
  let state = fromSave(world, record.start);
  if (!state) throw new ReplayError(record.start.turn, 'the start does not fit the world');
  for (const entry of record.turns) {
    if (state.seed !== entry.seed) {
      throw new ReplayError(state.turn, 'the seed differs from the recorded one');
    }
    const played = playInput({ ...state, orders: [], recruits: {} }, world, entry);
    const turn = endTurn(played, world);
    yield { played, turn };
    state = turn.state;
  }
}

function playInput(state: GameState, world: World, entry: RecordedTurn): GameState {
  const strange = entry.wars.find((country) => !state.wars.some((war) => war.country === country));
  if (strange !== undefined) {
    throw new ReplayError(state.turn, `${strange} is not at war with ${state.country}`);
  }
  try {
    let played = state.wars
      .filter(({ country }) => !entry.wars.includes(country))
      .reduce((now, { country }) => makePeace(now, country), state);
    played = entry.orders.reduce((now, order) => giveOrder(now, world, order), played);
    return Object.entries(entry.recruits).reduce(
      (now, [region, size]) => setRecruitment(now, region, size),
      played,
    );
  } catch (error) {
    if (error instanceof RangeError) throw new ReplayError(state.turn, error.message);
    throw error;
  }
}
