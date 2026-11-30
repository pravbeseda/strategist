import { describe, expect, it } from 'vitest';

import {
  ANNUAL_GROWTH,
  availableSoldiers,
  cancelOrder,
  endTurn,
  giveOrder,
  loadWorld,
  newGame,
  orderedOut,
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
      { id: 'alsace', names: { en: 'Alsace', ru: 'Эльзас' } },
    ],
    neighbours: {
      brittany: ['normandy'],
      normandy: ['brittany', 'bavaria'],
      corsica: [],
      bavaria: ['normandy', 'alsace'],
      alsace: ['bavaria'],
    },
  },
  {
    countries: [
      { id: 'FRA', names: { en: 'France', ru: 'Франция' }, color: '#3a6ea5' },
      { id: 'DEU', names: { en: 'Germany', ru: 'Германия' }, color: '#c9a227' },
    ],
    ownership: {
      brittany: 'FRA',
      normandy: 'FRA',
      corsica: 'FRA',
      bavaria: 'DEU',
      alsace: 'FRA',
    },
    population: {
      brittany: 3_400_000,
      normandy: 3_300_000,
      corsica: 340_000,
      bavaria: 13_100_000,
      alsace: 1_900_000,
    },
    army: { brittany: 13_600, normandy: 0, corsica: 1_400, bavaria: 52_400, alsace: 30_000 },
  },
);

const turns = (state: GameState, count: number): GameState =>
  Array.from({ length: count }).reduce<GameState>((next) => endTurn(next), state);

