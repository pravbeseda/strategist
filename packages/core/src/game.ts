import type { CountryId, RegionId, World } from './model.ts';

/** A turn stands for a quarter, so that rates can be stated per year, as real statistics are. */
export const TURNS_PER_YEAR = 4;

// shortcut: one rate for all; once the growth formula exists, rates are computed per country from
// the first turn.
export const ANNUAL_GROWTH = 0.005;

/** The game in progress: plain data, so that it can be saved and sent as it is. */
export interface GameState {
  readonly turn: number;
  /** The country the player governs. */
  readonly country: CountryId;
  /** People in each region, unrounded. */
  readonly population: Readonly<Record<RegionId, number>>;
}

export function newGame(world: World, country: CountryId): GameState {
  return { turn: 1, country, population: Object.fromEntries(world.population) };
}

export function endTurn(state: GameState): GameState {
  const growth = (1 + ANNUAL_GROWTH) ** (1 / TURNS_PER_YEAR);
  return {
    ...state,
    turn: state.turn + 1,
    population: Object.fromEntries(
      Object.entries(state.population).map(([region, people]) => [region, people * growth]),
    ),
  };
}
