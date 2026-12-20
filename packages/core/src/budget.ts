import { countryTotals, REPUTATION_LIMIT } from './game.ts';
import type { GameState } from './game.ts';
import type { CountryId, World } from './model.ts';
import { tradePartners } from './trade.ts';
import type { TradeState } from './trade.ts';

// shortcut: one tax and one upkeep for every country; per-country rates and a tax policy replace
// them with the economy.
/** Coins a person pays each turn. */
export const TAX_PER_PERSON = 1;
/** Coins a soldier costs each turn. */
export const SOLDIER_UPKEEP = 10;

/** What the budget of a country follows. */
export type BudgetState = TradeState & Pick<GameState, 'countries' | 'army' | 'missions'>;

/** What a mission costs in a turn, as a part of the taxes and the trade a country collects. */
export const MISSION_COST = 0.02;

/**
 * What a country earns, its reputation loses it, and its mission and its soldiers cost in a turn.
 */
export interface Budget {
  /** What its people pay. */
  readonly taxes: number;
  /** What its trade with its neighbours brings. */
  readonly trade: number;
  /**
   * What its reputation withholds: the share of the taxes and the trade the reputation is of the
   * worst.
   */
  readonly sanctions: number;
  /** What its mission costs, 0 without one. */
  readonly mission: number;
  readonly upkeep: number;
  /**
   * The taxes and the trade less the sanctions, the mission and the upkeep, below 0 when the army
   * costs more than is left.
   */
  readonly income: number;
}

/** What a mission costs a country of this budget, in whole coins, whether it keeps one or not. */
export function missionCost({
  taxes,
  trade,
  sanctions,
}: Pick<Budget, 'taxes' | 'trade' | 'sanctions'>): number {
  return Math.round(MISSION_COST * (taxes + trade - sanctions));
}

/**
 * The budget of `country` over the regions it holds, by its relations with its neighbours and its
 * reputation as `state` has them; a country `state` has no reputation for is taken for clean.
 */
export function budget(state: BudgetState, world: World, country: CountryId): Budget {
  const { population, army } = countryTotals(state, country);
  const taxes = population * TAX_PER_PERSON;
  const trade = tradePartners(state, world, country).reduce((sum, { coins }) => sum + coins, 0);
  const earned = taxes + trade;
  // The share first, so that the worst reputation's share of 1 withholds all of it exactly.
  const sanctions =
    earned * (Math.abs(state.countries[country]?.reputation ?? 0) / REPUTATION_LIMIT);
  const mission =
    state.missions[country] === undefined ? 0 : missionCost({ taxes, trade, sanctions });
  const upkeep = army * SOLDIER_UPKEEP;
  const income = earned - sanctions - mission - upkeep;
  return { taxes, trade, sanctions, mission, upkeep, income };
}

/** The part of the taxes and the trade of `country` that its trade with each neighbour brings. */
export function tradeShares(
  state: BudgetState,
  world: World,
  country: CountryId,
): ReadonlyMap<CountryId, number> {
  const { taxes, trade } = budget(state, world, country);
  return new Map(
    tradePartners(state, world, country).map((partner) => [
      partner.country,
      partner.coins > 0 ? partner.coins / (taxes + trade) : 0,
    ]),
  );
}
