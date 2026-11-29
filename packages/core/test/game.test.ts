import { describe, expect, it } from 'vitest';

import {
  ANNUAL_GROWTH,
  cancelOrder,
  endTurn,
  giveOrder,
  loadWorld,
  newGame,
  orderTargets,
  TURNS_PER_YEAR,
} from '../src/index.ts';
import type { GameState } from '../src/index.ts';

const world = loadWorld(
  {
    regions: [
      { id: 'brittany', names: { en: 'Brittany', ru: 'Бретань' } },
      { id: 'normandy', names: { en: 'Normandy', ru: 'Нормандия' } },
      { id: 'corsica', names: { en: 'Corsica', ru: 'Корсика' } },
      { id: 'bavaria', names: { en: 'Bavaria', ru: 'Бавария' } },
    ],
    neighbours: {
      brittany: ['normandy'],
      normandy: ['brittany', 'bavaria'],
      corsica: [],
      bavaria: ['normandy'],
    },
  },
  {
    countries: [
      { id: 'FRA', names: { en: 'France', ru: 'Франция' }, color: '#3a6ea5' },
      { id: 'DEU', names: { en: 'Germany', ru: 'Германия' }, color: '#c9a227' },
    ],
    ownership: { brittany: 'FRA', normandy: 'FRA', corsica: 'FRA', bavaria: 'DEU' },
    population: { brittany: 3_400_000, normandy: 3_300_000, corsica: 340_000, bavaria: 13_100_000 },
    army: { brittany: 13_600, normandy: 0, corsica: 1_400, bavaria: 52_400 },
  },
);

const turns = (state: GameState, count: number): GameState =>
  Array.from({ length: count }).reduce<GameState>((next) => endTurn(next), state);

describe('newGame', () => {
  it("starts at turn 1 with the player's country, the scenario's people and armies, no orders", () => {
    expect(newGame(world, 'DEU')).toEqual({
      turn: 1,
      country: 'DEU',
      population: {
        brittany: 3_400_000,
        normandy: 3_300_000,
        corsica: 340_000,
        bavaria: 13_100_000,
      },
      army: { brittany: 13_600, normandy: 0, corsica: 1_400, bavaria: 52_400 },
      orders: [],
    });
  });
});

describe('endTurn', () => {
  it('moves the game one turn on and grows every region by the same rate', () => {
    const next = endTurn(newGame(world, 'FRA'));
    const { brittany = 0, bavaria = 0 } = next.population;

    expect(next.turn).toBe(2);
    expect(next.country).toBe('FRA');
    expect(brittany).toBeGreaterThan(3_400_000);
    expect(bavaria / 13_100_000).toBeCloseTo(brittany / 3_400_000, 12);
  });

  it('grows a region by the annual rate over a year of turns', () => {
    const year = turns(newGame(world, 'FRA'), TURNS_PER_YEAR);

    expect(year.turn).toBe(1 + TURNS_PER_YEAR);
    expect(year.population.bavaria).toBeCloseTo(13_100_000 * (1 + ANNUAL_GROWTH), 6);
  });

  it('leaves the state it was given unchanged', () => {
    const start = newGame(world, 'FRA');

    endTurn(start);

    expect(start).toEqual(newGame(world, 'FRA'));
  });

  it('brings every detachment to its target and clears the orders', () => {
    const ordered = giveOrder(newGame(world, 'FRA'), world, {
      from: 'brittany',
      to: 'normandy',
      size: 5_000,
    });

    const next = endTurn(ordered);

    expect(next.army).toEqual({
      brittany: 8_600,
      normandy: 5_000,
      corsica: 1_400,
      bavaria: 52_400,
    });
    expect(next.orders).toEqual([]);
  });

  it('keeps the state plain data that survives JSON', () => {
    const ordered = giveOrder(newGame(world, 'FRA'), world, {
      from: 'brittany',
      to: 'normandy',
      size: 1,
    });
    const state = turns(ordered, 7);

    expect(JSON.parse(JSON.stringify(state))).toEqual(state);
  });
});

describe('orderTargets', () => {
  const start = newGame(world, 'FRA');

  it("lists the player's own regions next to a region of theirs with soldiers in it", () => {
    expect(orderTargets(start, world, 'brittany')).toEqual(['normandy']);
  });

  it('lists none from an empty garrison, an island, or a foreign region', () => {
    expect(orderTargets(start, world, 'normandy')).toEqual([]);
    expect(orderTargets(start, world, 'corsica')).toEqual([]);
    expect(orderTargets(start, world, 'bavaria')).toEqual([]);
  });
});

describe('giveOrder', () => {
  const start = newGame(world, 'FRA');
  const order = { from: 'brittany', to: 'normandy', size: 6_800 };

  it('takes the detachment from the garrison at once and sends it on the march', () => {
    const next = giveOrder(start, world, order);

    expect(next.army.brittany).toBe(6_800);
    expect(next.orders).toEqual([order]);
    expect(start.army.brittany).toBe(13_600);
  });

  it('merges a detachment into the one already marching to the same target', () => {
    const next = giveOrder(giveOrder(start, world, order), world, { ...order, size: 100 });

    expect(next.army.brittany).toBe(6_700);
    expect(next.orders).toEqual([{ ...order, size: 6_900 }]);
  });

  it.each([
    ['a foreign target', { from: 'normandy', to: 'bavaria', size: 1 }],
    ['a region that is not a neighbour', { from: 'brittany', to: 'corsica', size: 1 }],
    ['a foreign region to march from', { from: 'bavaria', to: 'normandy', size: 1 }],
    ['no soldiers', { ...order, size: 0 }],
    ['more soldiers than the garrison', { ...order, size: 13_601 }],
    ['a fraction of a soldier', { ...order, size: 1.5 }],
  ])('refuses an order with %s', (_, refused) => {
    expect(() => giveOrder(start, world, refused)).toThrow(RangeError);
  });
});

describe('cancelOrder', () => {
  it('returns the detachment to its garrison', () => {
    const start = newGame(world, 'FRA');
    const ordered = giveOrder(start, world, { from: 'brittany', to: 'normandy', size: 6_800 });

    expect(cancelOrder(ordered, 'brittany', 'normandy')).toEqual(start);
    expect(cancelOrder(start, 'brittany', 'normandy')).toEqual(start);
  });
});
