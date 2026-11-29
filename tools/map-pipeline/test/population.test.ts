import { describe, expect, it } from 'vitest';

import { distributePopulation } from '../src/population.ts';
import type { CountryTotal } from '../src/population.ts';

const country = (population: number, area: number): CountryTotal => ({ population, area });

describe('distributePopulation', () => {
  it('shares the urban part by places and the rural part by area', () => {
    const { population, issues } = distributePopulation({
      countries: new Map([['AAA', country(1000, 100)]]),
      places: [
        { country: 'AAA', population: 300, region: 'north' },
        { country: 'AAA', population: 100, region: 'south' },
      ],
      land: [
        { country: 'AAA', region: 'north', area: 50 },
        { country: 'AAA', region: 'south', area: 50 },
      ],
      ruralShare: 0.3,
    });

    // Urban 700 split 3:1, rural 300 split by area.
    expect(population).toEqual({ north: 525 + 150, south: 175 + 150 });
    expect(issues).toEqual([]);
  });

  it('leaves out the people whose places and land lie outside the map', () => {
    const { population } = distributePopulation({
      countries: new Map([['AAA', country(1000, 100)]]),
      places: [
        { country: 'AAA', population: 400, region: 'west' },
        { country: 'AAA', population: 600, region: undefined },
      ],
      land: [{ country: 'AAA', region: 'west', area: 40 }],
      ruralShare: 0.3,
    });

    expect(population).toEqual({ west: 700 * 0.4 + 300 * 0.4 });
  });

  it('gives a region without places its rural share', () => {
    const { population } = distributePopulation({
      countries: new Map([['AAA', country(1000, 100)]]),
      places: [{ country: 'AAA', population: 50, region: 'city' }],
      land: [
        { country: 'AAA', region: 'city', area: 10 },
        { country: 'AAA', region: 'steppe', area: 90 },
      ],
      ruralShare: 0.3,
    });

    expect(population).toEqual({ city: 700 + 30, steppe: 270 });
  });

  it('spreads a country without places wholly by area', () => {
    const { population } = distributePopulation({
      countries: new Map([['AAA', country(500, 10)]]),
      places: [],
      land: [{ country: 'AAA', region: 'isle', area: 10 }],
      ruralShare: 0.3,
    });

    expect(population).toEqual({ isle: 500 });
  });

  it('adds up the people of several countries in one region, rounded', () => {
    const { population } = distributePopulation({
      countries: new Map([
        ['AAA', country(1000, 100)],
        ['BBB', country(10, 3)],
      ]),
      places: [{ country: 'AAA', population: 1, region: 'union' }],
      land: [
        { country: 'AAA', region: 'union', area: 100 },
        { country: 'BBB', region: 'union', area: 1 },
      ],
      ruralShare: 0.3,
    });

    expect(population).toEqual({ union: 1000 + 3 });
  });

  it('reports land of a country without a total', () => {
    const { issues } = distributePopulation({
      countries: new Map(),
      places: [],
      land: [
        { country: 'ZZZ', region: 'nowhere', area: 1 },
        { country: 'ZZZ', region: 'elsewhere', area: 1 },
      ],
      ruralShare: 0.3,
    });

    expect(issues).toEqual(['country ZZZ has land on the map but no population total']);
  });
});
