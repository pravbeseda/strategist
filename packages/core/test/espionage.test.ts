import { describe, expect, it, vi } from 'vitest';

import {
  assumedGarrison,
  borderRegions,
  endTurn,
  espionageBudget,
  knownGarrison,
  outspies,
  setEspionage,
} from '../src/index.ts';
import type { CountryId, GameState } from '../src/index.ts';
import { france, frugalGame, funds, rhine as world } from './worlds.ts';

// Trade has tests of its own in `trade.test.ts`; without it the coins here stay round.
vi.mock('../src/trade.ts', async (original) => ({
  ...(await original<object>()),
  tradeBetween: () => 0,
  tradePartners: () => [],
}));

const start = frugalGame(world, 'FRA', 7);

/** The state with what each of `paid` paid a border as the last turn ended. */
const paying = (state: GameState, paid: Readonly<Record<CountryId, number>>): GameState => ({
  ...state,
  countries: Object.fromEntries(
    Object.entries(state.countries).map(([country, values]) => [
      country,
      { ...values, espionagePaid: paid[country] ?? values.espionagePaid },
    ]),
  ),
});

describe('borderRegions', () => {
  it('lists each foreign region next to one of the country once, in the order of the map', () => {
    expect(borderRegions(start, world, 'FRA')).toEqual(['saarland', 'baden', 'basel']);
    expect(borderRegions(start, world, 'CHE')).toEqual(['alsace', 'baden']);
  });

  it('follows the regions that change hands', () => {
    const captured = { ownership: { ...start.ownership, saarland: 'FRA' } };

    expect(borderRegions(captured, world, 'FRA')).toEqual(['baden', 'basel']);
    expect(borderRegions(captured, world, 'DEU')).toEqual(['alsace', 'saarland', 'basel']);
  });

  it('lists none for a country without regions', () => {
    expect(borderRegions(start, world, 'ITA')).toEqual([]);
  });
});

describe('espionageBudget', () => {
  it('pays the sum for every border while the income covers it', () => {
    // France's 4,200,000 coins of taxes less 130,000 of upkeep, over Saarland, Baden and Basel.
    expect(espionageBudget(start, world, 'FRA', 100_000)).toEqual({
      borders: 3,
      limit: 1_356_666,
      sum: 100_000,
      total: 300_000,
    });
  });

  it('pays every border the same whole coins less when the income falls short', () => {
    expect(espionageBudget(start, world, 'FRA', 2_000_000)).toEqual({
      borders: 3,
      limit: 1_356_666,
      sum: 1_356_666,
      total: 4_069_998,
    });
  });

  it('pays nothing from an income below 0', () => {
    // Basel's 200,000 people pay 200,000 coins for 24,000 soldiers who cost 240,000.
    expect(espionageBudget(start, world, 'CHE', 1_000)).toEqual({
      borders: 2,
      limit: 0,
      sum: 0,
      total: 0,
    });
  });

  it('pays nothing for a country without borders', () => {
    const alone = { ...start, ownership: { ...start.ownership, saarland: 'FRA', baden: 'FRA' } };
    const world0 = { ...alone, ownership: { ...alone.ownership, basel: 'FRA' } };

    expect(espionageBudget(world0, world, 'FRA', 1_000)).toMatchObject({ borders: 0, total: 0 });
  });
});

describe('outspies', () => {
  it('lets the country that paid more for a border see, and neither for equal sums', () => {
    const state = paying(start, { FRA: 2, DEU: 1, CHE: 1 });

    expect(outspies(state, 'FRA', 'DEU')).toBe(true);
    expect(outspies(state, 'DEU', 'FRA')).toBe(false);
    expect(outspies(state, 'DEU', 'CHE')).toBe(false);
    expect(outspies(state, 'CHE', 'DEU')).toBe(false);
  });

  it('shows nothing to countries that paid nothing', () => {
    expect(outspies(start, 'FRA', 'DEU')).toBe(false);
  });
});

describe('setEspionage', () => {
  it("sets the player's sum for a border and leaves the other countries theirs", () => {
    const set = setEspionage(start, 100_000);

    expect(set.countries.FRA).toEqual({ ...start.countries.FRA, espionage: 100_000 });
    expect(set.countries.DEU).toBe(start.countries.DEU);
  });

  it('leaves the state as it is for the sum already set', () => {
    expect(setEspionage(start, 0)).toBe(start);
  });

  it.each([-1, 0.5, NaN, Infinity])('refuses a sum of %s', (sum) => {
    expect(() => setEspionage(start, sum)).toThrow(RangeError);
  });
});

describe('espionageBudget of a country of ill repute', () => {
  it('pays a border at most what the income left after the sanctions covers', () => {
    const france = start.countries.FRA;
    if (!france) throw new Error('France has a state');
    const infamous = {
      ...start,
      countries: { ...start.countries, FRA: { ...france, reputation: -50 } },
    };

    // France's taxes are 4,200,000 and its soldiers cost 130,000, over three borders.
    expect(espionageBudget(start, world, 'FRA', 0).limit).toBe(Math.floor(4_070_000 / 3));
    expect(espionageBudget(infamous, world, 'FRA', 0).limit).toBe(Math.floor(1_970_000 / 3));
  });
});