describe('newGame', () => {
  it("starts at turn 1 with the player's country and the scenario's map, people and armies", () => {
    expect(newGame(world, 'DEU')).toEqual({
      turn: 1,
      country: 'DEU',
      ownership: {
        brittany: 'FRA',
        normandy: 'FRA',
        corsica: 'FRA',
        bavaria: 'DEU',
        alsace: 'FRA',
      },
      population: {
        brittany: 3_400_000,
        normandy: 3_300_000,
        corsica: 340_000,
        bavaria: 13_100_000,
        alsace: 1_900_000,
      },
      army: { brittany: 13_600, normandy: 0, corsica: 1_400, bavaria: 52_400, alsace: 30_000 },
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
      alsace: 30_000,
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

describe('battles in endTurn', () => {
  /** France with `normandy` soldiers in Normandy, next to Bavaria's 52,400. */
  const armed = (normandy: number): GameState => {
    const start = newGame(world, 'FRA');
    return { ...start, army: { ...start.army, normandy } };
  };
  const attack = (state: GameState, from: string, size: number): GameState =>
    giveOrder(state, world, { from, to: 'bavaria', size });

  it('captures a region with more attackers than defenders, the survivors its garrison', () => {
    const next = endTurn(attack(armed(60_000), 'normandy', 60_000));

    expect(next.ownership.bavaria).toBe('FRA');
    expect(next.army.bavaria).toBe(7_600);
    expect(next.army.normandy).toBe(0);
    expect(next.population.bavaria).toBe(endTurn(armed(0)).population.bavaria);
  });

  it('leaves the defenders the difference when the attackers are fewer', () => {
    const next = endTurn(attack(armed(20_000), 'normandy', 20_000));

    expect(next.ownership.bavaria).toBe('DEU');
    expect(next.army.bavaria).toBe(32_400);
  });

  it('leaves a region with its owner, empty, after a tie', () => {
    const next = endTurn(attack(armed(52_400), 'normandy', 52_400));

    expect(next.ownership.bavaria).toBe('DEU');
    expect(next.army.bavaria).toBe(0);
  });

  it('lets a second attack fight what the first left', () => {
    const next = endTurn(attack(attack(armed(30_000), 'normandy', 30_000), 'alsace', 30_000));

    expect(next.ownership.bavaria).toBe('FRA');
    expect(next.army.bavaria).toBe(7_600);
  });

  it('turns an attack on a region an earlier order captured into a reinforcement', () => {
    const next = endTurn(attack(attack(armed(60_000), 'normandy', 60_000), 'alsace', 30_000));

    expect(next.ownership.bavaria).toBe('FRA');
    expect(next.army.bavaria).toBe(37_600);
    expect(next.army.alsace).toBe(0);
  });

  it('lets a captured region send orders from the next turn', () => {
    const next = endTurn(attack(armed(60_000), 'normandy', 60_000));

    expect(orderTargets(next, world, 'bavaria')).toEqual(['normandy', 'alsace']);
  });
});

describe('orderTargets', () => {
  const start = newGame(world, 'FRA');

  it("lists every neighbour of a region of the player's with soldiers in it, foreign ones too", () => {
    expect(orderTargets(start, world, 'brittany')).toEqual(['normandy']);
    expect(orderTargets(start, world, 'alsace')).toEqual(['bavaria']);
  });

  it('lists none from an empty garrison, an island, or a foreign region', () => {
    expect(orderTargets(start, world, 'normandy')).toEqual([]);
    expect(orderTargets(start, world, 'corsica')).toEqual([]);
    expect(orderTargets(start, world, 'bavaria')).toEqual([]);
  });

  it('lists none once the whole garrison is ordered out', () => {
    const ordered = giveOrder(start, world, { from: 'brittany', to: 'normandy', size: 13_600 });

    expect(orderTargets(ordered, world, 'brittany')).toEqual([]);
  });
});

describe('orderedOut and availableSoldiers', () => {
  it("counts the soldiers of a region's orders", () => {
    const start = newGame(world, 'FRA');
    const ordered = giveOrder(start, world, { from: 'brittany', to: 'normandy', size: 6_800 });

    expect(orderedOut(ordered, 'brittany')).toBe(6_800);
    expect(orderedOut(ordered, 'normandy')).toBe(0);
  });

  it('leaves the rest of the garrison available for further orders', () => {
    const start = newGame(world, 'FRA');
    const ordered = giveOrder(start, world, { from: 'brittany', to: 'normandy', size: 6_800 });

    expect(availableSoldiers(ordered, 'brittany')).toBe(6_800);
    expect(availableSoldiers(ordered, 'normandy')).toBe(0);
  });
});

describe('giveOrder', () => {
  const start = newGame(world, 'FRA');
  const order = { from: 'brittany', to: 'normandy', size: 6_800 };

  it('keeps the detachment in its garrison until the turn ends', () => {
    const next = giveOrder(start, world, order);

    expect(next.army.brittany).toBe(13_600);
    expect(next.orders).toEqual([order]);
  });

  it('merges a detachment into the order on the same route, in its place in the queue', () => {
    const attack = { from: 'alsace', to: 'bavaria', size: 1_000 };
    const queued = giveOrder(giveOrder(start, world, order), world, attack);

    const next = giveOrder(queued, world, { ...order, size: 100 });

    expect(next.army.brittany).toBe(13_600);
    expect(next.orders).toEqual([{ ...order, size: 6_900 }, attack]);
  });

  it('refuses more soldiers than the garrison less its orders', () => {
    const ordered = giveOrder(start, world, order);

    expect(() => giveOrder(ordered, world, { ...order, size: 6_801 })).toThrow(RangeError);
  });

  it.each([
    ['a region that is not a neighbour', { from: 'brittany', to: 'corsica', size: 1 }],
    ['a foreign region beyond the neighbours', { from: 'brittany', to: 'bavaria', size: 1 }],
    ['a foreign region to march from', { from: 'bavaria', to: 'normandy', size: 1 }],
    ['no soldiers', { ...order, size: 0 }],
    ['more soldiers than the garrison', { ...order, size: 13_601 }],
    ['a fraction of a soldier', { ...order, size: 1.5 }],
  ])('refuses an order with %s', (_, refused) => {
    expect(() => giveOrder(start, world, refused)).toThrow(RangeError);
  });
});

describe('cancelOrder', () => {
  it('drops the order', () => {
    const start = newGame(world, 'FRA');
    const ordered = giveOrder(start, world, { from: 'brittany', to: 'normandy', size: 6_800 });

    expect(cancelOrder(ordered, 'brittany', 'normandy')).toEqual(start);
    expect(cancelOrder(start, 'brittany', 'normandy')).toEqual(start);
  });
});
