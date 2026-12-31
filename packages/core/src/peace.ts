import { ordersAgainst, turnsToPeace, warBetween } from './game.ts';
import type { GameState } from './game.ts';
import type { CountryId, World } from './model.ts';
import { withArmiesHome } from './sightings.ts';

/**
 * Ends the war with `country` and drops the player's orders into its regions, which would start it
 * again; every region stays with whoever holds it, and the armies of the two in each other's
 * regions go home. Throws `RangeError` for a country at peace or one with calm turns to go.
 */
export function makePeace(state: GameState, world: World, country: CountryId): GameState {
  if (turnsToPeace(state, country) !== 0) {
    throw new RangeError(`${country} does not agree to peace with ${state.country}`);
  }
  const war = warBetween(state, state.country, country);
  const against = ordersAgainst(state, country);
  return withArmiesHome(
    {
      ...state,
      wars: state.wars.filter((other) => other !== war),
      orders: state.orders.filter((order) => !against.includes(order)),
    },
    world,
  );
}
