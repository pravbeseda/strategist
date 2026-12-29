import { budgetIn } from '@strategist/core';
import type { BudgetLine, HistoryFrame } from '@strategist/core';

/** Where the coins of a budget come from, as they are stacked up from the middle of its chart. */
export const SOURCES = ['taxes', 'trade'] as const satisfies readonly BudgetLine[];

/**
 * Where they go, as they are stacked down from it. Neighbours are the colours that stay apart for
 * the colour-blind too: culture beside welfare would not.
 */
export const SPENDING = [
  'training',
  'upkeep',
  'culture',
  'espionage',
  'welfare',
  'mission',
  'income',
] as const satisfies readonly BudgetLine[];

export type Band = (typeof SOURCES)[number] | (typeof SPENDING)[number];

/** The player's budget of a turn, as the statistics tell it. */
export interface BudgetTurn {
  readonly turn: number;
  /**
   * What came from each source once the sanctions took their part of it, and what went on each
   * line; `income` is what was left for the treasury, 0 when the treasury paid instead.
   */
  readonly coins: Readonly<Record<Band, number>>;
  /** What came in all, and what went, the coins left for the treasury too. */
  readonly received: number;
  readonly spent: number;
  /** What the sanctions withheld. */
  readonly withheld: number;
  /** What the treasury paid of the spending. */
  readonly fromTreasury: number;
}

/** The budget `frame` holds, if it does. */
export function budgetTurn(frame: HistoryFrame): BudgetTurn | undefined {
  const lines = budgetIn(frame);
  if (!lines) return undefined;
  const earned = lines.taxes + lines.trade;
  const received = earned - lines.sanctions;
  const part = earned > 0 ? received / earned : 0;
  const coins = {
    ...lines,
    taxes: lines.taxes * part,
    trade: lines.trade * part,
    income: Math.max(0, lines.income),
  };
  return {
    turn: frame.turn,
    coins,
    received,
    spent: SPENDING.reduce((sum, line) => sum + coins[line], 0),
    withheld: lines.sanctions,
    fromTreasury: Math.max(0, -lines.income),
  };
}
