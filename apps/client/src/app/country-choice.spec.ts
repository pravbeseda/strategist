import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { CountryChoice } from './country-choice';
import { loadTestWorld, TEST_DEVICE } from './testing';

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
