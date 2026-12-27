import { describe, expect, it, vi } from 'vitest';

import {
  assumedGarrison,
  borderRegions,
  budget,
  captureEspionage,
  countryTotals,
  endTurn,
  ESPIONAGE_PACE,
  espionageAfter,
  heldEspionage,
  knownGarrison,
  NO_SHARES,
  outspied,
  setShares,
  spiesABorder,
  SPY_PRICE,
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

/** The state with the spies of each country at the level `levels` gives it. */
const spiesAt = (state: GameState, levels: Readonly<Record<CountryId, number>>): GameState => ({
  ...state,
  countries: Object.fromEntries(
    Object.entries(state.countries).map(([country, values]) => [
      country,
      { ...values, espionage: levels[country] ?? values.espionage },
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

describe('the level of the spies', () => {
  it('is held by the coins of a turn, a point for each SPY_PRICE', () => {
    expect(heldEspionage(100 * SPY_PRICE)).toBe(100);
    expect(heldEspionage(0)).toBe(0);
  });

  it('goes ESPIONAGE_PACE of the way to the one its coins hold, up or down', () => {
    expect(espionageAfter(0, 100 * SPY_PRICE)).toBeCloseTo(100 * ESPIONAGE_PACE);
    expect(espionageAfter(60, 60 * SPY_PRICE)).toBeCloseTo(60);
    expect(espionageAfter(60, 0)).toBeCloseTo(60 * (1 - ESPIONAGE_PACE));
  });

  it('is split evenly between the borders, nothing without one', () => {
    const state = spiesAt(start, { FRA: 30, CHE: 30 });
    const alone = { ...start.ownership, saarland: 'FRA', baden: 'FRA', basel: 'FRA' };

    expect(spiesABorder(state, world, 'FRA')).toBe(10);
    expect(spiesABorder(state, world, 'CHE')).toBe(15);
    expect(spiesABorder({ ...state, ownership: alone }, world, 'FRA')).toBe(0);
  });
});

describe('captureEspionage', () => {
  it('takes the share of the people of the region from the level, whoever held it', () => {
    // Saarland's 1,000,000 people join France's 4,200,000.
    const state = spiesAt(start, { FRA: 52, DEU: 500 });

    expect(captureEspionage(state, 'saarland', 'FRA')).toBeCloseTo(-10);
  });

  it('is 0 for a region the country holds', () => {
    expect(captureEspionage(spiesAt(start, { FRA: 52 }), 'alsace', 'FRA')).toBe(0);
  });
});

describe('outspied', () => {
  it('holds the countries with a lower level a border, and neither of two at equal ones', () => {
    // France and Germany have three borders, Switzerland two.
    const state = spiesAt(start, { FRA: 12, DEU: 9, CHE: 6 });

    expect(outspied(state, world, 'FRA').has('DEU')).toBe(true);
    expect(outspied(state, world, 'DEU').has('FRA')).toBe(false);
    expect(outspied(state, world, 'DEU').has('CHE')).toBe(false);
    expect(outspied(state, world, 'CHE').has('DEU')).toBe(false);
  });

  it('follows the borders at once', () => {
    // With Saarland France watches two borders in place of three, and Germany still three.
    const state = spiesAt(start, { FRA: 10, DEU: 12 });
    const ownership = { ...start.ownership, saarland: 'FRA' };

    expect(outspied(state, world, 'DEU').has('FRA')).toBe(true);
    expect(outspied({ ...state, ownership }, world, 'FRA').has('DEU')).toBe(true);
  });

  it('leaves out a country with no common border, however few its spies', () => {
    // Without Alsace France borders Germany alone, whose two borders with it and Basel are far apart.
    const ownership = { ...start.ownership, alsace: 'DEU' };
    const state = { ...spiesAt(start, { FRA: 100 }), ownership };

    expect([...outspied(state, world, 'FRA')]).toEqual(['DEU']);
  });

  it('holds none for a country without spies', () => {
    expect(outspied(start, world, 'FRA').has('DEU')).toBe(false);
  });
});

describe('espionage in endTurn', () => {
  const play = (state: GameState): GameState => endTurn(state, world).state;

  it('has no spies in a new game', () => {
    expect(start.countries.FRA).toEqual(funds(4_070_000));
  });

  it("takes the player's share from the budget and raises the level by it", () => {
    const next = play(spying(start, 10));

    // A tenth of France's 4,200,000 coins of taxes less 130,000 of upkeep.
    expect(next.countries.FRA).toMatchObject({
      treasury: 2 * 4_070_000 - 407_000,
      shares: { welfare: 0, espionage: 10, culture: 0, training: 0 },
    });
    expect(next.countries.FRA?.espionage).toBeCloseTo(espionageAfter(0, 407_000));
  });

  it('wears the level of a country that spends nothing on it', () => {
    const next = play(spiesAt(start, { FRA: 80 }));

    expect(next.countries.FRA?.espionage).toBeCloseTo(80 * (1 - ESPIONAGE_PACE));
  });

  it('thins the level by the people of a region it takes, and leaves it to one that loses it', () => {
    // 20,000 of Alsace's 30,000 take Saarland from its 8,000.
    const armed = spiesAt(
      { ...start, army: { ...start.army, alsace: 30_000 } },
      { FRA: 80, DEU: 40 },
    );
    const next = play({ ...armed, orders: [{ from: 'alsace', to: 'saarland', size: 20_000 }] });
    const people = countryTotals(next, 'FRA').population;
    const kept = 1 - (next.population.saarland ?? 0) / people;
    const german = budget(next, world, 'DEU').disposable / 100;

    expect(next.ownership.saarland).toBe('FRA');
    expect(next.countries.FRA?.espionage).toBeCloseTo(80 * kept * (1 - ESPIONAGE_PACE), 1);
    expect(next.countries.DEU?.espionage).toBeCloseTo(espionageAfter(40, german), 1);
  });

  it('builds nothing where the army leaves nothing', () => {
    // Basel's 200,000 people pay 200,000 coins for 24,000 soldiers who cost 240,000.
    const next = play(start);

    expect(next.countries.CHE?.shares.espionage).toBe(1);
    expect(next.countries.CHE).toMatchObject({ treasury: 0, espionage: 0 });
  });

  it('gives the country with more spies a border a sighting of each border region, dated by the turn that begins', () => {
    const next = play(spying(start, 10));

    // Germany starts with a hundredth of its budget, and Switzerland's 4,000 unpaid soldiers deserted.
    expect(next.intel.FRA).toEqual({
      saarland: { turn: 2, soldiers: 8_000 },
      baden: { turn: 2, soldiers: 30_000 },
      basel: { turn: 2, soldiers: 20_000 },
    });
  });

  it('gives every country the sightings of its own spies, and none to one with the fewest', () => {
    const next = play(spying(start, 10));

    // Germany's hundredth of its budget sees Switzerland, which pays nothing, and not France.
    expect(next.intel.DEU).toEqual({ basel: { turn: 2, soldiers: 20_000 } });
    expect(next.intel.CHE).toBeUndefined();
  });

  it('shows the garrison of the turn as it stands, and as a dated sighting afterwards', () => {
    const seen = play(spying(start, 10));
    const blind = play(spiesAt(spying(seen, 0), { FRA: 0 }));

    expect(knownGarrison(seen, 'baden')).toEqual({ soldiers: 30_000 });
    expect(knownGarrison(blind, 'baden')).toEqual({ soldiers: 30_000, turn: 2 });
  });

  it('shows neither side anything at equal levels', () => {
    // 78,000 French soldiers leave as much as Germany's 38,000 do, and a hundredth of it pays three
    // borders of either.
    const even = { ...start, army: { ...start.army, alsace: 75_000 } };
    const next = play(spying(even, 1));

    expect(next.countries.FRA?.espionage).toBeGreaterThan(0);
    expect(next.countries.DEU?.espionage).toBe(next.countries.FRA?.espionage);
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
