import type { Attitudes, CountryState, GameState } from './game.ts';
import { mixed } from './mixing.ts';
import type { CountryId, RegionId, World } from './model.ts';
import { welfareOf, WELFARE_LIMIT } from './welfare.ts';

/** The most a region's people can like a country; at the least, 0, they hold no attitude to it. */
export const ATTITUDE_LIMIT = 100;

/** The part of the way from its culture to the one its spending holds a country goes in a turn. */
export const CULTURE_PACE = 0.05;

/**
 * What a culture of 100 adds in a turn to an attitude of 0 at full reach, in a country's own
 * regions.
 */
export const CULTURE_GAIN = 6.25;

/** The part of that gain a country has abroad where it lives no better than a region's holder. */
export const CULTURE_ABROAD = 0.5;

/** What living 100 points of welfare better than the holder adds to that part. */
export const BETTER_LIFE_GAIN = 3;

/** What a turn wears off every attitude. */
export const ATTITUDE_WEAR = 0.25;

/** The part of the reach of a country in a foreign region that every neighbour of it has at least. */
export const INFLUENCE_FADE = 0.7;

/** The rings of regions around its own a country's influence reaches. */
export const INFLUENCE_RINGS = 4;

/** A region whose favourite changed as a turn ended. */
export interface FavouriteShift {
  readonly region: RegionId;
  readonly country: CountryId;
  readonly previous: CountryId;
}

/** The attitude of the people of `region` towards `country`, 0 where they hold none. */
export function attitudeOf(
  state: Pick<GameState, 'attitudes'>,
  region: RegionId,
  country: CountryId,
): number {
  return state.attitudes[region]?.[country] ?? 0;
}

/** Each country the people of `region` hold an attitude to, best liked first, by id among equals. */
export function attitudesIn(
  state: Pick<GameState, 'attitudes'>,
  region: RegionId,
): { readonly country: CountryId; readonly attitude: number }[] {
  return Object.entries(state.attitudes[region] ?? {})
    .sort(([one, a], [other, b]) => b - a || (one < other ? -1 : 1))
    .map(([country, attitude]) => ({ country, attitude }));
}

/** The share of `country` in all the attitudes of the people of `region`, 0 where they hold none. */
export function attitudeShare(
  state: Pick<GameState, 'attitudes'>,
  region: RegionId,
  country: CountryId,
): number {
  const total = Object.values(state.attitudes[region] ?? {}).reduce((sum, value) => sum + value, 0);
  return total > 0 ? attitudeOf(state, region, country) / total : 0;
}

/** The country the people of `region` like best, the first by id among equals. */
export function favourite(
  state: Pick<GameState, 'attitudes'>,
  region: RegionId,
): CountryId | undefined {
  return attitudesIn(state, region)[0]?.country;
}

/** Whether `region` is the own land of `country`, held by it or not: its people like it best. */
export function isOwnLand(
  state: Pick<GameState, 'attitudes'>,
  region: RegionId,
  country: CountryId,
): boolean {
  return favourite(state, region) === country;
}

/** `attitudes` with that of the people of `region` towards `country` halved, for giving it back. */
export function coolTowards(
  attitudes: GameState['attitudes'],
  region: RegionId,
  country: CountryId,
): Record<RegionId, Attitudes> {
  const { [country]: attitude, ...others } = attitudes[region] ?? {};
  return {
    ...attitudes,
    [region]: attitude === undefined ? others : { ...others, [country]: attitude / 2 },
  };
}

/**
 * The culture that `coins` a turn hold in the end in a country of `people`: 100 for a coin a
 * person.
 */
export function heldCulture(coins: number, people: number): number {
  return people > 0 ? (100 * coins) / people : 0;
}

/** The culture a turn of `coins` leaves of `culture` in a country of `people`. */
export function cultureAfter(culture: number, coins: number, people: number): number {
  return culture + CULTURE_PACE * (heldCulture(coins, people) - culture);
}

/** The culture of `country`, none for one `state` does not have. */
export function cultureOf(state: Pick<GameState, 'countries'>, country: CountryId): number {
  return state.countries[country]?.culture ?? 0;
}

/** What taking `region` would do to the culture of `country`; 0 for a region it holds. */
export function captureCulture(
  state: Pick<GameState, 'countries' | 'ownership' | 'population'>,
  region: RegionId,
  country: CountryId,
): number {
  const ownership = { ...state.ownership, [region]: country };
  return mixed(state, { ...state, ownership }, (id) => cultureOf(state, id)).get(country) ?? 0;
}

/**
 * `countries` with the culture a turn leaves each: the mean of the regions `after` gives it, by
 * their people, each at the culture of the country that held it in `before`, then `cultureAfter` a
 * turn of the coins it `spent`. A country without a region keeps its own.
 */
