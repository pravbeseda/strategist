/** The numbers of the army's balance. */
export interface ArmyRules {
  /** Coins a soldier costs each turn. */
  readonly upkeep: number;
  /** Coins a recruit costs. */
  readonly recruitPrice: number;
  /** The share of a region's people it recruits at most in a turn. */
  readonly mobilisation: number;
}

/**
 * The balance of the army, to be tuned here alone: the rest of the game reads these numbers and
 * calls the curves below, and the tests reckon with numbers of their own.
 */
// shortcut: one army for every country; per-country rates replace it with the economy.
export const ARMY: ArmyRules = { upkeep: 10, recruitPrice: 1_000, mobilisation: 0.01 };

/** Coins an army of `soldiers` costs each turn. */
export function armyUpkeep(soldiers: number): number {
  return soldiers * ARMY.upkeep;
}

/** The most soldiers `coins` a turn keep. */
export function soldiersFor(coins: number): number {
  return Math.max(0, Math.floor(coins / ARMY.upkeep));
}
