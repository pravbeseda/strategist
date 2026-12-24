import { describe, expect, it, vi } from 'vitest';

import {
  budget,
  freeTreasury,
  MOBILISATION_RATE,
  RECRUIT_PRICE,
  recruitable,
  setRecruitment,
  withRecruits,
} from '../src/index.ts';
import type { GameState } from '../src/index.ts';
import { france as world, frugalGame, funds } from './worlds.ts';

// Trade has tests of its own in `trade.test.ts`; without it the coins here stay round.
vi.mock('../src/trade.ts', async (original) => ({
  ...(await original<object>()),
  tradePartners: () => [],
}));

const start = frugalGame(world, 'FRA', 7);

/** France with `treasury` coins. */
const funded = (treasury: number): GameState => ({
  ...start,
  countries: { ...start.countries, FRA: funds(treasury) },
});

describe('recruitable', () => {
  it("is 1 % of a region's people, rounded down, when the treasury pays for it", () => {
    const rich = funded(1e9);
    const crowded = { ...rich, population: { ...rich.population, corsica: 340_099 } };

    expect(MOBILISATION_RATE).toBe(0.01);
    expect(recruitable(rich, 'brittany')).toBe(34_000);
    expect(recruitable(crowded, 'corsica')).toBe(3_400);
  });

  it('is what the treasury pays when that is less', () => {
    expect(RECRUIT_PRICE).toBe(1_000);
    expect(recruitable(start, 'brittany')).toBe(8_490);
    expect(recruitable(funded(999), 'brittany')).toBe(0);
  });

  it("counts the region's own recruitment back, and the others' not", () => {
    const ordered = setRecruitment(start, 'brittany', 1_000);

    expect(recruitable(ordered, 'brittany')).toBe(8_490);
    expect(recruitable(ordered, 'normandy')).toBe(7_490);
  });

  it('is 0 in a foreign region', () => {
    expect(recruitable(funded(1e9), 'bavaria')).toBe(0);
  });
});

describe('freeTreasury', () => {
  it("is the player's treasury less the recruitment ordered", () => {
    const ordered = setRecruitment(setRecruitment(start, 'brittany', 1_000), 'alsace', 500);

    expect(freeTreasury(start)).toBe(8_490_000);
    expect(freeTreasury(ordered)).toBe(8_490_000 - 1_500 * RECRUIT_PRICE);
  });
});

describe('setRecruitment', () => {
  it('orders a recruitment that leaves the people, the garrison and the treasury as they are', () => {
    const ordered = setRecruitment(start, 'brittany', 1_000);

    expect(ordered).toEqual({ ...start, recruits: { brittany: 1_000 } });
  });

  it("replaces the region's recruitment", () => {
    const ordered = setRecruitment(setRecruitment(start, 'brittany', 1_000), 'normandy', 200);

    expect(setRecruitment(ordered, 'brittany', 300).recruits).toEqual({
      brittany: 300,
      normandy: 200,
    });
  });

  it('cancels it with 0', () => {
    expect(setRecruitment(setRecruitment(start, 'brittany', 1_000), 'brittany', 0)).toEqual(start);
    expect(setRecruitment(start, 'brittany', 0)).toBe(start);
  });

  it.each([
    ['a foreign region', 'bavaria', 1],
    ['a region not on the map', 'atlantis', 1],
    ['more than the treasury pays', 'brittany', 8_491],
    ['a negative size', 'brittany', -1],
    ['a fraction of a soldier', 'brittany', 1.5],
  ])('refuses a recruitment in %s', (_, region, size) => {
    expect(() => setRecruitment(start, region, size)).toThrow(RangeError);
  });

  it('refuses more than 1 % of the people', () => {
    expect(() => setRecruitment(funded(1e9), 'corsica', 3_401)).toThrow(RangeError);
  });
});

describe('withRecruits', () => {
  it("moves the recruits from the people to the garrison, each paid by its region's owner", () => {
    const next = withRecruits(start, { brittany: 1_000, bavaria: 500 });

    expect(next.population.brittany).toBe(3_399_000);
    expect(next.army.brittany).toBe(14_600);
    expect(next.population.bavaria).toBe(13_099_500);
    expect(next.army.bavaria).toBe(52_900);
    expect(next.countries).toEqual({
      FRA: funds(8_490_000 - 1_000_000),
      DEU: funds(12_576_000 - 500_000),
    });
  });

  it('gives the budget of the next turn: the people the recruits leave, the soldiers they become', () => {
    expect(budget(withRecruits(start, { brittany: 1_000 }), world, 'FRA')).toEqual({
      taxes: 8_939_000,
      trade: 0,
      sanctions: 0,
      collected: 8_939_000,
      mission: 0,
      upkeep: 460_000,
      disposable: 8_479_000,
      welfare: 0,
      espionage: 0,
      culture: 0,
      income: 8_479_000,
    });
  });
});
