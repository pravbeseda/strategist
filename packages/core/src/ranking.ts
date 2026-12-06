import { countryTotals, freeTreasury } from './game.ts';
import type { GameState } from './game.ts';
import type { CountryId } from './model.ts';

/** What the countries are ranked by. */
export const RANKED_STATS = ['treasury', 'population', 'army'] as const;

export type RankedStat = (typeof RANKED_STATS)[number];

/** A country's line in a ranking: its value, unless the fog of war hides it from the player. */
export interface RankingEntry {
  readonly country: CountryId;
  readonly value?: number;
}

/**
 * The countries that hold a region, from the most of `stat`, equal values in the order of the ids.
 * The player's treasury is what is left once the recruitment ordered is paid. Another country's
 * army keeps its place but not its value: a country of one region would give its garrison away.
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
    .map((entry) =>
      stat === 'army' && entry.country !== state.country ? { country: entry.country } : entry,
    );
}
