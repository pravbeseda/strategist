import { isOwnLand } from './culture.ts';
import { REPUTATION_LIMIT } from './game.ts';
import type { CountryState, GameState } from './game.ts';
import type { CountryId, RegionId, World } from './model.ts';
import { warsStarted } from './relations.ts';
import type { TurnEvents } from './relations.ts';
import { isBetrayal } from './treaties.ts';

/** What a war a country starts takes from its reputation. */
export const REPUTATION_WAR_COST = 10;

/** What it takes instead where the war betrays a treaty of open borders, as `isBetrayal` tells. */
export const REPUTATION_BETRAYAL_COST = 30;

/** What a region a country conquers takes from its reputation, its own aside. */
export const REPUTATION_CONQUEST_COST = 2;

/** What a turn in which a country started no war and took no region gives its reputation back. */
export const REPUTATION_HEALING = 1;

/**
 * What taking `region` costs the reputation of `country`: nothing on its own land, nor where it was
 * its first owner.
 */
export function conquestCost(
  state: Pick<GameState, 'attitudes'>,
  world: World,
  region: RegionId,
  country: CountryId,
): number {
  return isOwnLand(state, region, country) || world.ownership.get(region) === country
    ? 0
    : REPUTATION_CONQUEST_COST;
}

/** What a war `country` starts on `enemy` this turn costs its reputation. */
export function warCost(
  state: Pick<GameState, 'turn' | 'relations'>,
  country: CountryId,
  enemy: CountryId,
): number {
  return isBetrayal(state, country, enemy) ? REPUTATION_BETRAYAL_COST : REPUTATION_WAR_COST;
}

/** What a turn did, as far as reputations follow it: its battles with their regions. */
interface Conquests extends TurnEvents {
  readonly battles: readonly (TurnEvents['battles'][number] & { readonly region: RegionId })[];
}

/**
 * `countries` with the reputation a turn leaves each. `before` is what the turn began with and
 * `turn` what it did. A war a country started takes from it what `warCost` gives, and each region
 * it took what `conquestCost` gives. A country that started no war and took no region, its own land
 * included, moves `REPUTATION_HEALING` towards 0. A reputation stays between the worst
 * `REPUTATION_LIMIT` allows and 0.
 */
export function withReputations(
  countries: Readonly<Record<CountryId, CountryState>>,
  before: Pick<GameState, 'turn' | 'wars' | 'relations' | 'attitudes'>,
  turn: Conquests,
  world: World,
): Record<CountryId, CountryState> {
  // What the turn cost each country that started a war or took a region in it; its own land costs
  // 0, and still keeps the turn from mending.
  const costs = new Map<CountryId, number>();
  const charge = (country: CountryId, cost: number) => {
    costs.set(country, (costs.get(country) ?? 0) + cost);
  };
  for (const { aggressor, target } of warsStarted(before, turn)) {
    charge(aggressor, warCost(before, aggressor, target));
  }
  for (const { region, attacker, captured } of turn.battles) {
    if (!captured) continue;
    charge(attacker, conquestCost(before, world, region, attacker));
  }
  return Object.fromEntries(
    Object.entries(countries).map(([country, state]) => {
      const cost = costs.get(country);
      const reputation =
        cost === undefined
          ? Math.min(0, state.reputation + REPUTATION_HEALING)
          : Math.max(-REPUTATION_LIMIT, state.reputation - cost);
      return [country, { ...state, reputation }];
    }),
  );
}
