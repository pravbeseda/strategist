import { afterEach, describe, expect, it, vi } from 'vitest';

import { ARMY, armyUpkeep, soldiersFor } from '../src/index.ts';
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
    expect(Number.isSafeInteger(played.recruitPrice)).toBe(true);
    expect(played.recruitPrice).toBeGreaterThan(0);
    expect(played.mobilisation).toBeGreaterThan(0);
    expect(played.mobilisation).toBeLessThan(1);
  });
});

describe('armyUpkeep', () => {
  it('is the upkeep of a soldier for each', () => {
    expect(armyUpkeep(0)).toBe(0);
    expect(armyUpkeep(1_500)).toBe(15_000);

    Object.assign(ARMY, { upkeep: 12 });
    expect(armyUpkeep(1_500)).toBe(18_000);
  });
});

describe('soldiersFor', () => {
  it('is the most soldiers the coins keep', () => {
    expect(soldiersFor(15_000)).toBe(1_500);
    expect(soldiersFor(15_009.9)).toBe(1_500);
    expect(soldiersFor(9)).toBe(0);
    expect(soldiersFor(-20)).toBe(0);
  });
});
