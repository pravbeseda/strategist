/** A whole number from 0 to 2³² − 1 that, with the rules, decides every chance in a game. */
export type Seed = number;

export const isSeed = (value: unknown): value is Seed =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value < 2 ** 32;

/**
 * The one source of the chances of a turn: the numbers a seed decides, in the order they are rolled
 * (mulberry32). Every roll moves the seed one step, so the seed a turn ends with tells how many it
 * took.
 */
export class Dice {
  private current: Seed;

  constructor(seed: Seed) {
    this.current = seed;
  }

  /** The seed after the rolls so far, whose dice roll on from here. */
  get seed(): Seed {
    return this.current;
  }

  /** The next number in [0, 1). */
  roll(): number {
    const seed = (this.current + 0x6d2b79f5) >>> 0;
    this.current = seed;
    let mixed = Math.imul(seed ^ (seed >>> 15), seed | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32;
  }
}

/** The chance a measure gives: a straight line from 0 at `from` to 1 at `to`, held to both. */
export function between(value: number, from: number, to: number): number {
  return Math.max(0, Math.min(1, (value - from) / (to - from)));
}

/** `items` in an order `dice` decide (Fisher–Yates). */
export function shuffle<T>(items: readonly T[], dice: Dice): T[] {
  const shuffled = [...items];
  for (let last = shuffled.length - 1; last > 0; last--) {
    const pick = Math.floor(dice.roll() * (last + 1));
    [shuffled[last], shuffled[pick]] = [shuffled[pick] as T, shuffled[last] as T];
  }
  return shuffled;
}