export function withCulture(
  countries: Readonly<Record<CountryId, CountryState>>,
  before: Pick<GameState, 'countries' | 'ownership'>,
  after: Pick<GameState, 'ownership' | 'population'>,
  spent: ReadonlyMap<CountryId, number>,
): Record<CountryId, CountryState> {
  const moved = mixed(before, after, (country) => cultureOf(before, country));
  const people = new Map<CountryId, number>();
  for (const [region, holder] of Object.entries(after.ownership)) {
    people.set(holder, (people.get(holder) ?? 0) + (after.population[region] ?? 0));
  }
  return Object.fromEntries(
    Object.entries(countries).map(([country, state]) => {
      const taken = moved.get(country);
      if (taken === undefined) return [country, state];
      const coins = spent.get(country) ?? 0;
      const culture = cultureAfter(state.culture + taken, coins, people.get(country) ?? 0);
      return [country, { ...state, culture }];
    }),
  );
}

/**
 * The attitudes of `state` after a turn. Each country raises the attitude towards it within its
 * reach, as `reachOf` gives it, by its culture over 100 times `CULTURE_GAIN`. Abroad only a part of
 * that counts, `CULTURE_ABROAD` and `BETTER_LIFE_GAIN` times what it lives better than the region's
 * holder, over `WELFARE_LIMIT`: culture carries the word, and the better life convinces. The gain
 * is times the reach and the part of `ATTITUDE_LIMIT` the attitude still lacks, and stops at it.
 * Then every attitude wears `ATTITUDE_WEAR`, and one this leaves at 0 or below is dropped.
 */
export function spreadCulture(
  state: Pick<GameState, 'ownership' | 'attitudes' | 'countries'>,
  world: World,
): Record<RegionId, Attitudes> {
  const attitudes: Record<RegionId, Record<CountryId, number>> = Object.fromEntries(
    Object.entries(state.attitudes).map(([region, values]) => [region, { ...values }]),
  );
  for (const country of new Set(Object.values(state.ownership))) {
    const gain = (CULTURE_GAIN * cultureOf(state, country)) / 100;
    if (gain === 0) continue;
    const welfare = welfareOf(state, country);
    for (const [region, part] of reachOf(state, world, country)) {
      const holder = state.ownership[region] ?? country;
      const lead = Math.max(0, welfare - welfareOf(state, holder)) / WELFARE_LIMIT;
      const heard = holder === country ? 1 : CULTURE_ABROAD + BETTER_LIFE_GAIN * lead;
      const values = (attitudes[region] ??= {});
      const attitude = values[country] ?? 0;
      const lacking = 1 - attitude / ATTITUDE_LIMIT;
      values[country] = Math.min(ATTITUDE_LIMIT, attitude + gain * part * heard * lacking);
    }
  }
  return Object.fromEntries(
    Object.entries(attitudes).map(([region, values]) => [
      region,
      Object.fromEntries(
        Object.entries(values).flatMap(([country, attitude]) =>
          attitude > ATTITUDE_WEAR ? [[country, attitude - ATTITUDE_WEAR]] : [],
        ),
      ),
    ]),
  );
}

/** The part of the border of `region` with other regions that lies with those `country` holds. */
export function borderShare(
  state: Pick<GameState, 'ownership'>,
  world: World,
  region: RegionId,
  country: CountryId,
): number {
  return [...(world.borderShares.get(region) ?? [])].reduce(
    (sum, [neighbour, share]) => (state.ownership[neighbour] === country ? sum + share : sum),
    0,
  );
}

/**
 * The reach of the influence of `country` in each region up to `INFLUENCE_RINGS` away from its own:
 * 1 in its own, and in any other the most of the square root of its `borderShare` there and of
 * `INFLUENCE_FADE` of the reach in each foreign neighbour. So a border too short to tell takes
 * nothing from what comes through the neighbours.
 */
function reachOf(
  state: Pick<GameState, 'ownership'>,
  world: World,
  country: CountryId,
): Map<RegionId, number> {
  const around = (region: RegionId) => [...(world.neighbours.get(region) ?? [])];
  let ring = Object.keys(state.ownership).filter((region) => state.ownership[region] === country);
  const reach = new Map(ring.map((region) => [region, 1]));
  const spreading: RegionId[] = [];
  for (let distance = 1; distance <= INFLUENCE_RINGS; distance++) {
    ring = [...new Set(ring.flatMap(around))].filter((region) => !reach.has(region));
    for (const region of ring) {
      reach.set(region, Math.sqrt(borderShare(state, world, region, country)));
    }
    spreading.push(...ring);
  }
  // Grows as it is walked: a region whose reach has risen passes it on again.
  for (const nearer of spreading) {
    const faded = INFLUENCE_FADE * (reach.get(nearer) ?? 0);
    for (const region of around(nearer)) {
      if (faded > (reach.get(region) ?? Infinity)) {
        reach.set(region, faded);
        spreading.push(region);
      }
    }
  }
  return reach;
}

/**
 * The regions of `world` that move from one favourite to another from `before` to `after`; one that
 * loses its favourite, or gains one from none, is left out.
 */
export function favouriteShifts(
  before: Pick<GameState, 'attitudes'>,
  after: Pick<GameState, 'attitudes'>,
  world: World,
): FavouriteShift[] {
  return [...world.regions.keys()].flatMap((region) => {
    const previous = favourite(before, region);
    const country = favourite(after, region);
    return previous !== undefined && country !== undefined && country !== previous
      ? [{ region, country, previous }]
      : [];
  });
}
