import { describe, expect, it } from 'vitest';

import {
  availableSoldiers,
  budget,
  disbandable,
  endTurn,
  freeTreasury,
  giveOrder,
  growthPerTurn,
  mustered,
  setDisbanding,
  setRecruitment,
} from '../src/index.ts';
import type { GameState } from '../src/index.ts';
import { france as world, frugalGame, funds } from './worlds.ts';

const start = frugalGame(world, 'FRA', 7);
/** Of Brittany's 13,600 soldiers 3,600 are ordered out. */
const marching = giveOrder(start, world, { from: 'brittany', to: 'normandy', size: 3_600 });

describe('disbandable', () => {
  it('is the garrison less the soldiers ordered out', () => {
    expect(disbandable(start, 'brittany')).toBe(13_600);
    expect(disbandable(marching, 'brittany')).toBe(10_000);
  });

  it("is the same with the region's own disbanding ordered", () => {
    expect(disbandable(setDisbanding(marching, 'brittany', 4_000), 'brittany')).toBe(10_000);
  });

  it('is 0 in a foreign region', () => {
    expect(disbandable(start, 'bavaria')).toBe(0);
  });
});

describe('setDisbanding', () => {
  it('orders a disbanding that leaves the garrison, the people and the treasury as they are', () => {
    const ordered = setDisbanding(start, 'brittany', 5_000);

    expect(ordered).toEqual({ ...start, disbanding: { brittany: 5_000 } });
    expect(freeTreasury(ordered)).toBe(freeTreasury(start));
  });

  it("replaces the region's disbanding, and cancels it with 0", () => {
    const ordered = setDisbanding(start, 'brittany', 5_000);

    expect(setDisbanding(ordered, 'brittany', 300).disbanding).toEqual({ brittany: 300 });
    expect(setDisbanding(ordered, 'brittany', 0)).toEqual(start);
    expect(setDisbanding(start, 'brittany', 0)).toBe(start);
  });

  it('leaves the soldiers it sends home out of a further order', () => {
    const ordered = setDisbanding(start, 'brittany', 13_000);

    expect(availableSoldiers(ordered, 'brittany')).toBe(600);
    expect(() =>
      giveOrder(ordered, world, { from: 'brittany', to: 'normandy', size: 601 }),
    ).toThrow(RangeError);
  });

  it('takes the place of a recruitment in the region, and a recruitment that of a disbanding', () => {
    const recruiting = setRecruitment(start, 'brittany', 1_000);
    const disbanding = setDisbanding(recruiting, 'brittany', 500);

    expect(disbanding).toEqual({ ...start, disbanding: { brittany: 500 } });
    expect(setRecruitment(disbanding, 'brittany', 1_000)).toEqual(recruiting);
    expect(setDisbanding(recruiting, 'brittany', 0)).toBe(recruiting);
    expect(setRecruitment(disbanding, 'brittany', 0)).toBe(disbanding);
  });

  it.each([
    ['a foreign region', 'bavaria', 1],
    ['a region not on the map', 'atlantis', 1],
    ['more than the soldiers not ordered out', 'brittany', 10_001],
    ['a negative size', 'brittany', -1],
    ['a fraction of a soldier', 'brittany', 1.5],
  ])('refuses a disbanding in %s', (_, region, size) => {
    expect(() => setDisbanding(marching, region, size)).toThrow(RangeError);
  });
});

describe('disbanding in endTurn', () => {
  const trained: GameState = {
    ...start,
    countries: { ...start.countries, FRA: { ...funds(8_490_000), training: 40 } },
  };

  it('sends the soldiers home to the people of their region, free of charge, and clears the order', () => {
    const ordered = setDisbanding(trained, 'brittany', 5_000);
    const { state } = endTurn(ordered, world);

    expect(state.army['brittany']).toBe(8_600);
    expect(state.population['brittany']).toBeCloseTo(3_405_000 + growthPerTurn(3_405_000), 6);
    expect(state.disbanding).toEqual({});
    // The turn's budget keeps the smaller army already.
    const kept = budget(mustered(ordered), world, 'FRA');
    expect(kept.upkeep).toBeLessThan(budget(trained, world, 'FRA').upkeep);
    expect(state.countries['FRA']?.treasury).toBeCloseTo(8_490_000 + kept.income, 6);
  });

  it('leaves the training of the others as it is, and recruits thin what is left of the army', () => {
    const soldiers = Object.entries(start.army).reduce(
      (sum, [region, size]) => (start.ownership[region] === 'FRA' ? sum + size : sum),
      0,
    );
    const ordered = setDisbanding(trained, 'brittany', 13_600);
    const both = setRecruitment(ordered, 'normandy', 1_000);

    expect(mustered(ordered).countries['FRA']?.training).toBe(40);
    expect(mustered(both).countries['FRA']?.training).toBeCloseTo(
      (40 * (soldiers - 13_600)) / (soldiers - 12_600),
      9,
    );
  });

  it('takes the soldiers out of the garrison before the battles', () => {
    const war: GameState = {
      ...start,
      army: { ...start.army, normandy: 60_000, bavaria: 60_000 },
      forts: {},
      wars: [{ sides: ['DEU', 'FRA'], calmSince: 1 }],
      intel: { DEU: { normandy: { turn: 1, soldiers: 1 } } },
    };
    const [battle] = endTurn(setDisbanding(war, 'normandy', 59_000), world).battles;

    expect(battle).toMatchObject({ region: 'normandy', defenders: 1_000 });
  });
});
