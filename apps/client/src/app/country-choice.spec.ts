import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { Topology } from '@strategist/map-render';
import { loadWorld } from '@strategist/core';

import { CountryChoice } from './country-choice';
import { loadTestWorld, TEST_DEVICE } from './testing';
import { WorldStore } from './world';

async function choice() {
  TestBed.configureTestingModule({ providers: TEST_DEVICE });
  await loadTestWorld();
  return TestBed.inject(CountryChoice);
}

describe('CountryChoice', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('chooses the owner of a picked region, and nothing for a pick beside the map', async () => {
    const countries = await choice();

    countries.pickRegion('bavaria');
    expect(countries.country()).toBe('DEU');

    countries.pickRegion(undefined);
    expect(countries.country()).toBeUndefined();
  });

  it('chooses at random, never the country already chosen', async () => {
    const countries = await choice();
    vi.spyOn(Math, 'random').mockReturnValue(0);

    countries.pickRandom();
    expect(countries.country()).toBe('FRA');

    countries.pickRandom();
    expect(countries.country()).toBe('DEU');
  });

  it('chooses at random only among the countries that hold land', async () => {
    const countries = await choice();
    const landless = loadWorld(
      {
        regions: [{ id: 'brittany', names: { en: 'Brittany', ru: 'Бретань' } }],
        neighbours: { brittany: {} },
      },
      {
        countries: [
          {
            id: 'ATL',
            names: { en: 'Atlantis', ru: 'Атлантида' },
            nation: { en: 'Atlanteans', ru: 'атланты' },
            color: '#3a6ea5',
          },
          {
            id: 'FRA',
            names: { en: 'France', ru: 'Франция' },
            nation: { en: 'French', ru: 'французы' },
            color: '#7fa8d1',
          },
        ],
        ownership: { brittany: 'FRA' },
        population: { brittany: 3_400_000 },
        army: { brittany: 13_600 },
        welfare: { ATL: 63, FRA: 63 },
      },
    );
    TestBed.inject(WorldStore).loaded.set({ world: landless, topology: {} as Topology });
    vi.spyOn(Math, 'random').mockReturnValue(0);

    countries.pickRandom();

    expect(countries.country()).toBe('FRA');
  });

  it('remembers whether the country was chosen at random', async () => {
    const countries = await choice();

    countries.pickRandom();
    expect(countries.pickedAtRandom()).toBe(true);

    countries.pickRegion('brittany');
    expect(countries.pickedAtRandom()).toBe(false);
  });

  it('forgets the choice once cleared', async () => {
    const countries = await choice();
    countries.pickRegion('brittany');

    countries.clear();

    expect(countries.country()).toBeUndefined();
  });
});
