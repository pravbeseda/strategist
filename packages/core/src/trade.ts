import type { GameState } from './game.ts';
import type { CountryId, World } from './model.ts';
import { hasOpenBorders, peaceTurns, relationsLevel } from './relations.ts';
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

/** The trade of two countries whose borders are open, in times what it would be with them closed. */
export const TRADE_OPEN_BORDERS = 1.5;

/** What each border on the way between two countries, beyond the first, leaves of their trade. */
export const TRADE_BORDER_SHARE = 0.5;

/** What the trade of a country follows beside the ownership. */
const FOLLOWED = ['turn', 'wars', 'relations', 'countries', 'population'] as const;

export type TradeState = Pick<GameState, 'ownership' | (typeof FOLLOWED)[number]>;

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

/** The trade of a world as it stands: what every country pays its own, and the partners found so far. */
interface Market {
  readonly state: TradeState;
  readonly world: World;
  /** The taxes the people of every country that holds a region pay it. */
  readonly taxes: ReadonlyMap<CountryId, number>;
  /** The `neighbourCountries` of each of them. */
  readonly neighbours: ReadonlyMap<CountryId, ReadonlySet<CountryId>>;
  readonly partners: Map<CountryId, readonly TradePartner[]>;
}

/**
 * The last market of each ownership, since the budget is asked for hundreds of times a turn. A
 * market stands for as long as all it follows is the same object: `endTurn` changes some of them
 * in place, and asks for no trade by them after that.
 */
const markets = new WeakMap<GameState['ownership'], Market>();

function marketOf(state: TradeState, world: World): Market {
  const last = markets.get(state.ownership);
  if (last?.world === world && FOLLOWED.every((part) => last.state[part] === state[part])) {
    return last;
  }
  const people = new Map<CountryId, number>();
  for (const [region, owner] of Object.entries(state.ownership)) {
    people.set(owner, (people.get(owner) ?? 0) + (state.population[region] ?? 0));
  }
  const taxes = new Map<CountryId, number>();
  const neighbours = new Map<CountryId, ReadonlySet<CountryId>>();
  for (const [country, count] of people) {
    taxes.set(country, count * taxPerPerson(welfareOf(state, country)));
    neighbours.set(country, neighbourCountries(state, world, country));
  }
  const market = { state, world, taxes, neighbours, partners: new Map() };
  markets.set(state.ownership, market);
  return market;
}

/**
 * How many borders of countries, over land or sea crossings, the shortest way from `country` to
 * each other one crosses; none to a country no way leads to.
 */
function bordersFrom({ neighbours }: Market, country: CountryId): Map<CountryId, number> {
  const borders = new Map([[country, 0]]);
  // A map hands out the countries added while it is walked, so the nearest come first.
  for (const [reached, crossed] of borders) {
    for (const next of neighbours.get(reached) ?? []) {
      if (!borders.has(next)) borders.set(next, crossed + 1);
    }
  }
  borders.delete(country);
  return borders;
}

/**
 * What the peace, the relations and the borders of `one` and `other` make of their trade, in times
 * its start.
 */
function terms(state: TradeState, one: CountryId, other: CountryId): number {
  const peace = Math.min(TRADE_PEACE_LIMIT, TRADE_PEACE_GROWTH * peaceTurns(state, one, other));
  const open = hasOpenBorders(state, one, other) ? TRADE_OPEN_BORDERS : 1;
  return (1 + peace) * TRADE_BY_LEVEL[relationsLevel(state, one, other)] * open;
}

/** A country another trades with and the coins their trade brings it in a turn. */
export interface TradePartner {
  readonly country: CountryId;
  /**
   * Whole coins, the same for both: `TRADE_RATE` of the root of the product of their taxes, on
   * their `terms`, times `TRADE_BORDER_SHARE` for each border on the way beyond the first.
   */
  readonly coins: number;
}

/**
 * Every country a way leads to from `country` with the coins it brings, from the one whose trade
 * brings the most, equals in the order of their ids; a hostile one brings nothing.
 */
export function tradePartners(
  state: TradeState,
  world: World,
  country: CountryId,
): readonly TradePartner[] {
  const market = marketOf(state, world);
  const known = market.partners.get(country);
  if (known) return known;

  const taxesOf = (one: CountryId) => market.taxes.get(one) ?? 0;
  const partners = [...bordersFrom(market, country)]
    .map(([other, borders]) => {
      const start = TRADE_RATE * Math.sqrt(taxesOf(country) * taxesOf(other));
      const near = TRADE_BORDER_SHARE ** (borders - 1);
      return { country: other, coins: Math.round(start * terms(state, country, other) * near) };
    })
    .sort((a, b) => b.coins - a.coins || (a.country < b.country ? -1 : 1));
  market.partners.set(country, partners);
  return partners;
}
