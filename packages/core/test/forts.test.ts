import { describe, expect, it } from 'vitest';

import {
  cancelFortify,
  defenderStrength,
  fortifyingCost,
  FORT_PRICE,
  FORT_STRENGTH,
  fortify,
  freeTreasury,
  newGame,
  nextFort,
  recruitable,
  setRecruitment,
  withForts,
} from '../src/index.ts';
import type { GameState } from '../src/index.ts';
import { france as world, funds } from './worlds.ts';

const start = newGame(world, 'FRA', 7);

/** France with `treasury` coins and the forts given. */
const fortified = (treasury: number, forts: Readonly<Record<string, number>> = {}): GameState => ({
  ...start,
  countries: { ...start.countries, FRA: funds(treasury) },
  forts,
});

describe('defenderStrength', () => {
  it("takes the fort's factor from the fort level of its region, 1.5 without one", () => {
    const state = fortified(0, { brittany: 1, normandy: 2, bavaria: 3 });
    const fort = (region: string) => defenderStrength(state, region).fort;

    expect(FORT_STRENGTH).toEqual([1.5, 2, 2.5, 3]);
    expect(fort('alsace')).toBe(1.5);
    expect(fort('brittany')).toBe(2);
    expect(fort('normandy')).toBe(2.5);
    expect(fort('bavaria')).toBe(3);
  });
});

describe('nextFort', () => {
  it('is the level a region of the player rises to, and its price', () => {
    expect(FORT_PRICE).toBe(1_000_000);
    expect(nextFort(start, 'brittany')).toEqual({ level: 1, price: 1_000_000 });
    expect(nextFort(fortified(0, { brittany: 2 }), 'brittany')).toEqual({
      level: 3,
      price: 3_000_000,
    });
  });

  it('is undefined for a foreign region, the highest level, or a region already rising', () => {
    expect(nextFort(start, 'bavaria')).toBeUndefined();
    expect(nextFort(fortified(1e9, { brittany: 3 }), 'brittany')).toBeUndefined();
    expect(nextFort(fortify(start, 'brittany'), 'brittany')).toBeUndefined();
  });

  it('is undefined for a region with a foreign army in it, one about to leave after a peace too', () => {
    const peace: GameState = { ...start, abroad: { brittany: { DEU: 1 } } };
    const war: GameState = { ...peace, wars: [{ sides: ['DEU', 'FRA'], calmSince: 1 }] };

    expect(nextFort(war, 'brittany')).toBeUndefined();
    // Or a peace broken in its own turn would raise the fort in the middle of the siege.
    expect(nextFort(peace, 'brittany')).toBeUndefined();
    expect(nextFort(peace, 'normandy')).toBeDefined();
  });
});

describe('fortify', () => {
  it('orders the next level, which leaves the forts and the treasury as they are', () => {
    expect(fortify(start, 'brittany')).toEqual({ ...start, fortifying: ['brittany'] });
  });

  it('keeps the orders in the order given', () => {
    expect(fortify(fortify(start, 'normandy'), 'brittany').fortifying).toEqual([
      'normandy',
      'brittany',
    ]);
  });

  it('throws for a region it cannot raise, or one the free treasury does not pay for', () => {
    expect(() => fortify(start, 'bavaria')).toThrow(RangeError);
    expect(() => fortify(fortified(1e9, { brittany: 3 }), 'brittany')).toThrow(RangeError);
    expect(() => fortify(fortify(start, 'brittany'), 'brittany')).toThrow(RangeError);
    expect(() => fortify(fortified(999_999), 'brittany')).toThrow(RangeError);
    expect(fortify(fortified(1_000_000), 'brittany').fortifying).toEqual(['brittany']);
  });
});

describe('cancelFortify', () => {
  it('drops the order of a region, and leaves a state without one as it is', () => {
    const ordered = fortify(fortify(start, 'brittany'), 'normandy');

    expect(cancelFortify(ordered, 'brittany').fortifying).toEqual(['normandy']);
    expect(cancelFortify(start, 'brittany')).toBe(start);
  });
});

describe('the free treasury with forts ordered', () => {
  it('counts the price of every level ordered, as it counts recruits', () => {
    const ordered = fortify(
      fortify(setRecruitment(fortified(5_000_000, { normandy: 1 }), 'brittany', 100), 'brittany'),
      'normandy',
    );

    expect(fortifyingCost(ordered)).toBe(1_000_000 + 2_000_000);
    expect(freeTreasury(ordered)).toBe(1_900_000);
    expect(recruitable(ordered, 'alsace')).toBe(1_900);
    expect(nextFort(cancelFortify(ordered, 'normandy'), 'normandy')?.price).toBe(2_000_000);
  });
});

describe('withForts', () => {
  it('raises each region a level, paid by its owner', () => {
    const state = {
      ...fortified(5_000_000, { normandy: 1 }),
      countries: {
        ...start.countries,
        FRA: funds(5_000_000),
        DEU: funds(1_000_000),
      },
    };

    const raised = withForts(state, ['brittany', 'normandy', 'bavaria']);

    expect(raised.forts).toEqual({ brittany: 1, normandy: 2, bavaria: 1 });
    expect(raised.countries.FRA?.treasury).toBe(5_000_000 - 1_000_000 - 2_000_000);
    expect(raised.countries.DEU?.treasury).toBe(0);
  });
});
