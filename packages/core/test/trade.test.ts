import { describe, expect, it } from 'vitest';

import { AI_TRADE_CAUTION, AI_TRADE_FLOOR } from '../src/ai.ts';
import {
  aiDeclarations,
  budget,
  endTurn,
  giveOrder,
  TRADE_PEACE_GROWTH,
  TRADE_RATE,
  tradeBetween,
  tradePartners,
  tradeShares,
  WAR_CHANCE,
} from '../src/index.ts';
import type { GameState, Relation } from '../src/index.ts';
import { france, frugalGame, funds, loaded, rhine, seeing, standing } from './worlds.ts';

/** France's 8,940,000 people beside Germany's 13,100,000, as the game begins. */
const start = frugalGame(france, 'FRA', 7);
const neutral = TRADE_RATE * Math.sqrt(8_940_000 * 13_100_000);
const whole = (times: number) => Math.round(neutral * times);
/** The same with `values` between the two countries, at `turn`. */
const related = (values: Partial<Relation>, turn = 1): GameState => ({
  ...start,
  turn,
  relations: [{ ...standing('DEU', 'FRA', 0), ...values }],
});

describe('tradeBetween', () => {
  it('gives both countries the same whole coins, a part of the root of the product of their peoples', () => {
    expect(tradeBetween(start, 'FRA', 'DEU')).toBe(162_329);
    expect(tradeBetween(start, 'DEU', 'FRA')).toBe(tradeBetween(start, 'FRA', 'DEU'));
  });

  it('grows with each turn of peace, up to twice as much', () => {
    const after = (turns: number) => tradeBetween({ ...start, turn: 1 + turns }, 'FRA', 'DEU');

    expect(after(1)).toBe(whole(1 + TRADE_PEACE_GROWTH));
    expect(after(50)).toBe(whole(1.5));
    expect(after(100)).toBe(whole(2));
    expect(after(500)).toBe(whole(2));
  });

  it('grows anew from the peace after a war', () => {
    expect(tradeBetween(related({ peaceSince: 81 }, 91), 'FRA', 'DEU')).toBe(whole(1.1));
  });

  it('doubles between friends, and stops between hostile countries', () => {
    expect(tradeBetween(related({ sharedEnemy: 40 }), 'FRA', 'DEU')).toBe(whole(2));
    expect(tradeBetween(related({ grievance: 49 }), 'FRA', 'DEU')).toBe(whole(1));
    expect(tradeBetween(related({ grievance: 50 }), 'FRA', 'DEU')).toBe(0);
  });

  it('stops for as long as the two are at war', () => {
    const wars: GameState['wars'] = [{ sides: ['DEU', 'FRA'], calmSince: 2 }];

    expect(tradeBetween({ ...related({ sharedEnemy: 40 }), wars }, 'FRA', 'DEU')).toBe(0);
  });
});

describe('tradePartners', () => {
  const onTheRhine = frugalGame(rhine, 'FRA', 7);

  it('lists every neighbour once, from the one that brings the most', () => {
    expect(tradePartners(onTheRhine, rhine, 'FRA')).toEqual([
      { country: 'DEU', coins: tradeBetween(onTheRhine, 'FRA', 'DEU') },
      { country: 'CHE', coins: tradeBetween(onTheRhine, 'FRA', 'CHE') },
    ]);
  });

  it('keeps a hostile neighbour, which brings nothing', () => {
    const hostile = { ...onTheRhine, relations: [standing('DEU', 'FRA', -50)] };

    expect(tradePartners(hostile, rhine, 'FRA')).toEqual([
      { country: 'CHE', coins: tradeBetween(hostile, 'FRA', 'CHE') },
      { country: 'DEU', coins: 0 },
    ]);
  });

  it('leaves out a country with no border left, and gives none to one without a region', () => {
    const ownership = { ...onTheRhine.ownership, alsace: 'DEU' };

    expect(tradePartners({ ...onTheRhine, ownership }, rhine, 'CHE')).toEqual([
      { country: 'DEU', coins: tradeBetween({ ...onTheRhine, ownership }, 'CHE', 'DEU') },
    ]);
    expect(tradePartners(onTheRhine, rhine, 'ITA')).toEqual([]);
  });
});

describe('tradeShares', () => {
  it('gives the part of the taxes and the trade of a country that each neighbour brings', () => {
    const { taxes, trade } = budget(start, france, 'FRA');

    expect([...tradeShares(start, france, 'FRA')]).toEqual([['DEU', 162_329 / (taxes + trade)]]);
  });

  it('leaves out a country with no common border, and gives none to one without a region', () => {
    // Alsace was France's one border with Switzerland.
    const open = frugalGame(rhine, 'FRA', 7);
    const cut = { ...open, ownership: { ...open.ownership, alsace: 'DEU' } };

    expect([...tradeShares(cut, rhine, 'FRA').keys()]).toEqual(['DEU']);
    expect(tradeShares(start, france, 'ITA').size).toBe(0);
  });

  it('gives a share of 0 where no people are left to trade', () => {
    const empty = { ...start, population: {} };

    expect([...tradeShares(empty, france, 'FRA')]).toEqual([['DEU', 0]]);
  });
});

describe('trade in endTurn', () => {
  it('adds to the treasuries of both countries', () => {
    const { state } = endTurn({ ...start, countries: { FRA: funds(0), DEU: funds(0) } }, france);

    expect(state.countries.FRA?.treasury).toBe(8_940_000 + 162_329 - 450_000);
  });

  it('brings nothing in the turn a battle starts a war between the two', () => {
    const attack = giveOrder(start, france, { from: 'alsace', to: 'bavaria', size: 1 });
    const treasury = start.countries.FRA?.treasury ?? 0;

    expect(endTurn(attack, france).state.countries.FRA?.treasury).toBe(
      treasury + 8_940_000 - 449_990,
    );
  });
});

describe('aiDeclarations beside trade', () => {
  /** Germany finds a target in Lorraine; each country has the people given. */
  const chance = (people: Readonly<Record<string, number>> = {}): number | undefined => {
    const open = frugalGame(rhine, 'FRA', 7);
    const state = {
      ...open,
      army: { ...open.army, lorraine: 1_000 },
      population: { ...open.population, ...people },
    };
    const { rolls } = aiDeclarations(seeing(state, 'DEU'), rhine, loaded(1));
    return rolls.find(({ country, enemy }) => country === 'DEU' && enemy === 'FRA')?.chance;
  };

  it('lowers the chance by AI_TRADE_CAUTION times the share of its earnings the war would cost', () => {
    const share = tradeShares(frugalGame(rhine, 'FRA', 7), rhine, 'DEU').get('FRA') ?? 0;

    expect(share).toBeGreaterThan(0.01);
    expect(chance()).toBeCloseTo(WAR_CHANCE * (1 - AI_TRADE_CAUTION * share), 12);
  });

  it('leaves AI_TRADE_FLOOR of it to a country that lives by the trade', () => {
    const poor = { saarland: 1_000, baden: 1_000, alsace: 5e7, lorraine: 5e7 };

    expect(chance(poor)).toBeCloseTo(WAR_CHANCE * AI_TRADE_FLOOR, 12);
  });
});
