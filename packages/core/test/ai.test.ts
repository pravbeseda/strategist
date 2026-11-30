import { describe, expect, it } from 'vitest';

import { aiOrders, giveOrder, newGame } from '../src/index.ts';
import type { GameState, RegionId } from '../src/index.ts';
import { rhine } from './worlds.ts';

/** France on the Rhine at war with Germany, with `army` changed. */
function atWar(army: Readonly<Record<RegionId, number>> = {}): GameState {
  const start = newGame(rhine, 'FRA', 7);
  return { ...start, wars: ['DEU'], army: { ...start.army, ...army } };
}

describe('aiOrders', () => {
  it('sends half of each border garrison at a region of the player it outnumbers', () => {
    expect(aiOrders(atWar(), rhine, 'DEU')).toEqual([
      { from: 'saarland', to: 'lorraine', size: 4_000 },
      { from: 'baden', to: 'alsace', size: 15_000 },
    ]);
  });

  it('picks the weakest of the regions half the garrison outnumbers', () => {
    expect(aiOrders(atWar({ alsace: 2_000, baden: 0 }), rhine, 'DEU')).toEqual([
      { from: 'saarland', to: 'alsace', size: 4_000 },
    ]);
  });

  it('stays where half the garrison outnumbers no region of the player', () => {
    expect(aiOrders(atWar({ saarland: 6_000, baden: 20_000 }), rhine, 'DEU')).toEqual([]);
  });

  it('rounds half up', () => {
    expect(aiOrders(atWar({ saarland: 7, lorraine: 3, baden: 0 }), rhine, 'DEU')).toEqual([
      { from: 'saarland', to: 'lorraine', size: 4 },
    ]);
  });

  it('leaves the regions of other countries alone', () => {
    expect(aiOrders(atWar({ saarland: 0, basel: 0 }), rhine, 'DEU')).toEqual([
      { from: 'baden', to: 'alsace', size: 15_000 },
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
