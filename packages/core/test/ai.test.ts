import { describe, expect, it } from 'vitest';

import { aiOrders, aiRecruits, giveOrder, newGame } from '../src/index.ts';
import type { GameState, RegionId } from '../src/index.ts';
import { depth, rhine } from './worlds.ts';

/** France on the Rhine at war with Germany, with `army` changed. */
function atWar(army: Readonly<Record<RegionId, number>> = {}): GameState {
  const start = newGame(rhine, 'FRA', 7);
  return { ...start, wars: [{ country: 'DEU', calmSince: 1 }], army: { ...start.army, ...army } };
}

describe('aiOrders', () => {
  it('sends half of each border garrison at a region of the player it outnumbers twice over', () => {
    expect(aiOrders(atWar({ saarland: 14_000, baden: 50_000 }), rhine, 'DEU')).toEqual([
      { from: 'saarland', to: 'lorraine', size: 7_000 },
      { from: 'baden', to: 'alsace', size: 25_000 },
    ]);
  });

  it('picks the weakest of the regions half the garrison outnumbers twice over', () => {
    expect(aiOrders(atWar({ saarland: 20_000, alsace: 2_000, baden: 0 }), rhine, 'DEU')).toEqual([
      { from: 'saarland', to: 'alsace', size: 10_000 },
    ]);
  });

  it('stays where half the garrison outnumbers no region of the player twice over', () => {
    expect(aiOrders(atWar(), rhine, 'DEU')).toEqual([]);
    expect(aiOrders(atWar({ saarland: 12_000 }), rhine, 'DEU')).toEqual([]);
  });

  it('rounds half up', () => {
    expect(aiOrders(atWar({ saarland: 5, lorraine: 1, baden: 0 }), rhine, 'DEU')).toEqual([
      { from: 'saarland', to: 'lorraine', size: 3 },
    ]);
  });

  it('leaves the regions of other countries alone', () => {
    expect(aiOrders(atWar({ saarland: 0, basel: 0, baden: 50_000 }), rhine, 'DEU')).toEqual([
      { from: 'baden', to: 'alsace', size: 25_000 },
    ]);
  });

  it("sees the whole garrison, the player's orders not taken out of it", () => {
    const ordered = giveOrder(atWar({ saarland: 0, baden: 18_000 }), rhine, {
      from: 'alsace',
      to: 'lorraine',
      size: 9_500,
    });

    expect(aiOrders(ordered, rhine, 'DEU')).toEqual([]);
  });
});

describe('aiOrders behind the front', () => {
  const start = newGame(depth, 'FRA', 7);
  const atWar: GameState = { ...start, wars: [{ country: 'DEU', calmSince: 1 }] };

  it('brings half of each garrison behind the front a step nearer to it, after the attacks', () => {
    expect(aiOrders({ ...atWar, army: { ...atWar.army, baden: 50_000 } }, depth, 'DEU')).toEqual([
      { from: 'baden', to: 'alsace', size: 25_000 },
      { from: 'palatinate', to: 'baden', size: 500 },
      { from: 'swabia', to: 'baden', size: 2 },
      { from: 'franconia', to: 'palatinate', size: 4 },
    ]);
  });

  it('leaves a region with no way to the front, or nobody in it, where it stands', () => {
    const orders = aiOrders({ ...atWar, army: { ...atWar.army, palatinate: 0 } }, depth, 'DEU');

    expect(orders.map(({ from }) => from)).not.toContain('heligoland');
    expect(orders.map(({ from }) => from)).not.toContain('palatinate');
  });

  it('keeps the front where it is when it has nobody to attack', () => {
    const orders = aiOrders({ ...atWar, army: { ...atWar.army, baden: 10 } }, depth, 'DEU');

    expect(orders.map(({ from }) => from)).not.toContain('baden');
  });
});

describe('aiRecruits', () => {
  /** France on the Rhine at war with Germany, which holds `treasury` coins. */
  const funded = (treasury: number): GameState => {
    const state = atWar();
    return { ...state, countries: { ...state.countries, DEU: { treasury } } };
  };

  it('spends the treasury on recruits in the regions next to the player, in proportion to their people', () => {
    // Germany's first income, 3,420,000 coins, pays for 3,420 soldiers.
    expect(aiRecruits(atWar(), rhine, 'DEU')).toEqual({ saarland: 900, baden: 2_520 });
  });

  it('rounds each region down, keeping the coins left over', () => {
    expect(aiRecruits(funded(3_421_999), rhine, 'DEU')).toEqual({ saarland: 900, baden: 2_520 });
  });

  it('keeps each region to 1 % of its people', () => {
    expect(aiRecruits(funded(1e9), rhine, 'DEU')).toEqual({ saarland: 10_000, baden: 28_000 });
  });

  it('recruits nothing behind the front', () => {
    const start = newGame(depth, 'FRA', 7);

    expect(
      aiRecruits({ ...start, wars: [{ country: 'DEU', calmSince: 1 }] }, depth, 'DEU'),
    ).toEqual({ baden: 6_689 });
  });

  it('recruits nothing without a region next to the player', () => {
    const state = atWar();
    const swiss = {
      ...state,
      wars: [{ country: 'CHE', calmSince: 1 }],
      countries: { ...state.countries, CHE: { treasury: 1e9 } },
    };
    const cutOff = { ...swiss, ownership: { ...swiss.ownership, alsace: 'DEU' } };

    expect(aiRecruits(swiss, rhine, 'CHE')).toEqual({ basel: 2_000 });
    expect(aiRecruits(cutOff, rhine, 'CHE')).toEqual({});
  });
});
