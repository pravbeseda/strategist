import { describe, expect, it } from 'vitest';

import {
  AVERAGE_WELFARE,
  budget,
  captureWelfare,
  endTurn,
  giveOrder,
  heldWelfare,
  HOLDING_PART_MOST,
  holdingPart,
  newGame,
  NO_SHARES,
  taxPerPerson,
  tradePartners,
  TRADE_RATE,
  welfareAfter,
  welfarePart,
} from '../src/index.ts';
import type { CountryId, CountryState, GameState } from '../src/index.ts';
import { welfareChange } from '../src/welfare.ts';
import { france as world, funds } from './worlds.ts';

const start = newGame(world, 'FRA', 7);
/** A share of `welfare` percent for welfare alone. */
const spends = (welfare: number) => ({ shares: { ...NO_SHARES, welfare } });
/** The start with the values of France and Germany changed. */
const valued = (FRA: Partial<CountryState>, DEU: Partial<CountryState> = {}): GameState => ({
  ...start,
  countries: { FRA: { ...funds(0), ...FRA }, DEU: { ...funds(0), ...DEU } },
});
const welfareOf = (state: GameState, country: CountryId) => state.countries[country]?.welfare ?? 0;

describe('the welfare of a new game', () => {
  it("is the scenario's, with the share that holds it", () => {
    expect(start.countries.FRA?.welfare).toBe(63);
    // 5.4 % of all it collects, of which its army leaves 95 %.
    expect(start.countries.FRA?.shares).toEqual({
      welfare: 6,
      espionage: 0,
      culture: 0,
      training: 0,
    });
  });
});

describe('welfareChange', () => {
  it('adds less for the same part the higher the welfare, and takes the wear', () => {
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

describe('holdingPart and heldWelfare', () => {
  it('give the part that holds a welfare in peace, and the welfare a part holds', () => {
    for (const [welfare, part] of [
      [60, 5],
      [80, 10],
      [90, 20],
    ] as const) {
      expect(holdingPart(welfare)).toBeCloseTo(part);
      expect(heldWelfare(part, 0)).toBeCloseTo(welfare);
    }
  });

  it('hold the part to HOLDING_PART_MOST, at the best welfare too', () => {
    expect(HOLDING_PART_MOST).toBe(25);
    expect(holdingPart(98)).toBe(25);
    expect(holdingPart(100)).toBe(25);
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

  it('spends the share on what the army leaves of what the sanctions leave', () => {
    const state = valued({ ...spends(20), reputation: -40 });
    const { taxes, trade, collected, upkeep, welfare, income } = budget(state, world, 'FRA');

    expect(collected).toBeCloseTo((taxes + trade) * 0.6);
    expect(welfare).toBeCloseTo((collected - upkeep) * 0.2);
    expect(income).toBeCloseTo((collected - upkeep) * 0.8);
  });

  it('spends nothing in a country whose army eats all it earns', () => {
    const armed = { ...valued(spends(20)), army: { ...start.army, normandy: 1_000_000 } };
    const spent = budget(armed, world, 'FRA');

    expect(spent.welfare).toBe(0);
    expect(spent.income).toBe(spent.disposable);
    expect(spent.income).toBeLessThan(0);
  });
});

describe('welfare as a turn ends', () => {
  /** The percent of all it collects that `country` spends on welfare in `state`. */
  const part = (state: GameState, country: CountryId) => welfarePart(budget(state, world, country));

  it('moves by what is spent of all that is collected, in a country at peace', () => {
    const state = valued({ welfare: 40, ...spends(10) });
    const spent = part(state, 'FRA');

    // The army takes an eighth of what so poor a country collects.
    expect(spent).toBeCloseTo(8.8, 1);
    expect(welfareOf(endTurn(state, world).state, 'FRA')).toBeCloseTo(
      40 + welfareChange(40, spent, 0),
    );
  });

  it('grows less for the same share the more soldiers there are to pay', () => {
    const state = valued({ welfare: 40, ...spends(50) });
    const armed = { ...state, army: { ...state.army, corsica: 200_000 } };

    expect(welfareOf(endTurn(armed, world).state, 'FRA')).toBeLessThan(
      welfareOf(endTurn(state, world).state, 'FRA'),
    );
  });

  it('falls by the enemies, for both sides of a war', () => {
    const war = { sides: ['DEU', 'FRA'], calmSince: 1 } as const;
    const { state } = endTurn(
      {
        ...valued({ welfare: 80, ...spends(10) }, { welfare: 80, ...spends(10) }),
        wars: [war],
      },
      world,
    );

    expect(welfareOf(state, 'FRA')).toBeCloseTo(79.75);
    expect(welfareOf(state, 'DEU')).toBeCloseTo(79.75);
  });

  it('stays between 1 and 100', () => {
    const low = endTurn(valued({ welfare: 1, ...spends(0) }), world).state;
    const high = endTurn(valued({ welfare: 100, ...spends(50) }), world).state;

    expect(welfareOf(low, 'FRA')).toBe(1);
    expect(welfareOf(high, 'FRA')).toBeCloseTo(99.9);
  });

  it('takes a region in at the welfare of the country it was taken from', () => {
    const rich = valued({ welfare: 80, ...spends(10) }, { welfare: 20 });
    const open = { ...rich, army: { ...rich.army, bavaria: 0 } };
    const { state, battles } = endTurn(
      giveOrder(open, world, { from: 'alsace', to: 'bavaria', size: 30_000 }),
      world,
    );

    expect(battles.map(({ captured }) => captured)).toEqual([true]);
    // Bavaria's people, less the 13,100 who rose for Germany in vain.
    const population = { ...open.population, bavaria: 13_086_900 };
    const mixed = (80 * 8_940_000 + 20 * 13_086_900) / 22_026_900;
    const spent = part(
      { ...open, population, ownership: state.ownership, army: state.army },
      'FRA',
    );
    expect(welfareOf(state, 'FRA')).toBeCloseTo(mixed + welfareChange(mixed, spent, 1), 6);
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
