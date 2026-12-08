import { borderRegions } from './espionage.ts';
import { countryTotals } from './game.ts';
import type { GameState } from './game.ts';
import type { CountryId, World } from './model.ts';

/** What the countries are ranked by. */
export const RANKED_STATS = ['treasury', 'population', 'army', 'espionage', 'reputation'] as const;

export type RankedStat = (typeof RANKED_STATS)[number];

/** A country's line in a ranking, with its value where the ranking gives values. */
export interface RankingEntry {
  readonly country: CountryId;
  readonly value?: number;
}

/**
 * The countries that hold a region, from the most of `stat`, equal values in the order of the ids.
 * The population and the reputation, which is for everyone to see, come with their values. An army
 * gives away the garrison of a country of one region, a treasury gives away the army, which its
 * income and the recruits it pays for follow, and so does the espionage of a country that spends a
 * set share of its income: those three rankings give the order alone. A treasury is the one the
 * turn began with, the player's too: placed by what the recruitment ordered leaves, the player
 * would move their own place with every order and read a neighbour's coins from the order of the
 * countries. The espionage is what all of a country's borders were paid as the last turn ended, for
 * the same reason.
 */
export function ranking(
  state: Pick<GameState, 'countries' | 'ownership' | 'population' | 'army'>,
  world: World,
  stat: RankedStat,
): RankingEntry[] {
  const value = (country: CountryId): number => {
    const values = state.countries[country];
    if (stat === 'treasury') return values?.treasury ?? 0;
    if (stat === 'reputation') return values?.reputation ?? 0;
    if (stat === 'espionage') {
      // No region changes hands during a turn, so the borders are those the spies were paid for.
      return (values?.espionagePaid ?? 0) * borderRegions(state, world, country).length;
    }
    return countryTotals(state, country)[stat];
  };
  return [...new Set(Object.values(state.ownership))]
    .map((country) => ({ country, value: value(country) }))
    .sort((a, b) => b.value - a.value || (a.country < b.country ? -1 : 1))
    .map((entry) =>
      stat === 'population' || stat === 'reputation' ? entry : { country: entry.country },
    );
}
