import { describe, expect, it } from 'vitest';

import { AI_TRADE_CAUTION, AI_TRADE_FLOOR } from '../src/ai.ts';
import {
  aiDeclarations,
  budget,
  endTurn,
  giveOrder,
  TRADE_BORDER_SHARE,
  TRADE_PEACE_GROWTH,
  TRADE_RATE,
  tradePartners,
  tradeShares,
  WAR_CHANCE,
} from '../src/index.ts';
import type { GameState, Relation } from '../src/index.ts';
import { depth, france, frugalGame, funds, loaded, rhine, seeing, standing } from './worlds.ts';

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

/** What the trade with `other` brings `one`. */
const brings = (state: GameState, one: string, other: string, world = france) =>
  tradePartners(state, world, one).find(({ country }) => country === other)?.coins;

describe('the trade of two neighbours', () => {
  it('gives both countries the same whole coins, a part of the root of the product of their peoples', () => {
    expect(brings(start, 'FRA', 'DEU')).toBe(162_329);
    expect(brings(start, 'DEU', 'FRA')).toBe(brings(start, 'FRA', 'DEU'));
  });

  it('grows with each turn of peace, up to twice as much', () => {
    const after = (turns: number) => brings({ ...start, turn: 1 + turns }, 'FRA', 'DEU');

    expect(after(1)).toBe(whole(1 + TRADE_PEACE_GROWTH));
    expect(after(50)).toBe(whole(1.5));
    expect(after(100)).toBe(whole(2));
    expect(after(500)).toBe(whole(2));
  });

  it('grows anew from the peace after a war', () => {
    expect(brings(related({ peaceSince: 81 }, 91), 'FRA', 'DEU')).toBe(whole(1.1));
  });

  it('doubles between friends, and stops between hostile countries', () => {
    expect(brings(related({ sharedEnemy: 40 }), 'FRA', 'DEU')).toBe(whole(2));
    expect(brings(related({ grievance: 49 }), 'FRA', 'DEU')).toBe(whole(1));
    expect(brings(related({ grievance: 50 }), 'FRA', 'DEU')).toBe(0);
  });

  it('stops for as long as the two are at war', () => {
    const wars: GameState['wars'] = [{ sides: ['DEU', 'FRA'], calmSince: 2 }];

    expect(brings({ ...related({ sharedEnemy: 40 }), wars }, 'FRA', 'DEU')).toBe(0);
  });
});

describe('tradePartners', () => {
  const onTheRhine = frugalGame(rhine, 'FRA', 7);
  /** What France's 4,200,000 people and Switzerland's 200,000 make of theirs. */
  const swiss = Math.round(TRADE_RATE * Math.sqrt(4_200_000 * 200_000));

  it('lists every country once, from the one that brings the most', () => {
    expect(tradePartners(onTheRhine, rhine, 'FRA')).toEqual([
      { country: 'DEU', coins: Math.round(TRADE_RATE * Math.sqrt(4_200_000 * 3_800_000)) },
      { country: 'CHE', coins: swiss },
    ]);
  });

  it('follows the people, the welfare and the relations as they change', () => {
    const before = brings(onTheRhine, 'FRA', 'DEU', rhine) ?? 0;
    const people = { ...onTheRhine.population, baden: 5_600_000 };
    const poor = { ...onTheRhine.countries, DEU: { ...funds(0), welfare: 10 } };

    expect(brings({ ...onTheRhine, population: people }, 'FRA', 'DEU', rhine)).toBeGreaterThan(
      before,
    );
    expect(brings({ ...onTheRhine, countries: poor }, 'FRA', 'DEU', rhine)).toBeLessThan(before);
    expect(brings(onTheRhine, 'FRA', 'DEU', rhine)).toBe(before);
  });

  it('keeps a hostile neighbour, which brings nothing', () => {
    const hostile = { ...onTheRhine, relations: [standing('DEU', 'FRA', -50)] };

    expect(tradePartners(hostile, rhine, 'FRA')).toEqual([
      { country: 'CHE', coins: swiss },
      { country: 'DEU', coins: 0 },
    ]);
  });

  it('gives none to a country without a region', () => {
    expect(tradePartners(onTheRhine, rhine, 'ITA')).toEqual([]);
  });

  /** A chain of countries from Alsace on: France, Germany, Switzerland and Italy; Iceland apart. */
  const chain: GameState = {
    ...frugalGame(depth, 'FRA', 7),
    ownership: {
      alsace: 'FRA',
      baden: 'DEU',
      palatinate: 'CHE',
      swabia: 'CHE',
      franconia: 'ITA',
      heligoland: 'ISL',
    },
  };
  const nextDoor = (state: GameState, other: string) =>
    TRADE_RATE * Math.sqrt(1_900_000 * (state.population[other] ?? 0));
  const all = (state: GameState) =>
    Object.fromEntries(
      tradePartners(state, depth, 'FRA').map(({ country, coins }) => [country, coins]),
    );

  it('halves the trade with each border on the way beyond the first, and leaves out a country no way leads to', () => {
    const behind = TRADE_RATE * Math.sqrt(1_900_000 * 2_500_000);

    expect(all(chain)).toEqual({
      DEU: Math.round(nextDoor(chain, 'baden')),
      CHE: Math.round(behind * TRADE_BORDER_SHARE),
      ITA: Math.round(nextDoor(chain, 'franconia') * TRADE_BORDER_SHARE ** 2),
    });
  });

  it('goes by the shortest way', () => {
    const shorter = { ...chain, ownership: { ...chain.ownership, swabia: 'DEU' } };

    expect(all(shorter)['ITA']).toBe(Math.round(nextDoor(chain, 'franconia') * TRADE_BORDER_SHARE));
  });

  it('passes through a hostile country, which itself brings nothing', () => {
    const hostile = { ...chain, relations: [standing('DEU', 'FRA', -50)] };

    expect(all(hostile)).toEqual({ ...all(chain), DEU: 0 });
  });
});

describe('tradeShares', () => {
  it('gives the part of the taxes and the trade of a country that each partner brings', () => {
    const { taxes, trade } = budget(start, france, 'FRA');

    expect([...tradeShares(start, france, 'FRA')]).toEqual([['DEU', 162_329 / (taxes + trade)]]);
  });

  it('gives none to a country without a region', () => {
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
  /** Germany, its treasury empty, finds a target in Lorraine; each country has the people given. */
  const chance = (people: Readonly<Record<string, number>> = {}): number | undefined => {
    const open = frugalGame(rhine, 'FRA', 7);
    const state = {
      ...open,
      army: { ...open.army, lorraine: 1_000 },
      population: { ...open.population, ...people },
      countries: { ...open.countries, DEU: funds(0) },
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
