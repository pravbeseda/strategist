import type { CountryState, GameState } from './game.ts';
import type { CountryId, RegionId, World } from './model.ts';
import { warsStarted } from './relations.ts';
import type { TurnEvents } from './relations.ts';

/** The worst reputation a country can have, below 0; the best is 0. */
export const REPUTATION_LIMIT = 100;

/** What a war a country starts takes from its reputation. */
export const REPUTATION_WAR_COST = 10;

/** What a region a country conquers takes from its reputation. */
export const REPUTATION_CONQUEST_COST = 2;

/** What a turn in which a country started no war and took no region gives its reputation back. */
export const REPUTATION_HEALING = 1;

/** What a turn did, as far as reputations follow it: its battles with their regions. */
interface Conquests extends TurnEvents {
  readonly battles: readonly (TurnEvents['battles'][number] & { readonly region: RegionId })[];
}

/**
 * `countries` with the reputation a turn leaves each. `before` holds the wars the turn began with
 * and `turn` what it did. A war a country started takes `REPUTATION_WAR_COST` from it, and each
 * region it took `REPUTATION_CONQUEST_COST`, unless it held that region as the game began: taking
 * back its own costs nothing. A country that started no war and took no region, its own included,
 * moves `REPUTATION_HEALING` towards 0. A reputation stays between the worst `REPUTATION_LIMIT`
 * allows and 0.
 */
export function withReputations(
  countries: Readonly<Record<CountryId, CountryState>>,
  before: Pick<GameState, 'wars'>,
  turn: Conquests,
  world: World,
): Record<CountryId, CountryState> {
  // What the turn cost each country that started a war or took a region in it; a region of its
  // own taken back costs 0, and still keeps the turn from mending.
  const costs = new Map<CountryId, number>();
  const charge = (country: CountryId, cost: number) => {
    costs.set(country, (costs.get(country) ?? 0) + cost);
  };
  for (const { aggressor } of warsStarted(before, turn)) charge(aggressor, REPUTATION_WAR_COST);
  for (const { region, attacker, captured } of turn.battles) {
    if (!captured) continue;
    charge(attacker, world.ownership.get(region) === attacker ? 0 : REPUTATION_CONQUEST_COST);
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