describe('espionage in endTurn', () => {
  const play = (state: GameState): GameState => endTurn(state, world).state;

  it('has paid nothing in a new game', () => {
    expect(start.countries.FRA).toEqual(funds(4_070_000));
  });

  it("takes the player's sum for every border from the income and keeps it as paid", () => {
    const next = play(setEspionage(start, 100_000));

    expect(next.countries.FRA).toMatchObject({
      treasury: 2 * 4_070_000 - 300_000,
      espionage: 100_000,
      espionagePaid: 100_000,
    });
  });

  it('pays the borders the country has once the battles are over', () => {
    // 20,000 of Alsace's 30,000 take Saarland from its 8,000, worth 15,000 on German land, 5,000 of
    // them left there, of whom Saarland's 1,000 partisans take 666: Baden and Basel are left to
    // watch.
    const armed = { ...start, army: { ...start.army, alsace: 30_000 } };
    const ordered = { ...armed, orders: [{ from: 'alsace', to: 'saarland', size: 20_000 }] };

    const next = play(setEspionage(ordered, 100_000));

    expect(borderRegions(next, world, 'FRA')).toEqual(['baden', 'basel']);
    expect(next.countries.FRA?.treasury).toBe(
      4_070_000 + (5_200_000 - 1_000 - (10_000 + 3_000 + 4_334) * 10) - 200_000,
    );
  });

  it('pays what the income covers, and nothing from an income below 0', () => {
    const next = play(setEspionage(start, 2_000_000));

    expect(next.countries.FRA).toMatchObject({
      treasury: 4_070_000 + 2,
      espionage: 2_000_000,
      espionagePaid: 1_356_666,
    });
    expect(next.countries.CHE).toMatchObject({ treasury: 0, espionagePaid: 0 });
  });

  it('gives the country that paid more a sighting of each border region, dated by the turn that begins', () => {
    const next = play(setEspionage(start, 100_000));

    // Germany starts at 11,400 coins a border, and Switzerland's 4,000 unpaid soldiers deserted.
    expect(next.intel.FRA).toEqual({
      saarland: { turn: 2, soldiers: 8_000 },
      baden: { turn: 2, soldiers: 30_000 },
      basel: { turn: 2, soldiers: 20_000 },
    });
  });

  it('gives every country the sightings of its own spies, and none to one that paid the least', () => {
    const next = play(setEspionage(start, 100_000));

    // Germany's 11,400 coins a border see Switzerland, which pays nothing, and not France.
    expect(next.intel.DEU).toEqual({ basel: { turn: 2, soldiers: 20_000 } });
    expect(next.intel.CHE).toBeUndefined();
  });

  it('shows the garrison of the turn as it stands, and as a dated sighting afterwards', () => {
    const seen = play(setEspionage(start, 100_000));
    const blind = play(setEspionage(seen, 0));

    expect(knownGarrison(seen, 'baden')).toEqual({ soldiers: 30_000 });
    expect(knownGarrison(blind, 'baden')).toEqual({ soldiers: 30_000, turn: 2 });
  });

  it('shows neither side anything for equal sums', () => {
    const next = play(setEspionage(start, 11_400));

    expect(next.countries.DEU?.espionagePaid).toBe(11_400);
    expect(next.intel.FRA).toEqual({ basel: { turn: 2, soldiers: 20_000 } });
    expect(next.intel.DEU).toEqual({ basel: { turn: 2, soldiers: 20_000 } });
  });

  it('shows nothing of a region away from the border', () => {
    const game = frugalGame(france, 'DEU', 7);

    const next = endTurn(setEspionage(game, 1_000_000), france).state;

    expect(Object.keys(next.intel.DEU ?? {})).toEqual(['normandy', 'alsace']);
  });

  it("replaces a battle's sighting with the spies'", () => {
    const fought = { ...start, intel: { FRA: { baden: { turn: 1, soldiers: 1 } } } };

    expect(play(setEspionage(fought, 100_000)).intel.FRA?.baden).toEqual({
      turn: 2,
      soldiers: 30_000,
    });
  });
});

describe('assumedGarrison', () => {
  const state: GameState = {
    ...start,
    turn: 9,
    intel: { DEU: { alsace: { turn: 2, soldiers: 77 } } },
  };

  it("is the garrison of a country's own region as it stands", () => {
    expect(assumedGarrison(state, 'DEU', 'baden')).toBe(30_000);
  });

  it('is its sighting of a foreign region, however old', () => {
    expect(assumedGarrison(state, 'DEU', 'alsace')).toBe(77);
  });

  it("is 0.4 % of the region's people where it has no sighting of its own", () => {
    // Lorraine's 2,300,000 people, and Alsace's 1,900,000 for a Switzerland that never saw it.
    expect(assumedGarrison(state, 'DEU', 'lorraine')).toBe(9_200);
    expect(assumedGarrison(state, 'CHE', 'alsace')).toBe(7_600);
  });
});
