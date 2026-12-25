import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  ARMY,
  armyUpkeep,
  cheapestTraining,
  dilutedTraining,
  heldTraining,
  nextUpkeep,
  soldiersFor,
  soldierStrength,
  trainingAfter,
} from '../src/index.ts';
import { ARMY_IN_TESTS } from './army-rules.ts';

afterEach(() => {
  Object.assign(ARMY, ARMY_IN_TESTS);
});

describe('the table of the army', () => {
  it('holds sound numbers, whatever they are tuned to', async () => {
    vi.resetModules();
    const { ARMY: played } = await import('../src/army.ts');

    expect(played).not.toBe(ARMY);
    expect(played.upkeep).toBeGreaterThan(0);
    expect(played.crowding).toBeGreaterThanOrEqual(0);
    expect(Number.isSafeInteger(played.recruitPrice)).toBe(true);
    expect(played.recruitPrice).toBeGreaterThan(0);
    expect(played.mobilisation).toBeGreaterThan(0);
    expect(played.mobilisation).toBeLessThan(1);
    expect(played.trainingStrength).toBeGreaterThanOrEqual(0);
    expect(played.trainingCost).toBeGreaterThan(0);
    expect(played.trainingPace).toBeGreaterThan(0);
    expect(played.trainingPace).toBeLessThanOrEqual(1);
  });
});

describe('armyUpkeep', () => {
  it('is the same for every soldier without a surcharge', () => {
    expect(armyUpkeep(0, 1_000_000)).toBe(0);
    expect(armyUpkeep(1_500, 1_000_000)).toBe(15_000);
    expect(armyUpkeep(30_000, 1_000_000)).toBe(300_000);
  });

  it('rises for each soldier with their part of the people', () => {
    Object.assign(ARMY, { crowding: 25 });

    expect(armyUpkeep(10_000, 1_000_000)).toBe(125_000);
    expect(armyUpkeep(20_000, 1_000_000)).toBe(300_000);
    expect(armyUpkeep(30_000, 1_000_000)).toBe(525_000);
    expect(armyUpkeep(20_000, 2_000_000)).toBe(250_000);
    expect(armyUpkeep(0, 0)).toBe(0);
  });
});

describe('nextUpkeep', () => {
  it('is what one more soldier adds, the dearer the larger the army', () => {
    expect(nextUpkeep(10_000, 1_000_000)).toBe(10);

    Object.assign(ARMY, { crowding: 25 });
    expect(nextUpkeep(10_000, 1_000_000)).toBeCloseTo(15, 3);
    expect(nextUpkeep(20_000, 1_000_000)).toBeCloseTo(20, 3);
  });
});

describe('soldiersFor', () => {
  it('is the most soldiers the coins keep', () => {
    expect(soldiersFor(15_000, 1_000_000)).toBe(1_500);
    expect(soldiersFor(15_009.9, 1_000_000)).toBe(1_500);
    expect(soldiersFor(9, 1_000_000)).toBe(0);
    expect(soldiersFor(-20, 1_000_000)).toBe(0);
  });

  it('undoes an upkeep with a surcharge', () => {
    Object.assign(ARMY, { crowding: 25 });

    for (const soldiers of [1, 2, 999, 10_000, 123_457, 900_000]) {
      const coins = armyUpkeep(soldiers, 1_000_000);
      expect(soldiersFor(coins, 1_000_000)).toBe(soldiers);
      expect(soldiersFor(coins - 1, 1_000_000)).toBe(soldiers - 1);
    }
  });
});

describe('heldTraining', () => {
  it('is 50 for as many coins a soldier as the table says, and never 100', () => {
    expect(heldTraining(10_000, 1_000)).toBe(50);
    expect(heldTraining(30_000, 1_000)).toBe(75);
    expect(heldTraining(1e12, 1_000)).toBeLessThan(100);
  });

  it('is cheap for a small army, and nothing without coins or soldiers', () => {
    expect(heldTraining(10_000, 250)).toBe(80);
    expect(heldTraining(0, 1_000)).toBe(0);
    expect(heldTraining(10_000, 0)).toBe(0);
  });
});

describe('trainingAfter', () => {
  it('goes a twentieth of the way to the level the coins hold, up or down', () => {
    expect(trainingAfter(0, 10_000, 1_000)).toBe(2.5);
    expect(trainingAfter(50, 10_000, 1_000)).toBe(50);
    expect(trainingAfter(80, 0, 1_000)).toBe(76);
  });
});

describe('dilutedTraining', () => {
  it('spreads the level over the recruits, and leaves the strength of the army it had', () => {
    expect(dilutedTraining(60, 3_000, 1_000)).toBe(45);
    expect(dilutedTraining(60, 3_000, 0)).toBe(60);
    expect(dilutedTraining(60, 0, 1_000)).toBe(0);
    expect(4_000 * soldierStrength(45)).toBeCloseTo(3_000 * soldierStrength(60) + 1_000);
  });
});

describe('soldierStrength', () => {
  it('goes from a recruit to five of them at a level of 100', () => {
    expect(soldierStrength(0)).toBe(1);
    expect(soldierStrength(50)).toBe(3);
    expect(soldierStrength(100)).toBe(5);
  });

  it('leaves training out of the game at nothing for it', () => {
    Object.assign(ARMY, { trainingStrength: 0 });

    expect(soldierStrength(80)).toBe(1);
    expect(cheapestTraining({ upkeep: 10_000, disposable: 90_000 }, 1_000, 100)).toBe(0);
  });
});

describe('cheapestTraining', () => {
  /** The coins of upkeep and training for the strength of one recruit. */
  const price = (percent: number) => {
    const coins = 900 * percent;
    return (10_000 + coins) / (1_000 * soldierStrength(heldTraining(coins, 1_000)));
  };

  it('is the share at which strength costs least', () => {
    const cheapest = cheapestTraining({ upkeep: 10_000, disposable: 90_000 }, 1_000, 100);

    for (let percent = 0; percent <= 100; percent++) {
      expect(price(cheapest)).toBeLessThanOrEqual(price(percent));
    }
    expect(price(cheapest)).toBeLessThan(0.7 * price(0));
  });

  it('keeps to its room, and is nothing without a budget or a soldier', () => {
    const budget = { upkeep: 10_000, disposable: 90_000 };

    expect(cheapestTraining(budget, 1_000, 3)).toBe(3);
    expect(cheapestTraining(budget, 0, 100)).toBe(0);
    expect(cheapestTraining({ ...budget, disposable: -1 }, 1_000, 100)).toBe(0);
  });
});
