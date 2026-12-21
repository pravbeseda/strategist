import { describe, expect, it } from 'vitest';

import {
  aiRecruits,
  AVERAGE_WELFARE,
  endTurn,
  newGame,
  PARTISAN_TURNS,
  REBELLION_CHANCE,
  rebelsFor,
  uprising,
} from '../src/index.ts';
import type { CountryState, GameState, Turn } from '../src/index.ts';
import { rebellions } from '../src/partisans.ts';
import { Dice } from '../src/random.ts';
import { against, france as world, funds, rhine } from './worlds.ts';

const reputed = (reputation: number, welfare = AVERAGE_WELFARE): CountryState => ({
  ...funds(0),
  reputation,
  welfare,
});

/**
 * Germany's game on turn 3 with no coins anywhere, holding Normandy, whose people are French and
 * rise no more, with `garrison` soldiers, at a worse reputation than France's.
 */
const held = (garrison = 50_000): GameState => {
  const start = newGame(world, 'DEU', 7);
  return {
    ...start,
    turn: 3,
    countries: { FRA: reputed(0), DEU: reputed(-10) },
    ownership: { ...start.ownership, normandy: 'DEU' },
    army: { ...start.army, normandy: garrison },
  };
};

/** The turn `state` ends in from the first seed that makes Normandy rebel. */
const rebelling = (state: GameState): Turn => {
  for (let seed = 0; seed < 1_000; seed++) {
    const turn = endTurn({ ...state, seed }, world);
    if (turn.rebellions.length > 0) return turn;
  }
  throw new Error('no seed makes a region rebel');
};

describe('rebelsFor', () => {
  it('gives the country of the largest nation, next to the region and with a better life', () => {
    expect(rebelsFor(held(), world, 'normandy')).toBe('FRA');
  });

  it("gives none where the holder's nation is the largest", () => {
    const state = held();
    const settled = { ...state, nations: { ...state.nations, normandy: { FRA: 4, DEU: 5 } } };

    expect(rebelsFor(settled, world, 'normandy')).toBeUndefined();
    expect(rebelsFor(state, world, 'bavaria')).toBeUndefined();
  });

  it('gives none where the country of the largest nation holds no region next to it', () => {
    const state = held();
    const far = { ...state, ownership: { ...state.ownership, corsica: 'DEU' } };
    const destroyed = {
      ...state,
      ownership: {
        brittany: 'DEU',
        normandy: 'DEU',
        corsica: 'DEU',
        bavaria: 'DEU',
        alsace: 'DEU',
      },
    };

    expect(rebelsFor(far, world, 'corsica')).toBeUndefined();
    expect(rebelsFor(destroyed, world, 'normandy')).toBeUndefined();
  });

  it("gives none where the country's welfare and reputation add up to no more than the holder's", () => {
    const state = held();
    const between = (fra: CountryState, deu: CountryState) =>
      rebelsFor({ ...state, countries: { FRA: fra, DEU: deu } }, world, 'normandy');

    // At one welfare the reputation decides, and at one reputation the welfare.
    expect(between(reputed(-10), reputed(-10))).toBeUndefined();
    expect(between(reputed(-11), reputed(-10))).toBeUndefined();
    expect(between(reputed(-9), reputed(-10))).toBe('FRA');
    expect(between(reputed(0, 60.5), reputed(0, 60.5))).toBeUndefined();
    expect(between(reputed(0, 60), reputed(0, 60.5))).toBeUndefined();
    expect(between(reputed(0, 60.5), reputed(0, 60))).toBe('FRA');
    // Each outweighs the other.
    expect(between(reputed(0, 60), reputed(-10, 80))).toBeUndefined();
    expect(between(reputed(-10, 80), reputed(0, 60))).toBe('FRA');
    expect(between(reputed(0, 60), reputed(-30, 80))).toBe('FRA');
  });

  it('gives none while the people of the region rise already, or where none would', () => {
    const state = held();
    const few = { ...state, population: { ...state.population, normandy: 999 } };

    expect(rebelsFor({ ...state, taken: { normandy: 1 } }, world, 'normandy')).toBeUndefined();
    expect(rebelsFor(few, world, 'normandy')).toBeUndefined();
  });
});

