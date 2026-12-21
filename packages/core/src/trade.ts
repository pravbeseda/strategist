import type { GameState } from './game.ts';
import type { CountryId, World } from './model.ts';
import { peaceTurns, relationsLevel } from './relations.ts';
import type { RelationsLevel } from './relations.ts';
import { taxPerPerson, welfareOf } from './welfare.ts';

/**
 * What each of two neutral neighbours earns in a turn as their peace begins, as a part of the
 * square root of the product of the taxes their peoples pay.
 */
export const TRADE_RATE = 0.015;

/** What each turn of peace adds to the trade of two countries, as a part of what it began with. */
export const TRADE_PEACE_GROWTH = 0.01;

/** The most their peace adds, as a part of the same. */
export const TRADE_PEACE_LIMIT = 1;

/** The trade of two countries by the grade of their relations, in times that of neutral ones. */
export const TRADE_BY_LEVEL: Readonly<Record<RelationsLevel, number>> = {
  hostile: 0,
  neutral: 1,
  friendly: 2,
};

/** What the trade of a country follows. */
export type TradeState = Pick<
  GameState,
  'turn' | 'wars' | 'relations' | 'countries' | 'ownership' | 'population'
>;

/** The countries that share a border with `country`, over land or a sea crossing. */
export function neighbourCountries(
  state: Pick<GameState, 'ownership'>,
  world: World,
  country: CountryId,
): ReadonlySet<CountryId> {
  const neighbours = new Set<CountryId>();
  for (const [region, owner] of Object.entries(state.ownership)) {
    if (owner !== country) continue;
    for (const neighbour of world.neighbours.get(region) ?? []) {
      const holder = state.ownership[neighbour];
      if (holder !== undefined && holder !== country) neighbours.add(holder);
    }
  }
  return neighbours;
}

/** The taxes the people of every country that holds a region pay it. */
function taxesOfAll(state: TradeState): ReadonlyMap<CountryId, number> {
  const people = new Map<CountryId, number>();
  for (const [region, owner] of Object.entries(state.ownership)) {
    people.set(owner, (people.get(owner) ?? 0) + (state.population[region] ?? 0));
  }
  return new Map(
    [...people].map(([country, count]) => [
      country,
      count * taxPerPerson(welfareOf(state, country)),
    ]),
  );
}

/**
 * The whole coins each of two neighbours earns in a turn by trading with the other, by the `taxes`
 * of every country.
 */
export function tradeBetween(
  state: TradeState,
  one: CountryId,
  other: CountryId,
  taxes = taxesOfAll(state),
): number {
  const product = (taxes.get(one) ?? 0) * (taxes.get(other) ?? 0);
  const peace = Math.min(TRADE_PEACE_LIMIT, TRADE_PEACE_GROWTH * peaceTurns(state, one, other));
  const times = TRADE_BY_LEVEL[relationsLevel(state, one, other)];
  return Math.round(TRADE_RATE * Math.sqrt(product) * (1 + peace) * times);
}

/** A neighbour of a country and the coins their trade brings it in a turn. */
export interface TradePartner {
  readonly country: CountryId;
  readonly coins: number;
}

/**
 * The `neighbourCountries` of `country` with the coins each brings, from the one whose trade brings
 * the most, equals in the order of their ids; a hostile one brings nothing.
 */
export function tradePartners(state: TradeState, world: World, country: CountryId): TradePartner[] {
  const taxes = taxesOfAll(state);
  return [...neighbourCountries(state, world, country)]
    .map((other) => ({ country: other, coins: tradeBetween(state, country, other, taxes) }))
    .sort((a, b) => b.coins - a.coins || (a.country < b.country ? -1 : 1));
}
