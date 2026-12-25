import { describe, expect, it, vi } from 'vitest';

import {
  assumedGarrison,
  borderRegions,
  endTurn,
  knownGarrison,
  NO_SHARES,
  outspies,
  paidABorder,
  setShares,
} from '../src/index.ts';
import type { CountryId, GameState } from '../src/index.ts';
import { france, frugalGame, funds, rhine as world } from './worlds.ts';

// Trade has tests of its own in `trade.test.ts`; without it the coins here stay round.
vi.mock('../src/trade.ts', async (original) => ({
  ...(await original<object>()),
  tradePartners: () => [],
}));

const start = frugalGame(world, 'FRA', 7);

/** The state with the player spending `espionage` percent of their budget on spies alone. */
const spying = (state: GameState, espionage: number): GameState =>
  setShares(state, { ...NO_SHARES, espionage });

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

describe('paidABorder', () => {
  it('splits the coins evenly between the borders, in whole coins', () => {
    expect(paidABorder(start, world, 'FRA', 300_000)).toBe(100_000);
    expect(paidABorder(start, world, 'FRA', 299_999.5)).toBe(99_999);
    expect(paidABorder(start, world, 'FRA', 0)).toBe(0);
  });

  it('pays nothing for a country without borders', () => {
    const ownership = { ...start.ownership, saarland: 'FRA', baden: 'FRA', basel: 'FRA' };

    expect(paidABorder({ ownership }, world, 'FRA', 1_000)).toBe(0);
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

describe('espionage in endTurn', () => {
  const play = (state: GameState): GameState => endTurn(state, world).state;

  it('has paid nothing in a new game', () => {
    expect(start.countries.FRA).toEqual(funds(4_070_000));
  });

  it("takes the player's share from the budget and splits it between the borders", () => {
    const next = play(spying(start, 10));

    // A tenth of France's 4,200,000 coins of taxes less 130,000 of upkeep.
    expect(next.countries.FRA).toMatchObject({
      treasury: 2 * 4_070_000 - 407_000,
      shares: { welfare: 0, espionage: 10, culture: 0, training: 0 },
      espionagePaid: 135_666,
    });
  });

  it('pays the borders the country has once the battles are over', () => {
    // 20,000 of Alsace's 30,000 take Saarland from its 8,000, worth 15,000 on German land, 5,000 of
    // them left there, of whom Saarland's 1,000 partisans take 666: Baden and Basel are left to
    // watch.
    const armed = { ...start, army: { ...start.army, alsace: 30_000 } };
    const ordered = { ...armed, orders: [{ from: 'alsace', to: 'saarland', size: 20_000 }] };
    const left = 5_200_000 - 1_000 - (10_000 + 3_000 + 4_334) * 10;

    const next = play(spying(ordered, 10));

    expect(borderRegions(next, world, 'FRA')).toEqual(['baden', 'basel']);
    expect(next.countries.FRA?.espionagePaid).toBe(Math.floor(left / 10 / 2));
    expect(next.countries.FRA?.treasury).toBeCloseTo(4_070_000 + left * 0.9);
  });

  it('pays nothing where the army leaves nothing', () => {
    // Basel's 200,000 people pay 200,000 coins for 24,000 soldiers who cost 240,000.
    const next = play(start);

    expect(next.countries.CHE?.shares.espionage).toBe(1);
    expect(next.countries.CHE).toMatchObject({ treasury: 0, espionagePaid: 0 });
  });

  it('gives the country that paid more a sighting of each border region, dated by the turn that begins', () => {
    const next = play(spying(start, 10));

    // Germany starts at 11,400 coins a border, and Switzerland's 4,000 unpaid soldiers deserted.
    expect(next.intel.FRA).toEqual({
      saarland: { turn: 2, soldiers: 8_000 },
      baden: { turn: 2, soldiers: 30_000 },
      basel: { turn: 2, soldiers: 20_000 },
    });
  });

  it('gives every country the sightings of its own spies, and none to one that paid the least', () => {
    const next = play(spying(start, 10));

    // Germany's 11,400 coins a border see Switzerland, which pays nothing, and not France.
    expect(next.intel.DEU).toEqual({ basel: { turn: 2, soldiers: 20_000 } });
    expect(next.intel.CHE).toBeUndefined();
  });

  it('shows the garrison of the turn as it stands, and as a dated sighting afterwards', () => {
    const seen = play(spying(start, 10));
    const blind = play(spying(seen, 0));

    expect(knownGarrison(seen, 'baden')).toEqual({ soldiers: 30_000 });
    expect(knownGarrison(blind, 'baden')).toEqual({ soldiers: 30_000, turn: 2 });
  });

  it('shows neither side anything for equal sums', () => {
    // 78,000 French soldiers leave as much as Germany's 38,000 do, and a hundredth of it pays three
    // borders of either.
    const even = { ...start, army: { ...start.army, alsace: 75_000 } };
    const next = play(spying(even, 1));

    expect(next.countries.FRA?.espionagePaid).toBe(11_400);
    expect(next.countries.DEU?.espionagePaid).toBe(11_400);
    expect(next.intel.FRA).toEqual({ basel: { turn: 2, soldiers: 20_000 } });
    expect(next.intel.DEU).toEqual({ basel: { turn: 2, soldiers: 20_000 } });
  });

  it('shows nothing of a region away from the border', () => {
    const game = frugalGame(france, 'DEU', 7);

    const next = endTurn(spying(game, 50), france).state;

    expect(Object.keys(next.intel.DEU ?? {})).toEqual(['normandy', 'alsace']);
  });

  it("replaces a battle's sighting with the spies'", () => {
    const fought = { ...start, intel: { FRA: { baden: { turn: 1, soldiers: 1 } } } };

    expect(play(spying(fought, 10)).intel.FRA?.baden).toEqual({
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