describe('rebellions', () => {
  it('rolls for each region that may rebel, in the order of the map, and gives the seed after', () => {
    const start = newGame(rhine, 'DEU', 7);
    // Germany holds French Alsace and Swiss Basel; France holds Lorraine, Switzerland Baden.
    const state: GameState = {
      ...start,
      turn: 3,
      countries: { FRA: reputed(0), DEU: reputed(-10), CHE: reputed(0) },
      ownership: { ...start.ownership, alsace: 'DEU', basel: 'DEU', baden: 'CHE' },
      nations: { ...start.nations, baden: { CHE: 4 } },
    };
    const rolls = (seed: number) => {
      const dice = new Dice(seed);
      return { values: [dice.roll(), dice.roll()], after: dice.seed };
    };
    const rebelled = (seed: number) => {
      const dice = new Dice(seed);
      return { rebellions: rebellions(state, rhine, dice), after: dice.seed };
    };
    const seeds = Array.from({ length: 1_000 }, (_, seed) => seed);
    const alsaceAlone = seeds.find((seed) => {
      const [first = 1, second = 1] = rolls(seed).values;
      return first < REBELLION_CHANCE && second >= REBELLION_CHANCE;
    });
    const baselAlone = seeds.find((seed) => {
      const [first = 1, second = 1] = rolls(seed).values;
      return first >= REBELLION_CHANCE && second < REBELLION_CHANCE;
    });
    if (alsaceAlone === undefined || baselAlone === undefined) throw new Error('no such seeds');

    expect(REBELLION_CHANCE).toBe(0.1);
    expect(rebelled(alsaceAlone)).toEqual({
      rebellions: [{ region: 'alsace', country: 'FRA', holder: 'DEU' }],
      after: rolls(alsaceAlone).after,
    });
    expect(rebelled(baselAlone)).toEqual({
      rebellions: [{ region: 'basel', country: 'CHE', holder: 'DEU' }],
      after: rolls(baselAlone).after,
    });
  });

  it('rolls nothing where no region may rebel', () => {
    const dice = new Dice(7);

    expect(rebellions(newGame(world, 'DEU', 7), world, dice)).toEqual([]);
    expect(dice.seed).toBe(7);
  });
});

describe('a region that rebels', () => {
  it('rises for PARTISAN_TURNS turns from the next one', () => {
    let turn = rebelling(held());

    expect(turn.rebellions).toEqual([{ region: 'normandy', country: 'FRA', holder: 'DEU' }]);
    expect(turn.risings).toEqual([]);
    expect(turn.state.taken).toEqual({ normandy: 4 });
    expect(uprising(turn.state, 'normandy')).toMatchObject({
      country: 'FRA',
      turns: PARTISAN_TURNS,
    });
    for (let risings = 0; risings < PARTISAN_TURNS; risings++) {
      const next = endTurn(turn.state, world);
      expect(next.risings).toMatchObject([
        { region: 'normandy', attacker: 'FRA', defender: 'DEU', captured: false },
      ]);
      if (risings < PARTISAN_TURNS - 1) expect(next.rebellions).toEqual([]);
      turn = next;
    }
  });

  it('joins the country it rebels for once its partisans win, without a war or a cost', () => {
    const rebelled = rebelling(held(0));
    const joined = endTurn(rebelled.state, world);

    expect(joined.risings).toMatchObject([{ region: 'normandy', captured: true }]);
    expect(joined.state.ownership['normandy']).toBe('FRA');
    expect(joined.state.taken).toEqual({});
    expect(joined.battles).toEqual([]);
    expect(joined.state.wars).toEqual([]);
    expect(joined.state.relations).toEqual([]);
    expect(joined.state.countries['FRA']?.reputation).toBe(0);
    expect(joined.state.countries['DEU']?.reputation).toBe(-8);
  });

  it('goes on once begun when the reputations change', () => {
    const { state } = rebelling(held());
    const mended = { ...state, countries: { FRA: reputed(-50), DEU: reputed(0) } };

    expect(endTurn(mended, world).risings).toHaveLength(1);
  });

  it('meets the guard the AI recruits before its first fight', () => {
    const start = newGame(world, 'FRA', 7);
    const state = {
      ...start,
      turn: 3,
      countries: { FRA: funds(0), DEU: funds(1e9) },
      ownership: { ...start.ownership, normandy: 'DEU' },
      army: { ...start.army, brittany: 0, normandy: 1_000 },
    };

    expect(aiRecruits(state, world, 'DEU', against())).toEqual({});
    // Normandy's 3,300 partisans are worth 2,200 soldiers at a strength of 1.5.
    expect(aiRecruits({ ...state, taken: { normandy: 3 } }, world, 'DEU', against())).toEqual({
      normandy: 1_200,
    });
  });
});
