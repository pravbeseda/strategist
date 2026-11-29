import { describe, expect, it } from 'vitest';

import { ANNUAL_GROWTH, endTurn, loadWorld, newGame, TURNS_PER_YEAR } from '../src/index.ts';
import type { GameState } from '../src/index.ts';

const world = loadWorld(
  {
    regions: [
      { id: 'brittany', names: { en: 'Brittany', ru: 'Бретань' } },
      { id: 'bavaria', names: { en: 'Bavaria', ru: 'Бавария' } },
    ],
    neighbours: { brittany: ['bavaria'], bavaria: ['brittany'] },
  },
  {
    countries: [
      { id: 'FRA', names: { en: 'France', ru: 'Франция' }, color: '#3a6ea5' },
      { id: 'DEU', names: { en: 'Germany', ru: 'Германия' }, color: '#c9a227' },
    ],
    ownership: { brittany: 'FRA', bavaria: 'DEU' },
    population: { brittany: 3_400_000, bavaria: 13_100_000 },
    army: { brittany: 13_600, bavaria: 52_400 },
  },
);

const turns = (state: GameState, count: number): GameState =>
  Array.from({ length: count }).reduce<GameState>((next) => endTurn(next), state);

describe('newGame', () => {
  it("starts at turn 1 with the player's country and the scenario populations", () => {
    expect(newGame(world, 'DEU')).toEqual({
      turn: 1,
      country: 'DEU',
      population: { brittany: 3_400_000, bavaria: 13_100_000 },
    });
  });
});

describe('endTurn', () => {
  it('moves the game one turn on and grows every region by the same rate', () => {
    const next = endTurn(newGame(world, 'FRA'));
    const { brittany = 0, bavaria = 0 } = next.population;

    expect(next.turn).toBe(2);
    expect(next.country).toBe('FRA');
    expect(brittany).toBeGreaterThan(3_400_000);
    expect(bavaria / 13_100_000).toBeCloseTo(brittany / 3_400_000, 12);
  });

  it('grows a region by the annual rate over a year of turns', () => {
    const year = turns(newGame(world, 'FRA'), TURNS_PER_YEAR);

    expect(year.turn).toBe(1 + TURNS_PER_YEAR);
    expect(year.population.bavaria).toBeCloseTo(13_100_000 * (1 + ANNUAL_GROWTH), 6);
  });

  it('leaves the state it was given unchanged', () => {
    const start = newGame(world, 'FRA');

    endTurn(start);

    expect(start).toEqual(newGame(world, 'FRA'));
  });

  it('keeps the state plain data that survives JSON', () => {
    const state = turns(newGame(world, 'FRA'), 7);

    expect(JSON.parse(JSON.stringify(state))).toEqual(state);
  });
});
