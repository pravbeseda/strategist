import type { GameState } from './game.ts';
import type { RegionId, World } from './model.ts';

/** Raised whenever the shape of a saved game changes; older saves are then dropped. */
export const SAVE_VERSION = 1;

/** A game as it is stored on the device. */
export interface SavedGame {
  readonly version: number;
  readonly turn: number;
  readonly population: Readonly<Record<RegionId, number>>;
}

export function toSave(state: GameState): SavedGame {
  return { version: SAVE_VERSION, turn: state.turn, population: state.population };
}

/**
 * The game a stored save holds, or `undefined` when it does not fit: another version, or another
 * set of regions than the world's, or values no game can have or keep. Saves come from outside the
 * code.
 */
export function fromSave(world: World, saved: unknown): GameState | undefined {
  if (!isRecord(saved) || saved['version'] !== SAVE_VERSION) return undefined;
  const { turn, population } = saved;
  if (typeof turn !== 'number' || !Number.isSafeInteger(turn) || turn < 1) return undefined;
  if (!isRecord(population)) return undefined;
  const regions = Object.keys(population);
  const fits =
    regions.length === world.regions.size &&
    regions.every((region) => {
      const people = population[region];
      return (
        world.regions.has(region) &&
        typeof people === 'number' &&
        people >= 0 &&
        // Past the safe integers growth would soon overflow to Infinity, which JSON cannot store.
        people <= Number.MAX_SAFE_INTEGER
      );
    });
  return fits ? { turn, population: population as Readonly<Record<RegionId, number>> } : undefined;
}

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
