import { areAllied, enemies, sidesOf, warBetween } from './game.ts';
import type { GameState, Petition } from './game.ts';
import type { CountryId } from './model.ts';
import { withRelations } from './relations.ts';

/**
 * Whether `to` may take `country` in, with its wars: the two are at peace, and no ally of `to` is
 * among the enemies of the other.
 */
export function mayTakeIn(
  state: Pick<GameState, 'wars' | 'relations'>,
  country: CountryId,
  to: CountryId,
): boolean {
  return (
    country !== to &&
    !warBetween(state, country, to) &&
    !enemies(state, country).some((enemy) => areAllied(state, enemy, to))
  );
}

/** The petitions the player may still agree to. */
export function standingPetitions(
  state: Pick<GameState, 'country' | 'wars' | 'relations' | 'petitions'>,
): Petition[] {
  return state.petitions.filter(({ country }) => mayTakeIn(state, country, state.country));
}

const petitionOf = (state: GameState, country: CountryId): Petition => {
  const petition = state.petitions.find((other) => other.country === country);
  if (!petition) throw new RangeError(`${country} has not asked to join ${state.country}`);
  return petition;
};

/**
 * The state once the player has agreed to take `country` in, or has taken that back: it joins as the
 * turn ends. Throws `RangeError` without its petition.
 */
export function consent(state: GameState, country: CountryId, agreed = true): GameState {
  const petition = petitionOf(state, country);
  if (petition.agreed === agreed) return state;
  return {
    ...state,
    petitions: state.petitions.map((other) => (other === petition ? { ...other, agreed } : other)),
  };
}

/**
 * The state once the player has refused to take `country` in, at no cost: neither asks the other for
 * help again in the turns of `refusalPause`. Throws `RangeError` without its petition.
 */
export function declinePetition(state: GameState, country: CountryId): GameState {
  const petition = petitionOf(state, country);
  const refusal = [sidesOf(state.country, country), { refusedHelp: state.turn }] as const;
  return {
    ...state,
    petitions: state.petitions.filter((other) => other !== petition),
    asked: state.asked.filter((other) => other.country !== country),
    answered: [...state.answered, { country, agreed: false, allied: false }],
    relations: withRelations(state.relations, [refusal]),
  };
}
