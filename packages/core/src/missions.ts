import { warBetween } from './game.ts';
import type { GameState } from './game.ts';
import type { CountryId, World } from './model.ts';
import { neighbourCountries } from './trade.ts';

/** Whether `country` may keep a mission with `other`: a neighbour it is at peace with. */
export function mayVisit(
  state: Pick<GameState, 'wars' | 'ownership'>,
  world: World,
  country: CountryId,
  other: CountryId,
): boolean {
  return (
    warBetween(state, country, other) === undefined &&
    neighbourCountries(state, world, country).has(other)
  );
}

/**
 * Sends the player's one mission to `country`, from any other it is with, or calls it back with
 * none given. Throws `RangeError` for a country the player may not visit.
 */
export function setMission(
  state: GameState,
  world: World,
  country: CountryId | undefined,
): GameState {
  if (country !== undefined && !mayVisit(state, world, state.country, country)) {
    throw new RangeError(`${state.country} may keep no mission with ${country}`);
  }
  if (state.missions[state.country] === country) return state;
  const others = Object.entries(state.missions).filter(([from]) => from !== state.country);
  return {
    ...state,
    missions: Object.fromEntries(
      country === undefined ? others : [...others, [state.country, country]],
    ),
  };
}

/**
 * The missions of `state` that may go on: a war between the two or the loss of a border ends one.
 */
export function standingMissions(
  state: Pick<GameState, 'missions' | 'wars' | 'ownership'>,
  world: World,
): GameState['missions'] {
  return Object.fromEntries(
    Object.entries(state.missions).filter(([from, to]) => mayVisit(state, world, from, to)),
  );
}
