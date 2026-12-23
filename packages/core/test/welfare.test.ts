import { describe, expect, it } from 'vitest';

import {
  AVERAGE_WELFARE,
  budget,
  captureWelfare,
  endTurn,
  giveOrder,
  heldWelfare,
  HOLDING_SHARE_MOST,
  holdingShare,
  MAX_WELFARE_SHARE,
  newGame,
  setMission,
  setWelfareShare,
  taxPerPerson,
  tradePartners,
  TRADE_RATE,
  welfareAfter,
} from '../src/index.ts';
import type { CountryId, CountryState, GameState } from '../src/index.ts';
import { welfareChange } from '../src/welfare.ts';
import { france as world, funds } from './worlds.ts';

const start = newGame(world, 'FRA', 7);
/** The start with the values of France and Germany changed. */
const valued = (FRA: Partial<CountryState>, DEU: Partial<CountryState> = {}): GameState => ({
  ...start,
  countries: { FRA: { ...funds(0), ...FRA }, DEU: { ...funds(0), ...DEU } },
});
const welfareOf = (state: GameState, country: CountryId) => state.countries[country]?.welfare ?? 0;

describe('the welfare of a new game', () => {
  it("is the scenario's, with the share that holds it", () => {
    expect(start.countries.FRA?.welfare).toBe(63);
    expect(start.countries.FRA?.welfareShare).toBe(5);
  });
});

describe('welfareChange', () => {
  it('adds less for the same share the higher the welfare, and takes the wear', () => {
    expect(welfareChange(0, 10, 0)).toBeCloseTo(0.4);
    expect(welfareChange(40, 10, 0)).toBeCloseTo(0.2);
    expect(welfareChange(80, 10, 0)).toBeCloseTo(0);
    expect(welfareChange(90, 10, 0)).toBeCloseTo(-0.05);
    expect(welfareChange(50, 0, 0)).toBeCloseTo(-0.1);
  });

  it('takes a quarter of a point for each enemy', () => {
    expect(welfareChange(80, 10, 1)).toBeCloseTo(-0.25);
    expect(welfareChange(80, 10, 3)).toBeCloseTo(-0.75);
  });
});

describe('welfareAfter', () => {
  it('moves the welfare by the change of a turn, between 1 and 100', () => {
    expect(welfareAfter(40, 10, 0)).toBeCloseTo(40.2);
    expect(welfareAfter(1, 0, 0)).toBe(1);
    expect(welfareAfter(1.1, 0, 2)).toBe(1);
    expect(welfareAfter(100, 50, 0)).toBeCloseTo(99.9);
  });
});

describe('holdingShare and heldWelfare', () => {
  it('give the share that holds a welfare in peace, and the welfare a share holds', () => {
    for (const [welfare, share] of [
      [60, 5],
      [80, 10],
      [90, 20],
    ] as const) {
      expect(holdingShare(welfare)).toBeCloseTo(share);
      expect(heldWelfare(share, 0)).toBeCloseTo(welfare);
    }
  });

  it('hold the share to HOLDING_SHARE_MOST, at the best welfare too', () => {
    expect(HOLDING_SHARE_MOST).toBe(25);
    expect(holdingShare(98)).toBe(25);
    expect(holdingShare(100)).toBe(25);
  });

  it('hold less at war, and nothing but the least with too little', () => {
    expect(heldWelfare(10, 1)).toBeCloseTo(30);
    expect(heldWelfare(10, 2)).toBe(1);
    expect(heldWelfare(0, 0)).toBe(1);
  });
});

describe('taxPerPerson', () => {
  it('is a coin at the average welfare, by the square of the welfare elsewhere', () => {
    expect(taxPerPerson(AVERAGE_WELFARE)).toBe(1);
    expect(taxPerPerson(2 * AVERAGE_WELFARE)).toBe(4);
    expect(taxPerPerson(AVERAGE_WELFARE / 2)).toBe(0.25);
  });
});

describe('setWelfareShare', () => {
  it("sets the whole percent of the player's budget spent on welfare", () => {
    expect(MAX_WELFARE_SHARE).toBe(50);
    expect(setWelfareShare(start, 20).countries.FRA?.welfareShare).toBe(20);
    expect(setWelfareShare(start, 50).countries.FRA?.welfareShare).toBe(50);
    expect(setWelfareShare(start, 5)).toBe(start);
  });

  it('refuses a share that is not a whole percent up to the most', () => {
    for (const share of [-1, 51, 2.5, Number.NaN]) {
      expect(() => setWelfareShare(start, share)).toThrow(RangeError);
    }
  });
});

