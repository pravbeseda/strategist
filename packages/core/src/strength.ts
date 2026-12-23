import { isOwnLand } from './culture.ts';
import { FORT_STRENGTH, fortLevel, REPUTATION_LIMIT } from './game.ts';
import type { GameState } from './game.ts';
import type { CountryId, RegionId } from './model.ts';

/** The factor of a defender's strength behind a fort of `level`, 0 for none. */
export function fortStrength(level: number): number {
  const strength = FORT_STRENGTH[level];
  if (strength === undefined) throw new RangeError(`No fort has level ${String(level)}`);
  return strength;
}

/** What a defender's strength is multiplied by on its country's own land, as `isOwnLand` gives it. */
export const HOME_STRENGTH = 1.25;

/** The share of a soldier's strength the worst reputation of its country takes. */
export const REPUTATION_STRENGTH = 0.5;

/** The share of its strength a soldier of a country of `reputation` keeps. */
export function reputationStrength(reputation: number): number {
  return 1 - (REPUTATION_STRENGTH * Math.abs(reputation)) / REPUTATION_LIMIT;
}

/** A defender's strength: the attackers of strength 1 it is worth, and the factors of it. */
export interface Defence {
  /** What `fortStrength` gives for the fort of its region. */
  readonly fort: number;
  /** `HOME_STRENGTH` on its own land, 1 elsewhere. */
  readonly home: number;
  /** What `reputationStrength` gives for its country. */
  readonly reputation: number;
  /** The product of the factors. */
  readonly total: number;
}

/**
 * The strength of a defender behind a fort of `level`, on its country's own land when `home`, for a
 * country of `reputation`.
 */
export function defence(level: number, home: boolean, reputation: number): Defence {
  const factors = {
    fort: fortStrength(level),
    home: home ? HOME_STRENGTH : 1,
    reputation: reputationStrength(reputation),
  };
  return { ...factors, total: factors.fort * factors.home * factors.reputation };
}

/** The strength of a defender of `region` for its holder, behind its fort or one of `level`. */
export function defenderStrength(
  state: Pick<GameState, 'forts' | 'ownership' | 'countries' | 'attitudes'>,
  region: RegionId,
  level: number = fortLevel(state, region),
): Defence {
  const holder = state.ownership[region];
  const home = holder !== undefined && isOwnLand(state, region, holder);
  const reputation = holder === undefined ? 0 : (state.countries[holder]?.reputation ?? 0);
  return defence(level, home, reputation);
}

/** The strength of an attacker of `country`: its reputation's share. */
export function attackerStrength(state: Pick<GameState, 'countries'>, country: CountryId): number {
  return reputationStrength(state.countries[country]?.reputation ?? 0);
}

/** The soldiers of strength `against` that `soldiers` of strength `strength` are worth. */
export function soldiersWorth(soldiers: number, strength: number, against: number): number {
  // Strengths are fractions with small denominators, so a millionth off a whole number is the
  // floating point's error.
  return Math.round((soldiers * strength * 1e6) / against) / 1e6;
}
