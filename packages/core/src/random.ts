/** A whole number from 0 to 2³² − 1 that, with the rules, decides every chance in a game. */
export type Seed = number;

export const isSeed = (value: unknown): value is Seed =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value < 2 ** 32;

/** The number in [0, 1) that `seed` gives, and the seed after it (mulberry32). */
export function draw(seed: Seed): { value: number; seed: Seed } {
  const advanced = (seed + 0x6d2b79f5) >>> 0;
  let mixed = Math.imul(advanced ^ (advanced >>> 15), advanced | 1);
  mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
  return { value: ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32, seed: advanced };
}

/** `items` in an order `seed` decides (Fisher–Yates), and the seed after it. */
export function shuffle<T>(items: readonly T[], seed: Seed): { items: T[]; seed: Seed } {
  const shuffled = [...items];
  let current = seed;
  for (let last = shuffled.length - 1; last > 0; last--) {
    const drawn = draw(current);
    current = drawn.seed;
    const pick = Math.floor(drawn.value * (last + 1));
    [shuffled[last], shuffled[pick]] = [shuffled[pick] as T, shuffled[last] as T];
  }
  return { items: shuffled, seed: current };
}