describe('the budget by welfare', () => {
  it('taxes the people by the welfare of their country', () => {
    expect(budget(valued({ welfare: 31.5 }), world, 'FRA').taxes).toBe(8_940_000 / 4);
    expect(budget(valued({ welfare: 31.5 }), world, 'DEU').taxes).toBe(13_100_000);
  });

  it('trades by the taxes of both countries, the same for the two', () => {
    const state = valued({ welfare: 31.5 }, { welfare: 94.5 });
    const coins = Math.round(TRADE_RATE * Math.sqrt((8_940_000 / 4) * 13_100_000 * 2.25));

    expect(tradePartners(state, world, 'FRA')).toEqual([{ country: 'DEU', coins }]);
    expect(tradePartners(state, world, 'DEU')).toEqual([{ country: 'FRA', coins }]);
  });

  it('spends the share on what the sanctions leave of the taxes and the trade, before the upkeep', () => {
    const state = valued({ welfareShare: 20, reputation: -40 });
    const { taxes, trade, sanctions, welfare, upkeep, income } = budget(state, world, 'FRA');

    expect(welfare).toBeCloseTo((taxes + trade) * 0.6 * 0.2);
    expect(income).toBeCloseTo(taxes + trade - sanctions - welfare - upkeep);
  });

  it('charges a country whose army eats all it earns', () => {
    const armed = { ...valued({ welfareShare: 20 }), army: { ...start.army, normandy: 1_000_000 } };
    const { taxes, trade, welfare, income } = budget(armed, world, 'FRA');

    expect(welfare).toBeCloseTo((taxes + trade) / 5);
    expect(income).toBeLessThan(0);
  });

  it('never takes, with a mission, more than is collected', () => {
    const state = setMission(valued({ welfareShare: MAX_WELFARE_SHARE }), world, 'DEU');

    expect(budget({ ...state, army: {} }, world, 'FRA').income).toBeGreaterThan(0);
  });
});

describe('welfare as a turn ends', () => {
  it('moves by the share spent, in a country at peace', () => {
    const { state } = endTurn(valued({ welfare: 40, welfareShare: 10 }), world);

    expect(welfareOf(state, 'FRA')).toBeCloseTo(40.2);
  });

  it('falls by the enemies, for both sides of a war', () => {
    const war = { sides: ['DEU', 'FRA'], calmSince: 1 } as const;
    const { state } = endTurn(
      {
        ...valued({ welfare: 80, welfareShare: 10 }, { welfare: 80, welfareShare: 10 }),
        wars: [war],
      },
      world,
    );

    expect(welfareOf(state, 'FRA')).toBeCloseTo(79.75);
    expect(welfareOf(state, 'DEU')).toBeCloseTo(79.75);
  });

  it('stays between 1 and 100', () => {
    const low = endTurn(valued({ welfare: 1, welfareShare: 0 }), world).state;
    const high = endTurn(valued({ welfare: 100, welfareShare: 50 }), world).state;

    expect(welfareOf(low, 'FRA')).toBe(1);
    expect(welfareOf(high, 'FRA')).toBeCloseTo(99.9);
  });

  it('takes a region in at the welfare of the country it was taken from', () => {
    const rich = valued({ welfare: 80, welfareShare: 10 }, { welfare: 20 });
    const open = { ...rich, army: { ...rich.army, bavaria: 0 } };
    const { state, battles } = endTurn(
      giveOrder(open, world, { from: 'alsace', to: 'bavaria', size: 30_000 }),
      world,
    );

    expect(battles.map(({ captured }) => captured)).toEqual([true]);
    const mixed = (80 * 8_940_000 + 20 * 13_100_000) / 22_040_000;
    expect(welfareOf(state, 'FRA')).toBeCloseTo(mixed + welfareChange(mixed, 10, 1), 6);
    // Germany lost its last region, and its welfare moves no more.
    expect(welfareOf(state, 'DEU')).toBe(20);
  });

  it('takes a region its partisans won back in as well, and leaves the loser its welfare', () => {
    const occupied: GameState = {
      ...valued({ welfare: 80 }, { welfare: 20 }),
      turn: 3,
      ownership: { ...start.ownership, normandy: 'DEU' },
      army: { ...start.army, normandy: 0 },
      taken: { normandy: 3 },
    };
    const { state, risings } = endTurn(occupied, world);

    expect(risings.map(({ region, captured }) => [region, captured])).toEqual([['normandy', true]]);
    expect(welfareOf(state, 'FRA')).toBeLessThan(60);
    expect(welfareOf(state, 'DEU')).toBeCloseTo(20 + welfareChange(20, 0, 0));
  });
});

describe('captureWelfare', () => {
  it("is what taking a region does to a country's welfare", () => {
    const state = valued({ welfare: 80 }, { welfare: 20 });
    const mixed = (80 * 8_940_000 + 20 * 13_100_000) / 22_040_000;

    expect(captureWelfare(state, 'bavaria', 'FRA')).toBeCloseTo(mixed - 80);
    expect(captureWelfare(state, 'normandy', 'FRA')).toBe(0);
    expect(captureWelfare(state, 'alsace', 'DEU')).toBeGreaterThan(0);
  });
});
