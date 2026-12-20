import { describe, expect, it } from 'vitest';

import { isOwnLand } from '../src/culture.ts';
import {
  budget,
  cultureSpending,
  endTurn,
  largestNation,
  MAX_CULTURE_SHARE,
  NATION_START_POINTS,
  nationShares,
  newGame,
  setCulture,
} from '../src/index.ts';
import type { GameState } from '../src/index.ts';
import { france as world, funds } from './worlds.ts';

const start = newGame(world, 'FRA', 7);
/** The start with Germany having spent `culture` percent of its income on culture the turn before. */
const spending = (culture: number): GameState => ({
  ...start,
  countries: { ...start.countries, DEU: { ...funds(0), culture } },
});

describe('the nations of a new game', () => {
  it("hold each region's first owner's nation alone, at the start points", () => {
    expect(NATION_START_POINTS).toBe(4);
    expect(start.nations).toEqual({
      brittany: { FRA: 4 },
      normandy: { FRA: 4 },
      corsica: { FRA: 4 },
      bavaria: { DEU: 4 },
      alsace: { FRA: 4 },
    });
    expect(start.countries.FRA?.culture).toBe(0);
  });
});

describe('largestNation and nationShares', () => {
  const mixed = (points: Record<string, number>) => ({ nations: { normandy: points } });

  it('find the nation with the most points and each share of the people, largest first', () => {
    const state = mixed({ DEU: 1, FRA: 3 });

    expect(largestNation(state, 'normandy')).toBe('FRA');
    expect(nationShares(state, 'normandy')).toEqual([
      { nation: 'FRA', share: 0.75 },
      { nation: 'DEU', share: 0.25 },
    ]);
  });

  it('take the first by id among equals, and know no nation of a region without points', () => {
    expect(largestNation(mixed({ FRA: 2, DEU: 2 }), 'normandy')).toBe('DEU');
    expect(nationShares(mixed({ FRA: 2, DEU: 2 }), 'normandy').map(({ nation }) => nation)).toEqual(
      ['DEU', 'FRA'],
    );
    expect(largestNation(mixed({}), 'normandy')).toBeUndefined();
    expect(largestNation(mixed({}), 'brittany')).toBeUndefined();
    expect(nationShares(mixed({}), 'normandy')).toEqual([]);
  });
});

describe('isOwnLand', () => {
  it('is true of the country of the largest nation alone, whoever held the region first', () => {
    const state = { nations: { normandy: { DEU: 3, FRA: 2, CHE: 2 } } };

    expect(isOwnLand(start, 'normandy', 'FRA')).toBe(true);
    expect(isOwnLand(start, 'normandy', 'DEU')).toBe(false);
    expect(isOwnLand(state, 'normandy', 'DEU')).toBe(true);
    expect(isOwnLand(state, 'normandy', 'FRA')).toBe(false);
  });

  it('is true of the first country by id among equals, and of none without points', () => {
    const state = { nations: { normandy: { FRA: 2, DEU: 2 } } };

    expect(isOwnLand(state, 'normandy', 'DEU')).toBe(true);
    expect(isOwnLand(state, 'normandy', 'FRA')).toBe(false);
    expect(isOwnLand({ nations: {} }, 'normandy', 'FRA')).toBe(false);
  });
});

describe('setCulture', () => {
  it("sets the whole percent of the player's income spent on culture", () => {
    expect(MAX_CULTURE_SHARE).toBe(100);
    expect(setCulture(start, 35).countries.FRA?.culture).toBe(35);
    expect(setCulture(start, 100).countries.FRA?.culture).toBe(100);
    expect(setCulture(start, 0)).toBe(start);
  });

  it('refuses a share that is not a whole percent from 0 to 100', () => {
    for (const share of [-1, 101, 2.5, Number.NaN]) {
      expect(() => setCulture(start, share)).toThrow(RangeError);
    }
  });
});

describe('cultureSpending', () => {
  it('takes the share of an income above 0, and nothing from one of 0 or below', () => {
    expect(cultureSpending(8_490_000, 50)).toBe(4_245_000);
    expect(cultureSpending(8_490_000, 0)).toBe(0);
    expect(cultureSpending(-450_000, 50)).toBe(0);
  });
});

describe('culture as a turn ends', () => {
  it("adds the coins spent a person to the country's regions and those next to them", () => {
    const income = budget(start, world, 'FRA').income;
    const turn = endTurn(setCulture(start, 50), world);
    const flow = cultureSpending(income, 50) / 8_940_000;

    expect(turn.state.countries.FRA?.treasury).toBe(income + income - cultureSpending(income, 50));
    expect(turn.state.countries.FRA?.culture).toBe(50);
    expect(turn.state.nations.brittany).toEqual({ FRA: 4 + flow });
    expect(turn.state.nations.corsica).toEqual({ FRA: 4 + flow });
    expect(turn.state.nations.bavaria?.FRA).toBeCloseTo(flow, 12);
  });

  it('lets the AI spend on its regions and the borders next to them, and no further', () => {
    const { nations, countries } = endTurn(spending(60), world).state;
    const german = nations.normandy?.DEU ?? 0;

    expect(countries.DEU?.culture).toBeGreaterThanOrEqual(40);
    expect(german).toBeGreaterThan(0.3);
    expect(nations.alsace).toEqual({ FRA: 4, DEU: german });
    expect(nations.bavaria).toEqual({ DEU: 4 + german });
    expect(nations.brittany).toEqual({ FRA: 4 });
    expect(nations.corsica).toEqual({ FRA: 4 });
  });

  it('adds nothing from a share of 0, or an income of 0 or below', () => {
    const broke = {
      ...setCulture(start, 50),
      army: { ...start.army, corsica: 1_000_000 },
    };
    const french = (state: GameState) =>
      Object.values(endTurn(state, world).state.nations).map((nations) => nations.FRA ?? 0);

    expect(french(broke)).toEqual(Object.values(start.nations).map(({ FRA }) => FRA ?? 0));
    expect(french(start)).toEqual(french(broke));
  });

  it("lists each region whose largest nation the turn's culture changed", () => {
    const close = { ...start, nations: { ...start.nations, normandy: { FRA: 4, DEU: 3.95 } } };
    const turn = endTurn({ ...close, countries: spending(60).countries }, world);

    expect(largestNation(turn.state, 'normandy')).toBe('DEU');
    expect(turn.shifts).toEqual([{ region: 'normandy', nation: 'DEU', previous: 'FRA' }]);
    expect(endTurn(start, world).shifts).toEqual([]);
  });
});
