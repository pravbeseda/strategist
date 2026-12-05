import { describe, expect, it } from 'vitest';

import { WAR_CHANCE } from '../src/game.ts';
import { aiDeclarations, aiOrders, aiRecruits, giveOrder, newGame } from '../src/index.ts';
import type { GameState, RegionId } from '../src/index.ts';
import { draw } from '../src/random.ts';
import { depth, rhine } from './worlds.ts';

/** France on the Rhine at war with Germany, with `army` changed. */
function atWar(army: Readonly<Record<RegionId, number>> = {}): GameState {
  const start = newGame(rhine, 'FRA', 7);
  return {
    ...start,
    wars: [{ sides: ['DEU', 'FRA'], calmSince: 1 }],
    army: { ...start.army, ...army },
  };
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
  const atWar: GameState = { ...start, wars: [{ sides: ['DEU', 'FRA'], calmSince: 1 }] };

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
      aiRecruits({ ...start, wars: [{ sides: ['DEU', 'FRA'], calmSince: 1 }] }, depth, 'DEU'),
    ).toEqual({ baden: 6_689 });
  });

  it('recruits nothing without a region next to the player', () => {
    const state = atWar();
    const swiss: GameState = {
      ...state,
      wars: [{ sides: ['CHE', 'FRA'], calmSince: 1 }],
      countries: { ...state.countries, CHE: { treasury: 1e9 } },
    };
    const cutOff = { ...swiss, ownership: { ...swiss.ownership, alsace: 'DEU' } };

    expect(aiRecruits(swiss, rhine, 'CHE')).toEqual({ basel: 2_000 });
    expect(aiRecruits(cutOff, rhine, 'CHE')).toEqual({});
  });
});

describe('aiDeclarations', () => {
  /** France on the Rhine at peace, with `army` changed. */
  const atPeace = (army: Readonly<Record<RegionId, number>>): GameState => {
    const start = newGame(rhine, 'FRA', 7);
    return { ...start, army: { ...start.army, ...army } };
  };
  /** Half of Saarland's 8,000 outnumbers Lorraine's 1,000 twice over. */
  const open = atPeace({ lorraine: 1_000 });
  const seeds = Array.from({ length: 64 }, (_, seed) => seed);

  it('declares war from a country at peace whose attacks find a target, when its draw falls below WAR_CHANCE', () => {
    for (const seed of seeds) {
      const drawn = draw(seed);
      expect(aiDeclarations({ ...open, seed }, rhine)).toEqual({
        countries: drawn.value < WAR_CHANCE ? ['DEU'] : [],
        rolls: [{ country: 'DEU', roll: drawn.value }],
        seed: drawn.seed,
      });
    }
    const declared = seeds.map((seed) => aiDeclarations({ ...open, seed }, rhine).countries);
    expect(declared).toContainEqual(['DEU']);
    expect(declared).toContainEqual([]);
  });

  it('draws nothing for a country whose attacks find no target, or one at war', () => {
    const atWar: GameState = { ...open, wars: [{ sides: ['DEU', 'FRA'], calmSince: 1 }] };

    expect(aiDeclarations(atPeace({}), rhine)).toEqual({ countries: [], rolls: [], seed: 7 });
    expect(aiDeclarations(atWar, rhine)).toEqual({ countries: [], rolls: [], seed: 7 });
  });

  it('draws for each country with a target in the order of their ids', () => {
    // Half of Basel's 24,000 and of Baden's 30,000 both outnumber Alsace's 5,000 twice over.
    const exposed = atPeace({ alsace: 5_000 });

    for (const seed of seeds) {
      const swiss = draw(seed);
      const german = draw(swiss.seed);
      expect(aiDeclarations({ ...exposed, seed }, rhine)).toEqual({
        countries: [
          ...(swiss.value < WAR_CHANCE ? ['CHE'] : []),
          ...(german.value < WAR_CHANCE ? ['DEU'] : []),
        ],
        rolls: [
          { country: 'CHE', roll: swiss.value },
          { country: 'DEU', roll: german.value },
        ],
        seed: german.seed,
      });
    }
  });
});
