import { borderRegions } from './espionage.ts';
import { countryTotals } from './game.ts';
import type { GameState } from './game.ts';
import type { CountryId, World } from './model.ts';

/** What the countries are ranked by; a history holds them in this order: see `HISTORY_VERSION`. */
export const RANKED_STATS = [
  'treasury',
  'population',
  'army',
  'welfare',
  'culture',
  'espionage',
  'reputation',
] as const;

/** The rankings that come with their values: what is for everyone to see. */
const PUBLIC_STATS: ReadonlySet<RankedStat> = new Set([
  'population',
  'welfare',
  'culture',
  'reputation',
]);

export type RankedStat = (typeof RANKED_STATS)[number];

/** Whether the ranking by `stat` comes with values, and not the places alone. */
export const isPublicStat = (stat: RankedStat): boolean => PUBLIC_STATS.has(stat);

/** A country's line in a ranking, with its value where the ranking gives values. */
export interface RankingEntry {
  readonly country: CountryId;
  /** From 1; equal values share a place. */
  readonly place: number;
  readonly value?: number;
}

/** What a game has to tell for its countries to be ranked. */
type Ranked = Pick<GameState, 'countries' | 'ownership' | 'population' | 'army'>;

/**
 * What `country` is ranked by for `stat`: for the player's own country to be told, and of another
 * only where the ranking gives values.
 */
export function rankedValue(
  state: Ranked,
  world: World,
  country: CountryId,
  stat: RankedStat,
): number {
  const values = state.countries[country];
  switch (stat) {
    case 'population':
    case 'army':
      return countryTotals(state, country)[stat];
    case 'espionage':
      // No region changes hands during a turn, so the borders are those the spies were paid for.
      return (values?.espionagePaid ?? 0) * borderRegions(state, world, country).length;
    default:
      return values?.[stat] ?? 0;
  }
}

/**
 * The countries that hold a region, from the most of `stat`, equal values sharing a place in the
 * order of the ids.
 * The population, the welfare, the culture and the reputation, for everyone to see, come with
 * values. An army gives away the garrison of a country of one region, a treasury gives away the
 * army, which its income and the recruits it pays for follow, and so does the espionage of a
 * country that spends a set share of its budget: those three rankings give the order alone. A
 * treasury is the one the turn began with, the player's too: placed by what the recruitment ordered
 * leaves, the player would move their own place with every order and read a neighbour's coins from
 * the order of the countries. The espionage is what all of a country's borders were paid as the
 * last turn ended, for the same reason.
 */
export function ranking(state: Ranked, world: World, stat: RankedStat): RankingEntry[] {
  const ranked = [...new Set(Object.values(state.ownership))]
    .map((country) => ({ country, value: rankedValue(state, world, country, stat) }))
    .sort((a, b) => b.value - a.value || (a.country < b.country ? -1 : 1));
  return ranked.map(({ country, value }) => {
    const place = 1 + ranked.findIndex((entry) => entry.value === value);
    return isPublicStat(stat) ? { country, place, value } : { country, place };
  });
}
