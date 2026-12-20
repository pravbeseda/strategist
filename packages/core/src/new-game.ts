import { budget } from './budget.ts';
import { NATION_START_POINTS } from './game.ts';
import type { GameState } from './game.ts';
import type { CountryId, World } from './model.ts';
import type { Seed } from './random.ts';

/**
 * A game at its first turn, every treasury already holding that turn's income, if any, no spy paid
 * yet, no mission sent, every reputation clean, nothing spent on culture, and each region of its
 * first owner's nation alone.
 */
export function newGame(world: World, country: CountryId, seed: Seed): GameState {
  const regions = {
    ownership: Object.fromEntries(world.ownership),
    population: Object.fromEntries(world.population),
    army: Object.fromEntries(world.army),
  };
  const peace = { turn: 1, wars: [], relations: [], missions: {} };
  return {
    ...peace,
    country,
    seed,
    countries: Object.fromEntries(
      [...world.countries.keys()].map((id) => [
        id,
        {
          treasury: Math.max(0, budget({ ...peace, ...regions, countries: {} }, world, id).income),
          espionage: 0,
          espionagePaid: 0,
          reputation: 0,
          culture: 0,
        },
      ]),
    ),
    ...regions,
    orders: [],
    recruits: {},
    forts: {},
    fortifying: [],
    intel: {},
    taken: {},
    nations: Object.fromEntries(
      [...world.ownership].map(([region, owner]) => [region, { [owner]: NATION_START_POINTS }]),
    ),
  };
}
