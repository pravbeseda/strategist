import { countryTotals } from './game.ts';
import type { GameState } from './game.ts';
import type { CountryId } from './model.ts';

// shortcut: one tax and one upkeep for every country; per-country rates and a tax policy replace
// them with the economy.
/** Coins a person pays each turn. */
export const TAX_PER_PERSON = 1;
/** Coins a soldier costs each turn. */
export const SOLDIER_UPKEEP = 10;

/** What a country's people pay and its soldiers cost in a turn. */
export interface Budget {
  readonly taxes: number;
  readonly upkeep: number;
  /** The taxes less the upkeep, below 0 when the army costs more than the people pay. */
  readonly income: number;
}

/** The budget of `country` over the regions it holds. */
export function budget(
  state: Pick<GameState, 'ownership' | 'population' | 'army'>,
  country: CountryId,
): Budget {
  const { population, army } = countryTotals(state, country);
  const taxes = population * TAX_PER_PERSON;
  const upkeep = army * SOLDIER_UPKEEP;
  return { taxes, upkeep, income: taxes - upkeep };
}
