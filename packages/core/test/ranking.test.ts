import { describe, expect, it } from 'vitest';

import { newGame, ranking, setRecruitment } from '../src/index.ts';
import { rhine as world } from './worlds.ts';

describe('ranking', () => {
  const start = newGame(world, 'FRA', 7);

  it('orders the countries by treasury from the richest', () => {
    expect(ranking(start, 'treasury')).toEqual([
      { country: 'FRA', value: 4_070_000 },
      { country: 'DEU', value: 3_420_000 },
      { country: 'CHE', value: 0 },
    ]);
  });

  it("counts the player's treasury less the recruitment ordered", () => {
    const recruiting = setRecruitment(start, 'alsace', 1_000);

    expect(ranking(recruiting, 'treasury')).toEqual([
      { country: 'DEU', value: 3_420_000 },
      { country: 'FRA', value: 3_070_000 },
      { country: 'CHE', value: 0 },
    ]);
  });

  it('orders the countries by population from the most people', () => {
    expect(ranking(start, 'population')).toEqual([
      { country: 'FRA', value: 4_200_000 },
      { country: 'DEU', value: 3_800_000 },
      { country: 'CHE', value: 200_000 },
    ]);
  });

  it("orders the countries by army but gives the player's soldiers only", () => {
    expect(ranking(start, 'army')).toEqual([
      { country: 'DEU' },
      { country: 'CHE' },
      { country: 'FRA', value: 13_000 },
    ]);
  });

  it('leaves out a country without regions', () => {
    const conquered = { ...start, ownership: { ...start.ownership, basel: 'DEU' } };

    expect(ranking(conquered, 'population').map(({ country }) => country)).toEqual(['FRA', 'DEU']);
  });

  it('puts equal values in the order of the ids', () => {
    const broke = { ...start, countries: { ...start.countries, DEU: { treasury: 0 } } };

    expect(ranking(broke, 'treasury').map(({ country }) => country)).toEqual(['FRA', 'CHE', 'DEU']);
  });
});
