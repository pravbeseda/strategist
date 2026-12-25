/** The numbers of the army's balance. */
export interface ArmyRules {
  /** Coins a soldier costs each turn in an army that is tiny beside its people. */
  readonly upkeep: number;
  /** What the soldiers over the people, times it, add to that, in parts of it; 0 adds nothing. */
  readonly crowding: number;
  /** Coins a recruit costs. */
  readonly recruitPrice: number;
  /** The share of a region's people it recruits at most in a turn. */
  readonly mobilisation: number;
  /** What a level of `TRAINING_LIMIT` adds to a soldier's strength of 1; 0 leaves training out. */
  readonly trainingStrength: number;
  /** Coins a turn for each soldier that hold a level of 50. */
  readonly trainingCost: number;
  /** The part of the way from its level to the one its spending holds an army goes in a turn. */
  readonly trainingPace: number;
}

/**
 * The balance of the army, to be tuned here alone: the rest of the game reads these numbers and
 * calls the curves below, and the tests reckon with numbers of their own.
 */
// shortcut: one army for every country; per-country rates replace it with the economy.
export const ARMY: ArmyRules = {
  upkeep: 10,
  crowding: 25,
  recruitPrice: 1_000,
  mobilisation: 0.01,
  trainingStrength: 4,
  trainingCost: 10,
  trainingPace: 0.05,
};

/** Coins an army of `soldiers` costs each turn a country of `people`: the larger, the more each. */
export function armyUpkeep(soldiers: number, people: number): number {
  return soldiers * ARMY.upkeep * (1 + (ARMY.crowding * soldiers) / Math.max(1, people));
}

/** What one more soldier adds to that. */
export function nextUpkeep(soldiers: number, people: number): number {
  return armyUpkeep(soldiers + 1, people) - armyUpkeep(soldiers, people);
}

/** The most soldiers `coins` a turn keep in a country of `people`. */
export function soldiersFor(coins: number, people: number): number {
  let most = 0;
  // By halves, so that the upkeep may grow with the army in any way.
  let beyond = Math.max(0, Math.floor(coins / ARMY.upkeep)) + 1;
  while (beyond - most > 1) {
    const middle = Math.floor((most + beyond) / 2);
    if (armyUpkeep(middle, people) <= coins) most = middle;
    else beyond = middle;
  }
  return most;
}

/** What no level reaches, however much is spent on it. */
export const TRAINING_LIMIT = 100;

/**
 * The level, from 0 to below `TRAINING_LIMIT`, that `coins` a turn hold in the end in an army of
 * `soldiers`.
 */
export function heldTraining(coins: number, soldiers: number): number {
  return coins > 0 && soldiers > 0
    ? (TRAINING_LIMIT * coins) / (coins + ARMY.trainingCost * soldiers)
    : 0;
}

/** The level a turn of `coins` leaves of `level` in an army of `soldiers`. */
export function trainingAfter(level: number, coins: number, soldiers: number): number {
  return level + ARMY.trainingPace * (heldTraining(coins, soldiers) - level);
}

/** The level of `soldiers` of `level` once `recruits`, who have none, have joined them. */
export function dilutedTraining(level: number, soldiers: number, recruits: number): number {
  return recruits > 0 ? (level * soldiers) / (soldiers + recruits) : level;
}

/** The untrained soldiers one of `level` is worth. */
export function soldierStrength(level: number): number {
  return 1 + (ARMY.trainingStrength * level) / TRAINING_LIMIT;
}

/**
 * The whole percent of `disposable` coins, `room` at most, that spent on training gives an army of
 * `soldiers` and this `upkeep` the most strength for each coin of both in the end.
 */
export function cheapestTraining(
  { upkeep, disposable }: { readonly upkeep: number; readonly disposable: number },
  soldiers: number,
  room: number,
): number {
  if (disposable <= 0 || soldiers === 0) return 0;
  let cheapest = 0;
  let most = 0;
  for (let percent = 0; percent <= room; percent++) {
    const coins = (disposable * percent) / 100;
    const worth = soldierStrength(heldTraining(coins, soldiers)) / (upkeep + coins);
    if (worth > most) {
      cheapest = percent;
      most = worth;
    }
  }
  return cheapest;
}
