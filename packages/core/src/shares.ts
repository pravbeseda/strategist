import type { GameState, Shares } from './game.ts';

/** A whole budget in percent, which each share of it is at most. */
export const SHARES_LIMIT = 100;

/** What a country spends a share of its budget on. */
export type SharedLine = keyof Shares;

export const SHARED_LINES = [
  'welfare',
  'espionage',
  'culture',
  'training',
] as const satisfies SharedLine[];

export const NO_SHARES: Shares = { welfare: 0, espionage: 0, culture: 0, training: 0 };

/** The percent of a budget `shares` leave for the treasury, below 0 when they come to more. */
export function unshared(shares: Shares): number {
  return SHARED_LINES.reduce((left, line) => left - shares[line], SHARES_LIMIT);
}

/** Whether `value` holds a whole percent for each line, `SHARES_LIMIT` at most. */
export function areShares(value: unknown): value is Shares {
  if (typeof value !== 'object' || value === null) return false;
  return SHARED_LINES.every((line) => {
    const share = (value as Record<string, unknown>)[line];
    return (
      typeof share === 'number' &&
      Number.isSafeInteger(share) &&
      share >= 0 &&
      share <= SHARES_LIMIT
    );
  });
}

/**
 * The shares that give way, the first one first, where the treasury cannot pay for more than a
 * budget. The spies' never has to: it is a whole budget at most.
 */
const GIVING_WAY = ['welfare', 'culture', 'training'] as const satisfies SharedLine[];

/** `shares` with what they come to beyond `SHARES_LIMIT` taken from those that give way. */
export function withinBudget(shares: Shares): Shares {
  const next = { ...shares };
  let over = Math.max(0, -unshared(shares));
  for (const line of GIVING_WAY) {
    const cut = Math.min(over, next[line]);
    next[line] -= cut;
    over -= cut;
  }
  return next;
}

/**
 * `shares` of one budget at most with `percent` for `line`. The other lines keep theirs while all
 * of them fit into `SHARES_LIMIT`, and otherwise split what `percent` leaves in proportion, in
 * whole percents.
 */
export function withShare(shares: Shares, line: SharedLine, percent: number): Shares {
  const next = { ...shares, [line]: percent };
  const others = SHARED_LINES.filter((other) => other !== line);
  let sum = others.reduce((all, other) => all + shares[other], 0);
  let left = SHARES_LIMIT - percent;
  if (sum <= left) return next;
  for (const other of others) {
    // Out of what is left for the lines still to come, so that the rounding never adds up.
    const share = sum > 0 ? Math.round((shares[other] * left) / sum) : 0;
    next[other] = share;
    left -= share;
    sum -= shares[other];
  }
  return next;
}

/**
 * Sets what the player spends of their budget each turn; `endTurn` lowers what the treasury cannot
 * pay for by then. Throws `RangeError` for shares that `areShares` refuses.
 */
export function setShares(state: GameState, shares: Shares): GameState {
  if (!areShares(shares)) {
    throw new RangeError(`${JSON.stringify(shares)} are no shares of a budget`);
  }
  const own = state.countries[state.country];
  if (!own || SHARED_LINES.every((line) => own.shares[line] === shares[line])) return state;
  return {
    ...state,
    countries: { ...state.countries, [state.country]: { ...own, shares } },
  };
}
