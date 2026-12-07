import { countryTotals, freeTreasury } from './game.ts';
import type { GameState } from './game.ts';
import type { CountryId } from './model.ts';

/** What the countries are ranked by. */
export const RANKED_STATS = ['treasury', 'population', 'army'] as const;

export type RankedStat = (typeof RANKED_STATS)[number];

/** A country's line in a ranking, with its value where the ranking gives values. */
export interface RankingEntry {
  readonly country: CountryId;
  readonly value?: number;
}

/**
 * The countries that hold a region, from the most of `stat`, equal values in the order of the ids.
 * The player's treasury is what is left once the recruitment ordered is paid. Only the population
 * comes with its values: an army gives away the garrison of a country of one region, and a treasury
 * gives away the army, which its income and the recruits it pays for follow. Those two rankings
 * give the order alone.
 */
export function ranking(
  state: Pick<
    GameState,
    'country' | 'countries' | 'ownership' | 'population' | 'army' | 'recruits'
  >,
  stat: RankedStat,
): RankingEntry[] {
  const value = (country: CountryId): number =>
    stat === 'treasury'
      ? country === state.country
        ? freeTreasury(state)
        : (state.countries[country]?.treasury ?? 0)
      : countryTotals(state, country)[stat];
  return [...new Set(Object.values(state.ownership))]
    .map((country) => ({ country, value: value(country) }))
    .sort((a, b) => b.value - a.value || (a.country < b.country ? -1 : 1))
    .map((entry) => (stat === 'population' ? entry : { country: entry.country }));
}
