import { armyUpkeep } from './army.ts';
import { countryTotals, isContested, REPUTATION_LIMIT } from './game.ts';
import type { GameState, Shares } from './game.ts';
import type { CountryId, World } from './model.ts';
import { NO_SHARES, SHARES_LIMIT, unshared } from './shares.ts';
import type { SharedLine } from './shares.ts';
import { tradePartners } from './trade.ts';
import type { TradeState } from './trade.ts';
import { taxPerPerson, welfareOf } from './welfare.ts';

/** What the budget of a country follows. */
export type BudgetState = TradeState & Pick<GameState, 'army' | 'abroad' | 'missions'>;

/** What a mission costs in a turn, as a part of the taxes and the trade a country collects. */
export const MISSION_COST = 0.02;

/** What a country earns in a turn, and where it goes. */
export interface Budget {
  /** What its people pay, by its welfare. */
  readonly taxes: number;
  /** What its trade with the other countries brings. */
  readonly trade: number;
  /**
   * What its reputation withholds: the share of the taxes and the trade the reputation is of the
   * worst.
   */
  readonly sanctions: number;
  /** The taxes and the trade less the sanctions. */
  readonly collected: number;
  /** What its mission costs, 0 without one. */
  readonly mission: number;
  readonly upkeep: number;
  /**
   * What the mission and the upkeep leave of the collected, which its `Shares` split; below 0 when
   * the army costs more than is left.
   */
  readonly disposable: number;
  /** What it spends on each of its `Shares`: nothing of a disposable budget of 0 or below. */
  readonly welfare: number;
  readonly espionage: number;
  readonly culture: number;
  readonly training: number;
  /**
   * What the shares leave of the disposable budget for the treasury, or below 0 what they and the
   * army take from it.
   */
  readonly income: number;
}

/** What a mission costs a country of this budget, in whole coins, whether it keeps one or not. */
export function missionCost({ collected }: Pick<Budget, 'collected'>): number {
  return Math.round(MISSION_COST * collected);
}

/** The percent of all it collects a country of this budget spends on welfare. */
export function welfarePart({ welfare, collected }: Pick<Budget, 'welfare' | 'collected'>): number {
  return collected > 0 ? (100 * welfare) / collected : 0;
}

/**
 * The percent of its disposable budget that comes to `part` percent of all a country of this budget
 * collects, 100 at most; `part` itself where the army leaves nothing to share out.
 */
export function shareFor(
  { collected, disposable }: Pick<Budget, 'collected' | 'disposable'>,
  part: number,
): number {
  return disposable > 0 ? Math.min(100, (part * collected) / disposable) : part;
}

/** The `income` of a budget. */
function incomeOf(disposable: number, shares: Shares): number {
  // A share too, not what is over: shares of 100 would leave a rounding error, at times below 0.
  return disposable > 0 ? (disposable * unshared(shares)) / SHARES_LIMIT : disposable;
}

/**
 * The most percent `line` of `shares` may be raised to: a whole budget, or as far as the `savings`
 * of the treasury pay for the turn; what it has already where they pay for no more.
 */
export function mostShare(
  shares: Shares,
  line: SharedLine,
  disposable: number,
  savings: number,
): number {
  let most = shares[line];
  while (
    most < SHARES_LIMIT &&
    savings + incomeOf(disposable, { ...shares, [line]: most + 1 }) >= 0
  ) {
    most++;
  }
  return most;
}

/** The people of `country` in its regions that are fought for, who pay it no taxes. */
function unquiet(state: BudgetState, country: CountryId): number {
  return Object.keys(state.abroad)
    .filter((region) => state.ownership[region] === country && isContested(state, region))
    .reduce((sum, region) => sum + (state.population[region] ?? 0), 0);
}

/**
 * The budget of `country` over the regions it holds, by its relations with the others, its
 * reputation, its welfare and its shares as `state` has them; a country `state` does not have is
 * taken for one of a clean reputation and the average welfare that spends no share.
 */
export function budget(state: BudgetState, world: World, country: CountryId): Budget {
  const { population, army } = countryTotals(state, country);
  const taxes = (population - unquiet(state, country)) * taxPerPerson(welfareOf(state, country));
  const trade = tradePartners(state, world, country).reduce((sum, { coins }) => sum + coins, 0);
  const earned = taxes + trade;
  // The share first, so that the worst reputation's share of 1 withholds all of it exactly.
  const sanctions =
    earned * (Math.abs(state.countries[country]?.reputation ?? 0) / REPUTATION_LIMIT);
  const collected = earned - sanctions;
  const mission = state.missions[country] === undefined ? 0 : missionCost({ collected });
  const upkeep = armyUpkeep(army, population);
  const disposable = collected - mission - upkeep;
  const shares = state.countries[country]?.shares ?? NO_SHARES;
  const spent = (percent: number) => (Math.max(0, disposable) * percent) / SHARES_LIMIT;
  const welfare = spent(shares.welfare);
  const espionage = spent(shares.espionage);
  const culture = spent(shares.culture);
  const training = spent(shares.training);
  const income = incomeOf(disposable, shares);
  return {
    taxes,
    trade,
    sanctions,
    collected,
    mission,
    upkeep,
    disposable,
    welfare,
    espionage,
    culture,
    training,
    income,
  };
}

/** The part of the taxes and the trade of `country` that its trade with each other one brings. */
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
