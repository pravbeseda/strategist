import { describe, expect, it } from 'vitest';

import { budget, newGame } from '../src/index.ts';
import { france as world } from './worlds.ts';

describe('budget', () => {
  const start = newGame(world, 'FRA', 7);

  it("taxes the country's people a coin each and pays ten coins a soldier", () => {
    expect(budget(start, 'FRA')).toEqual({
      taxes: 8_940_000,
      upkeep: 450_000,
      income: 8_490_000,
    });
  });

  it('follows the regions that change hands', () => {
    const captured = { ...start, ownership: { ...start.ownership, alsace: 'DEU' } };

    expect(budget(captured, 'DEU')).toEqual({
      taxes: 15_000_000,
      upkeep: 824_000,
      income: 14_176_000,
    });
  });

  it('falls below 0 when the soldiers cost more than the people pay', () => {
    const armed = { ...start, army: { ...start.army, normandy: 1_000_000 } };

    expect(budget(armed, 'FRA').income).toBe(8_940_000 - 10_450_000);
  });

  it('counts nothing for a country without regions', () => {
    expect(budget(start, 'ITA')).toEqual({ taxes: 0, upkeep: 0, income: 0 });
  });
});
