import { budget, shareFor } from './budget.ts';
import { startingNations } from './demography.ts';
import { ATTITUDE_START } from './game.ts';
import type { CountryState, GameState } from './game.ts';
import type { CountryId, World } from './model.ts';
import type { Seed } from './random.ts';
import { NO_SHARES } from './shares.ts';
import { AVERAGE_WELFARE, holdingPart } from './welfare.ts';

/**
 * A game at its first turn, every treasury already holding that turn's income, if any, no spies, no
 * mission sent, every reputation clean, no culture and no trained soldier anywhere, nothing spent but
 * on welfare, and on it what holds its own, and the people of each region liking its first owner
 * alone, of the nations `startingNations` gives.
 */
export function newGame(world: World, country: CountryId, seed: Seed): GameState {
  const regions = {
    ownership: Object.fromEntries(world.ownership),
    population: Object.fromEntries(world.population),
    army: Object.fromEntries(world.army),
    abroad: {},
  };
  const peace = { turn: 1, wars: [], relations: [], missions: {} };
  const poor = Object.fromEntries(
    [...world.countries.keys()].map((id): [CountryId, CountryState] => {
      const welfare = world.welfare.get(id) ?? AVERAGE_WELFARE;
      return [
        id,
        {
          treasury: 0,
          shares: NO_SHARES,
          espionage: 0,
          reputation: 0,
          culture: 0,
          welfare,
          training: 0,
        },
      ];
    }),
  );
  return {
    ...peace,
    offers: [],
    offered: [],
    allianceOffers: [],
    allianceOffered: [],
    calls: [],
    pledges: [],
    petitions: [],
    asked: [],
    answered: [],
    country,
    seed,
    countries: Object.fromEntries(
      Object.entries(poor).map(([id, values]) => {
        const start = { ...peace, ...regions, countries: poor };
        const share = shareFor(budget(start, world, id), holdingPart(values.welfare));
        const shares = { ...values.shares, welfare: Math.round(share) };
        const spending = { ...start, countries: { ...poor, [id]: { ...values, shares } } };
        const { income } = budget(spending, world, id);
        return [id, { ...values, shares, treasury: Math.max(0, income) }];
      }),
    ),
    ...regions,
    orders: [],
    recruits: {},
    disbanding: {},
    forts: {},
    fortifying: [],
    intel: {},
    seenTraining: {},
    taken: {},
    rebelling: {},
    joined: {},
    spoils: {},
    givenBack: [],
    warned: {},
    attitudes: Object.fromEntries(
      [...world.ownership].map(([region, owner]) => [region, { [owner]: ATTITUDE_START }]),
    ),
    nations: startingNations(world, seed),
  };
}
