import { describe, expect, it } from 'vitest';

import {
  areShares,
  budget,
  NO_SHARES,
  setShares,
  shareFor,
  SHARES_LIMIT,
  unshared,
  welfarePart,
  withShare,
} from '../src/index.ts';
import { france as world, frugalGame } from './worlds.ts';

const start = frugalGame(world, 'FRA', 7);
const shares = { welfare: 20, espionage: 10, culture: 30, training: 0 };

describe('withShare', () => {
  it('leaves the other lines theirs while all of them fit', () => {
    expect(SHARES_LIMIT).toBe(100);
    expect(withShare(shares, 'culture', 70)).toEqual({
      welfare: 20,
      espionage: 10,
      culture: 70,
      training: 0,
    });
    expect(withShare(shares, 'culture', 5)).toEqual({
      welfare: 20,
      espionage: 10,
      culture: 5,
      training: 0,
    });
  });

  it('takes what does not fit from the other lines in proportion', () => {
    expect(withShare(shares, 'culture', 85)).toEqual({
      welfare: 10,
      espionage: 5,
      culture: 85,
      training: 0,
    });
    expect(withShare(shares, 'welfare', 60)).toEqual({
      welfare: 60,
      espionage: 10,
      culture: 30,
      training: 0,
    });
    expect(withShare(shares, 'welfare', 80)).toEqual({
      welfare: 80,
      espionage: 5,
      culture: 15,
      training: 0,
    });
    expect(withShare(shares, 'espionage', 100)).toEqual({
      welfare: 0,
      espionage: 100,
      culture: 0,
      training: 0,
    });
  });

  it('leaves a locked line its share and takes from the rest', () => {
    const full = { welfare: 14, espionage: 0, culture: 71, training: 15 };
    expect(withShare(full, 'espionage', 10, new Set(['culture']))).toEqual({
      welfare: 9,
      espionage: 10,
      culture: 71,
      training: 10,
    });
    expect(withShare(full, 'culture', 80, new Set(['culture']))).toBe(full);
  });

  it('stops where the lines that are not locked have nothing more to give', () => {
    const locked = new Set(['culture', 'training'] as const);
    expect(withShare({ ...shares, training: 25 }, 'welfare', 90, locked)).toEqual({
      welfare: 45,
      espionage: 0,
      culture: 30,
      training: 25,
    });
    expect(withShare(shares, 'culture', 101).culture).toBe(100);
    expect(withShare(shares, 'culture', -1).culture).toBe(0);
  });

  it('keeps what a locked treasury gets, the other lines giving and taking the difference', () => {
    const locked = new Set(['income'] as const);
    expect(withShare(shares, 'culture', 45, locked)).toEqual({
      welfare: 10,
      espionage: 5,
      culture: 45,
      training: 0,
    });
    expect(withShare(shares, 'culture', 0, locked)).toEqual({
      welfare: 40,
      espionage: 20,
      culture: 0,
      training: 0,
    });
    expect(withShare(shares, 'culture', 100, locked).culture).toBe(60);
    // Nobody is left to take what the culture would give up.
    const alone = { ...NO_SHARES, culture: 30 };
    expect(withShare(alone, 'culture', 20, locked)).toEqual(alone);
  });

  it('keeps every locked percent whatever the lines were', () => {
    const lines = ['welfare', 'espionage', 'income'] as const;
    for (let welfare = 0; welfare <= 100; welfare += 9) {
      for (let espionage = 0; welfare + espionage <= 100; espionage += 7) {
        const from = {
          ...NO_SHARES,
          welfare,
          espionage,
          training: (100 - welfare - espionage) >> 1,
        };
        for (const line of lines) {
          for (const percent of [0, 1, 33, 99, 100]) {
            const next = withShare(from, 'culture', percent, new Set([line]));
            expect(areShares(next)).toBe(true);
            if (line === 'income') expect(unshared(next)).toBe(unshared(from));
            else expect(next[line]).toBe(from[line]);
          }
        }
      }
    }
  });

  it('comes to 100 in whole percents whatever the lines were', () => {
    for (let welfare = 0; welfare <= 100; welfare += 7) {
      for (let espionage = 0; welfare + espionage <= 100; espionage += 3) {
        const full = { ...NO_SHARES, welfare, espionage, culture: 100 - welfare - espionage };
        for (const percent of [0, 1, 33, 50, 99, 100]) {
          const next = withShare(full, 'culture', percent);
          expect(areShares(next)).toBe(true);
          if (percent > full.culture) {
            expect(next.welfare + next.espionage + next.culture).toBe(100);
          }
        }
      }
    }
  });
});

describe('areShares', () => {
  it('takes whole percents from 0, 100 in all at most', () => {
    expect(areShares(NO_SHARES)).toBe(true);
    expect(areShares({ welfare: 50, espionage: 0, culture: 50, training: 0 })).toBe(true);
  });

  it.each([
    undefined,
    null,
    50,
    {},
    { welfare: 1, espionage: 1 },
    { ...NO_SHARES, welfare: -1 },
    { ...NO_SHARES, culture: 2.5 },
    { ...NO_SHARES, culture: Number.NaN },
    { ...NO_SHARES, espionage: '5' },
    { ...NO_SHARES, espionage: 101 },
    { welfare: 50, espionage: 1, culture: 50, training: 0 },
  ])('refuses %o', (value) => {
    expect(areShares(value)).toBe(false);
  });
});

describe('setShares', () => {
  it("sets the player's shares and leaves the other countries theirs", () => {
    const set = setShares(start, shares);

    expect(set.countries.FRA).toEqual({ ...start.countries.FRA, shares });
    expect(set.countries.DEU).toBe(start.countries.DEU);
  });

  it('leaves the state as it is for the shares already set', () => {
    expect(setShares(start, { ...NO_SHARES })).toBe(start);
  });

  it('refuses shares above 100 in all', () => {
    expect(() => setShares(start, { welfare: 50, espionage: 1, culture: 50, training: 0 })).toThrow(
      RangeError,
    );
  });
});

describe('shareFor and welfarePart', () => {
  it('turn a part of all a country collects into a share of what its army leaves, and back', () => {
    const plain = budget(start, world, 'FRA');
    const share = shareFor(plain, 20);
    const spent = budget(
      setShares(start, { ...NO_SHARES, welfare: Math.round(share) }),
      world,
      'FRA',
    );

    expect(share).toBeCloseTo((20 * plain.collected) / plain.disposable);
    expect(share).toBeGreaterThan(20);
    expect(welfarePart(spent)).toBeCloseTo(
      (Math.round(share) * plain.disposable) / plain.collected,
    );
  });

  it('take all of what is less than the part, and the part itself where nothing is left', () => {
    expect(shareFor({ collected: 100, disposable: 10 }, 20)).toBe(100);
    expect(shareFor({ collected: 100, disposable: -10 }, 20)).toBe(20);
    expect(welfarePart({ collected: 0, welfare: 0 })).toBe(0);
  });
});
