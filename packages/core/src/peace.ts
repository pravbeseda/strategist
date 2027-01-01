import { ALLIANCE } from './alliance-rules.ts';
import { ordersAgainst, sidesOf, turnsToPeace, warBetween } from './game.ts';
import type { GameState } from './game.ts';
import type { CountryId } from './model.ts';
import { withGrievance } from './relations.ts';

/**
 * The allies of the player a peace with `country` now would leave at war with it: those they had as
 * the turn began, whatever the player has done since, so that the order of the two does not matter.
 */
export function desertedBy(
  state: Pick<GameState, 'turn' | 'country' | 'wars' | 'relations' | 'answered'>,
  country: CountryId,
): CountryId[] {
  const { country: player, turn } = state;
  return state.relations
    .filter(({ sides, alliance }) => {
      if (!sides.includes(player) || !alliance) return false;
      return alliance.kind === 'standing' || (alliance.kind === 'ended' && alliance.since === turn);
    })
    .map(({ sides }) => (sides[0] === player ? sides[1] : sides[0]))
    .filter(
      (ally) =>
        warBetween(state, ally, country) &&
        !state.answered.some((answer) => answer.country === ally && answer.allied),
    );
}

/**
 * Ends the war with `country` and drops the player's `ordersAgainst` it, which would start it
 * again, their calls for help against it and their consent to take in an enemy of it, whose war with
 * it would be theirs anew; every region stays with whoever holds it, and the armies of the two in
 * each other's regions leave as the turn ends. Each ally `desertedBy` it resents
 * that by `ALLIANCE.deserting`. Throws `RangeError` for a country at peace or one with calm turns to
 * go.
 */
export function makePeace(state: GameState, country: CountryId): GameState {
  if (turnsToPeace(state, country) !== 0) {
    throw new RangeError(`${country} does not agree to peace with ${state.country}`);
  }
  const war = warBetween(state, state.country, country);
  const against = ordersAgainst(state, country);
  return {
    ...state,
    wars: state.wars.filter((other) => other !== war),
    orders: state.orders.filter((order) => !against.includes(order)),
    asked: state.asked.filter(({ enemy }) => enemy !== country),
    petitions: state.petitions.map((petition) =>
      warBetween(state, petition.country, country) ? { ...petition, agreed: false } : petition,
    ),
    relations: desertedBy(state, country).reduce(
      (relations, ally) =>
        withGrievance(relations, sidesOf(state.country, ally), ALLIANCE.deserting),
      state.relations,
    ),
  };
}
