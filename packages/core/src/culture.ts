import type { Attitudes, GameState } from './game.ts';
import type { CountryId, RegionId, World } from './model.ts';
import { welfareOf, WELFARE_LIMIT } from './welfare.ts';

/** The most of its income, in percent, a country may spend on culture. */
export const MAX_CULTURE_SHARE = 100;

/** The most a region's people can like a country; at the least, 0, they hold no attitude to it. */
export const ATTITUDE_LIMIT = 100;

/** What a coin a person spent on culture adds in a turn to an attitude of 0 at full reach. */
export const CULTURE_GAIN = 6.25;

/**
 * What a country that lives 100 points of welfare better than a region's holder adds in a turn to
 * the attitude of its people of 0 at full reach.
 */
export const BETTER_LIFE_GAIN = 3.5;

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

/** The coins spent on culture at `share` percent of `income`: none from an income of 0 or below. */
export function cultureSpending(income: number, share: number): number {
  return (Math.max(0, income) * share) / MAX_CULTURE_SHARE;
}

/**
 * Sets the whole percent of their income the player spends on culture as each turn ends. Throws
 * `RangeError` for a share that is not a whole percent from 0 to `MAX_CULTURE_SHARE`.
 */
export function setCulture(state: GameState, share: number): GameState {
  if (!Number.isSafeInteger(share) || share < 0 || share > MAX_CULTURE_SHARE) {
    throw new RangeError(`${String(share)} % is no share of income for culture`);
  }
  const own = state.countries[state.country];
  if (!own || own.culture === share) return state;
  return {
    ...state,
    countries: { ...state.countries, [state.country]: { ...own, culture: share } },
  };
}

/**
 * The attitudes of `state` after a turn. Each country raises the attitude towards it within its
 * reach, as `reachOf` gives it: by the coins it spent on culture over its people, times
 * `CULTURE_GAIN`, and then, in a region whose holder lives worse, by the gap in welfare as the turn
 * began over `WELFARE_LIMIT`, times `BETTER_LIFE_GAIN`. Each gain is times the reach and the part of
 * `ATTITUDE_LIMIT` the attitude still lacks, and stops at it. Then every attitude wears
 * `ATTITUDE_WEAR`, and one this leaves at 0 or below is dropped.
 */
export function spreadCulture(
  state: Pick<GameState, 'ownership' | 'population' | 'attitudes' | 'countries'>,
  world: World,
  spent: ReadonlyMap<CountryId, number>,
): Record<RegionId, Attitudes> {
  const people = new Map<CountryId, number>();
  for (const [region, holder] of Object.entries(state.ownership)) {
    people.set(holder, (people.get(holder) ?? 0) + (state.population[region] ?? 0));
  }
  const attitudes: Record<RegionId, Record<CountryId, number>> = Object.fromEntries(
    Object.entries(state.attitudes).map(([region, values]) => [region, { ...values }]),
  );
  const raise = (region: RegionId, country: CountryId, gain: number) => {
    const values = (attitudes[region] ??= {});
    const attitude = values[country] ?? 0;
    values[country] = Math.min(ATTITUDE_LIMIT, attitude + gain * (1 - attitude / ATTITUDE_LIMIT));
  };
  for (const [country, population] of people) {
    const reach = reachOf(state, world, country);
    const coins = spent.get(country) ?? 0;
    if (coins > 0 && population > 0) {
      for (const [region, part] of reach) {
        raise(region, country, (CULTURE_GAIN * part * coins) / population);
      }
    }
    const welfare = welfareOf(state, country);
    for (const [region, part] of reach) {
      const holder = state.ownership[region];
      const gap = holder === undefined ? 0 : welfare - welfareOf(state, holder);
      if (gap > 0) raise(region, country, (BETTER_LIFE_GAIN * part * gap) / WELFARE_LIMIT);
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
