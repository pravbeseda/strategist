import { describe, expect, it } from 'vitest';

import {
  budget,
  endTurn,
  MISSION_COST,
  missionCost,
  mostShare,
  NO_SHARES,
  setMission,
  setShares,
  tradePartners,
} from '../src/index.ts';
import type { GameState } from '../src/index.ts';
import { france as world, frugalGame, funds } from './worlds.ts';

describe('budget', () => {
  const start = frugalGame(world, 'FRA', 7);
  /** What France and Germany each earn by their trade as the game begins. */
  const TRADE = 162_329;

  it("taxes the country's people a coin each, adds its trade and pays ten coins a soldier", () => {
    expect(budget(start, world, 'FRA')).toEqual({
      taxes: 8_940_000,
      trade: TRADE,
      sanctions: 0,
      collected: 8_940_000 + TRADE,
      mission: 0,
      upkeep: 450_000,
      disposable: 8_490_000 + TRADE,
      welfare: 0,
      espionage: 0,
      culture: 0,
      training: 0,
      income: 8_490_000 + TRADE,
    });
  });

  it('follows the regions that change hands', () => {
    const captured = { ...start, ownership: { ...start.ownership, alsace: 'DEU' } };

    expect(budget(captured, world, 'DEU')).toEqual({
      taxes: 15_000_000,
      trade: 154_143,
      sanctions: 0,
      collected: 15_000_000 + 154_143,
      mission: 0,
      upkeep: 824_000,
      disposable: 14_176_000 + 154_143,
      welfare: 0,
      espionage: 0,
      culture: 0,
      training: 0,
      income: 14_176_000 + 154_143,
    });
  });

  it('counts no trade once no way leads to another country', () => {
    // Corsica, an island with no neighbours, is all that is left of France.
    const ownership = { ...start.ownership, alsace: 'DEU', normandy: 'DEU', brittany: 'DEU' };

    expect(budget({ ...start, ownership }, world, 'FRA').trade).toBe(0);
  });

  it('falls below 0 when the soldiers cost more than the people pay', () => {
    const armed = { ...start, army: { ...start.army, normandy: 1_000_000 } };

    expect(budget(armed, world, 'FRA').income).toBe(8_940_000 + TRADE - 10_450_000);
  });

  it('takes the cost of a mission from what is collected, in whole coins', () => {
    const sent = setMission(start, world, 'DEU');
    const cost = Math.round((8_940_000 + TRADE) * MISSION_COST);

    expect(budget(start, world, 'FRA').mission).toBe(0);
    expect(missionCost(budget(start, world, 'FRA'))).toBe(cost);
    expect(budget(sent, world, 'FRA')).toMatchObject({
      mission: cost,
      income: 8_490_000 + TRADE - cost,
    });
    expect(budget(sent, world, 'DEU').mission).toBe(0);
  });

  it('leaves exactly nothing once the shares come to 100, and no soldier deserts of a broke country', () => {
    // People that pay parts of a coin, as they do once they have grown.
    const grown = { ...start, population: { ...start.population, brittany: 3_404_242.3718 } };
    const broke = { ...grown, countries: { ...grown.countries, FRA: funds(0) } };

    for (let welfare = 0; welfare <= 100; welfare += 3) {
      for (let espionage = 0; welfare + espionage <= 100; espionage += 7) {
        const shares = { ...NO_SHARES, welfare, espionage, culture: 100 - welfare - espionage };
        expect(budget(setShares(broke, shares), world, 'FRA').income).toBe(0);
      }
    }
    const spent = endTurn(
      setShares(broke, { welfare: 6, espionage: 5, culture: 89, training: 0 }),
      world,
    );
    expect(spent.deserters).toBe(0);
  });

  it('takes from the treasury what the shares spend beyond the budget', () => {
    const over = { welfare: 60, espionage: 0, culture: 50, training: 15 };
    const { disposable, welfare, culture, training, income } = budget(
      setShares(start, over),
      world,
      'FRA',
    );

    expect(income).toBeCloseTo(disposable * -0.25);
    expect(disposable - welfare - culture - training).toBeCloseTo(income);
  });

  it('counts nothing for a country without regions', () => {
    expect(budget(start, world, 'ITA')).toEqual({
      taxes: 0,
      trade: 0,
      sanctions: 0,
      collected: 0,
      mission: 0,
      upkeep: 0,
      disposable: 0,
      welfare: 0,
      espionage: 0,
      culture: 0,
      training: 0,
      income: 0,
    });
  });

  describe('of a country of ill repute', () => {
    const reputed = (reputation: number): GameState => ({
      ...start,
      countries: { ...start.countries, FRA: { ...funds(0), reputation } },
    });

    it('withholds from its taxes and its trade the share its reputation is of the worst', () => {
      const sanctions = (8_940_000 + TRADE) * 0.4;

      expect(budget(reputed(-40), world, 'FRA')).toEqual({
        taxes: 8_940_000,
        trade: TRADE,
        sanctions,
        collected: 8_940_000 + TRADE - sanctions,
        mission: 0,
        upkeep: 450_000,
        disposable: 8_940_000 + TRADE - sanctions - 450_000,
        welfare: 0,
        espionage: 0,
        culture: 0,
        training: 0,
        income: 8_940_000 + TRADE - sanctions - 450_000,
      });
    });

    it('withholds all of them at the worst reputation, and its army still costs', () => {
      expect(budget(reputed(-100), world, 'FRA')).toEqual({
        taxes: 8_940_000,
        trade: TRADE,
        sanctions: 8_940_000 + TRADE,
        collected: 0,
        mission: 0,
        upkeep: 450_000,
        disposable: -450_000,
        welfare: 0,
        espionage: 0,
        culture: 0,
        training: 0,
        income: -450_000,
      });
    });

    it('charges a mission for what the sanctions leave, and nothing at the worst reputation', () => {
      const visited = (reputation: number) =>
        budget(setMission(reputed(reputation), world, 'DEU'), world, 'FRA').mission;

      expect(visited(-40)).toBe(Math.round((8_940_000 + TRADE) * 0.6 * MISSION_COST));
      expect(visited(-100)).toBe(0);
    });

    it('withholds no more than it earns at the worst reputation, whatever the people', () => {
      // Taxes the floating point rounds up once multiplied by 100 and divided back.
      const people = 194_582_164.59249598;
      const unarmed: GameState = {
        ...reputed(-100),
        population: { ...start.population, brittany: people, normandy: 0, corsica: 0, alsace: 0 },
        army: { bavaria: start.army['bavaria'] ?? 0 },
      };

      const trade = tradePartners(unarmed, world, 'FRA')[0]?.coins ?? 0;

      expect(budget(unarmed, world, 'FRA')).toEqual({
        taxes: people,
        trade,
        sanctions: people + trade,
        collected: 0,
        mission: 0,
        upkeep: 0,
        disposable: 0,
        welfare: 0,
        espionage: 0,
        culture: 0,
        training: 0,
        income: 0,
      });
    });

    it('leaves a country without soldiers at the worst reputation out of debt for a turn', () => {
      const people = 194_582_164.59249598;
      const unarmed: GameState = {
        ...reputed(-100),
        population: { ...start.population, brittany: people, normandy: 0, corsica: 0, alsace: 0 },
        army: { bavaria: start.army['bavaria'] ?? 0 },
      };

      const { state } = endTurn(unarmed, world);
      expect(state.countries['FRA']?.treasury).toBe(0);
      expect(Object.values(state.army).every(Number.isSafeInteger)).toBe(true);
      expect(Object.values(state.population).every(Number.isFinite)).toBe(true);
    });

    it("leaves another country's taxes as they are", () => {
      expect(budget(reputed(-40), world, 'DEU').sanctions).toBe(0);
    });
  });

  it('takes no taxes from a region that is fought for, whose recruits cost as ever', () => {
    const start = frugalGame(world, 'FRA', 7);
    const calm = budget(start, world, 'FRA');
    const besieged: GameState = {
      ...start,
      wars: [{ sides: ['DEU', 'FRA'], calmSince: 1 }],
      abroad: { normandy: { DEU: 1_000 } },
    };

    expect(budget(besieged, world, 'FRA').taxes).toBe(calm.taxes - 3_300_000);
    expect(budget({ ...besieged, wars: [] }, world, 'FRA').taxes).toBe(calm.taxes);
  });
});

describe('mostShare', () => {
  const shares = { welfare: 40, espionage: 0, culture: 50, training: 0 };

  it('is what the other shares leave of the budget while nothing is saved', () => {
    expect(mostShare(shares, 'espionage', 1_000, 0)).toBe(10);
    expect(mostShare(shares, 'culture', 1_000, 0)).toBe(60);
    expect(mostShare({ ...shares, training: 10 }, 'culture', 1_000, 0)).toBe(50);
  });

  it('goes on as far as the savings pay for the turn, up to a whole budget', () => {
    expect(mostShare(shares, 'espionage', 1_000, 200)).toBe(30);
    expect(mostShare(shares, 'espionage', 1_000, 209)).toBe(30);
    expect(mostShare(shares, 'espionage', 1_000, 5_000)).toBe(100);
  });

  it('is what the line has once the savings pay for no more', () => {
    expect(mostShare({ ...shares, culture: 90 }, 'culture', 1_000, 100)).toBe(90);
    // The army alone takes more than there is.
    expect(mostShare(shares, 'espionage', -1_000, 500)).toBe(0);
  });
});
