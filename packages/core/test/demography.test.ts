import { describe, expect, it } from 'vitest';

import { peopleAfter } from '../src/demography.ts';
import {
  ANNUAL_DEATHS,
  ANNUAL_GROWTH,
  BIRTHS_SPREAD,
  endTurn,
  giveOrder,
  growthPerTurn,
  nationsIn,
  NEIGHBOUR_PART,
  newGame,
  setRecruitment,
  TURNS_PER_YEAR,
} from '../src/index.ts';
import type { GameState, RegionId, Turn } from '../src/index.ts';
import { Dice } from '../src/random.ts';
import { depth, france, frugalGame, funds, rhine } from './worlds.ts';

const DEATHS = ANNUAL_DEATHS / TURNS_PER_YEAR;

/** The part of the people of `region` born in `turn`, by its growth. */
const bornIn = (played: GameState, { growth }: Turn, region: RegionId): number => {
  const births = (growth[region] ?? 0) / (played.population[region] ?? 0) + DEATHS;
  return births / (1 - DEATHS + births);
};

describe('the nations of a new game', () => {
  const games = Array.from({ length: 500 }, (_, seed) => newGame(rhine, 'FRA', seed).nations);

  it('give a region from 1 to 9 % of the nation of each neighbour of another country', () => {
    expect(NEIGHBOUR_PART).toEqual({ least: 0.01, most: 0.09 });
    // Saarland is German, Alsace French like Lorraine.
    const germans = games.map(({ lorraine }) => lorraine?.['DEU'] ?? 0);
    expect(Math.min(...germans)).toBeGreaterThanOrEqual(0.01);
    expect(Math.min(...germans)).toBeLessThan(0.012);
    expect(Math.max(...germans)).toBeLessThanOrEqual(0.09);
    expect(Math.max(...germans)).toBeGreaterThan(0.088);
    for (const { lorraine } of games) expect(Object.keys(lorraine ?? {})).toEqual(['FRA', 'DEU']);
  });

  it('add up the neighbours of one country, and leave the rest to the nation of its own', () => {
    // Saarland and Baden are German, Basel Swiss.
    const germans = games.map(({ alsace }) => alsace?.['DEU'] ?? 0);
    expect(Math.min(...germans)).toBeGreaterThanOrEqual(0.02);
    expect(Math.max(...germans)).toBeGreaterThan(0.09);
    expect(Math.max(...germans)).toBeLessThanOrEqual(0.18);
    for (const { alsace = {} } of games) {
      expect(Object.keys(alsace).sort()).toEqual(['CHE', 'DEU', 'FRA']);
      expect(alsace['FRA']).toBeCloseTo(1 - (alsace['DEU'] ?? 0) - (alsace['CHE'] ?? 0), 12);
    }
  });

  it('are its own alone in a region without a neighbour of another country', () => {
    const { franconia, heligoland } = newGame(depth, 'FRA', 7).nations;
    expect(franconia).toEqual({ DEU: 1 });
    expect(heligoland).toEqual({ DEU: 1 });
  });

  it('are the same for the same seed', () => {
    expect(newGame(rhine, 'DEU', 7).nations).toEqual(games[7]);
    expect(games[8]).not.toEqual(games[7]);
  });
});

describe('nationsIn', () => {
  it('lists the nations of a region, largest first, by id among equals', () => {
    const nations = { alsace: { FRA: 0.25, DEU: 0.5, CHE: 0.25 } };
    expect(nationsIn({ nations }, 'alsace')).toEqual([
      { nation: 'DEU', part: 0.5 },
      { nation: 'CHE', part: 0.25 },
      { nation: 'FRA', part: 0.25 },
    ]);
    expect(nationsIn({ nations }, 'atlantis')).toEqual([]);
  });
});

describe('the births and deaths of a turn', () => {
  it('take every nation alike, and give every child the nation of the holder', () => {
    const state = {
      ...frugalGame(rhine, 'FRA', 7),
      nations: { ...newGame(rhine, 'FRA', 7).nations, alsace: { FRA: 0.5, DEU: 0.3, CHE: 0.2 } },
    };
    const turn = endTurn(state, rhine);
    const born = bornIn(state, turn, 'alsace');
    const { alsace = {} } = turn.state.nations;

    expect(born).toBeGreaterThan(0.007);
    expect(alsace['DEU']).toBeCloseTo(0.3 * (1 - born), 12);
    expect(alsace['CHE']).toBeCloseTo(0.2 * (1 - born), 12);
    expect(alsace['FRA']).toBeCloseTo(0.5 * (1 - born) + born, 12);
  });

  it('give the children of a captured region the nation of its new holder', () => {
    const start = frugalGame(france, 'FRA', 7);
    const state: GameState = {
      ...start,
      countries: { FRA: funds(0), DEU: funds(0) },
      army: { ...start.army, normandy: 15_000, bavaria: 0 },
      nations: { ...start.nations, bavaria: { DEU: 1 } },
    };
    const attack = giveOrder(state, france, { from: 'normandy', to: 'bavaria', size: 15_000 });
    const turn = endTurn(attack, france);
    const { FRA = 0, DEU = 0 } = turn.state.nations['bavaria'] ?? {};

    expect(turn.state.ownership['bavaria']).toBe('FRA');
    expect(FRA).toBeGreaterThan(0.007);
    expect(FRA + DEU).toBeCloseTo(1, 12);
  });

  it('leave the nations as they are where people go to the army', () => {
    const start = frugalGame(france, 'FRA', 7);
    const rich = { ...start, countries: { ...start.countries, FRA: funds(40_000_000) } };
    const recruited = endTurn(setRecruitment(rich, 'normandy', 30_000), france);

    expect(recruited.state.nations).toEqual(endTurn(rich, france).state.nations);
  });

  it('grow every region by chance, by the annual growth in the mean and never below 0', () => {
    expect(BIRTHS_SPREAD).toBe(0.1);
    const start = newGame(france, 'FRA', 7);
    const dice = new Dice(7);
    const rates = Array.from({ length: 2_000 }, () => {
      const { growth } = peopleAfter(start, france, dice);
      return Object.entries(growth).map(
        ([region, grown]) => grown / (start.population[region] ?? 0),
      );
    }).flat();
    const spread = BIRTHS_SPREAD * (DEATHS + growthPerTurn(1));

    expect(rates).toHaveLength(2_000 * france.regions.size);
    expect(Math.min(...rates)).toBeGreaterThan(growthPerTurn(1) - spread - 1e-12);
    expect(Math.max(...rates)).toBeLessThan(growthPerTurn(1) + spread + 1e-12);
    expect(Math.min(...rates)).toBeGreaterThan(0);
    const mean = rates.reduce((sum, rate) => sum + rate, 0) / rates.length;
    expect((1 + mean) ** TURNS_PER_YEAR - 1).toBeCloseTo(ANNUAL_GROWTH, 4);
  });

  it('make half of a region of 95 % others the nation of its holder in some 73 turns', () => {
    const start = newGame(france, 'FRA', 7);
    const dice = new Dice(7);
    let state = { ...start, nations: { ...start.nations, normandy: { DEU: 0.95, FRA: 0.05 } } };
    let turns = 0;
    while (state.nations.normandy.FRA < 0.5) {
      const { population, nations } = peopleAfter(state, france, dice);
      state = { ...state, population, nations: { ...state.nations, ...nations } };
      turns += 1;
    }

    expect(Math.abs(turns - 73)).toBeLessThanOrEqual(2);
  });
});
