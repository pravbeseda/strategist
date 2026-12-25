import { describe, expect, it } from 'vitest';

import {
  aiOrders,
  aiRecruits,
  aiShares,
  aiTraining,
  assumedTraining,
  attackerStrength,
  budget,
  cheapestTraining,
  defenderStrength,
  endTurn,
  fortStrength,
  giveOrder,
  knownTraining,
  NO_SHARES,
  setRecruitment,
  setShares,
  soldierStrength,
  withRecruits,
} from '../src/index.ts';
import type { CountryId, GameState } from '../src/index.ts';
import { france as world, frugalGame, funds, loaded, seeing } from './worlds.ts';

const start = frugalGame(world, 'FRA', 7);

/** The start with the armies of France and Germany trained to these levels. */
const trained = (france: number, germany: number, state: GameState = start): GameState => ({
  ...state,
  countries: {
    FRA: { ...(state.countries.FRA ?? funds(0)), training: france },
    DEU: { ...(state.countries.DEU ?? funds(0)), training: germany },
  },
});
/** The state with Germany's level as France last saw it. */
const looked = (state: GameState, turn: number, level: number): GameState => ({
  ...state,
  seenTraining: { FRA: { DEU: { turn, level } } },
});
const level = (state: GameState, country: CountryId) => state.countries[country]?.training;

describe('knownTraining', () => {
  it('is its own level, one seen this turn, an older sighting with its turn, or nothing', () => {
    const state = { ...trained(30, 60), turn: 9 };

    expect(knownTraining(state, 'FRA')).toEqual({ level: 30 });
    expect(knownTraining(state, 'DEU')).toBeUndefined();
    expect(knownTraining(looked(state, 9, 60), 'DEU')).toEqual({ level: 60 });
    expect(knownTraining(looked(state, 4, 45), 'DEU')).toEqual({ turn: 4, level: 45 });
    expect(knownTraining(looked(state, 9, 60), 'FRA', 'DEU')).toBeUndefined();
  });
});

describe('assumedTraining', () => {
  const state = { ...trained(30, 60), turn: 9 };

  it('is the level seen this turn, a lower one than its own too', () => {
    expect(assumedTraining(looked(state, 9, 10), 'FRA', 'DEU')).toBe(10);
  });

  it('is otherwise no less than its own, nor than it last saw', () => {
    expect(assumedTraining(state, 'FRA', 'DEU')).toBe(30);
    expect(assumedTraining(looked(state, 4, 10), 'FRA', 'DEU')).toBe(30);
    expect(assumedTraining(looked(state, 4, 45), 'FRA', 'DEU')).toBe(45);
  });
});

describe('training in endTurn', () => {
  it('moves the level by what is spent on it for each soldier', () => {
    const state = setShares(trained(20, 40), { ...NO_SHARES, training: 10 });
    const coins = (state.countries.FRA?.treasury ?? 0) / 10;
    const held = (100 * coins) / (coins + 10 * 45_000);
    const { state: next } = endTurn(state, world);

    expect(level(next, 'FRA')).toBeCloseTo(20 + 0.05 * (held - 20), 0);
    expect(level(next, 'FRA')).toBeGreaterThan(20);
  });

  it('wears the level where nothing is spent', () => {
    expect(level(endTurn(trained(20, 40), world).state, 'FRA')).toBe(19);
  });

  it('thins the level by the recruits before the battles, on both sides', () => {
    // France holds 45,000 soldiers, and 5,000 recruits leave its level of 50 at 45.
    const ordered = setRecruitment(trained(50, 0), 'brittany', 5_000);
    expect(level(withRecruits(ordered, ordered.recruits), 'FRA')).toBe(45);

    const armed = { ...ordered, army: { ...ordered.army, normandy: 40_000, corsica: 1_400 } };
    const spread = { ...armed, army: { ...armed.army, alsace: 0, brittany: 3_600 } };
    const state = giveOrder(spread, world, { from: 'normandy', to: 'bavaria', size: 40_000 });
    const [battle] = endTurn(state, world).battles;
    expect(battle).toMatchObject({ attackerTraining: 45, defenderTraining: 0 });
    expect(battle?.attackerStrength).toBeCloseTo(2.8);
  });

  it('counts in the strength of both sides', () => {
    const state = trained(50, 25);

    expect(attackerStrength(state, 'FRA')).toBe(3);
    expect(attackerStrength(state, 'FRA', 0)).toBe(1);
    expect(defenderStrength(state, 'bavaria')).toMatchObject({ training: 2, total: 3.75 });
    expect(defenderStrength(state, 'bavaria', 1, 0)).toMatchObject({ training: 1, total: 2.5 });
  });
});

describe('what a turn shows of a level', () => {
  const attacking = giveOrder(
    { ...trained(50, 25), army: { ...start.army, normandy: 1_000 } },
    world,
    { from: 'normandy', to: 'bavaria', size: 1_000 },
  );

  it('is told by a battle as it was in it, and by the spies as the turn leaves it', () => {
    // Germany pays its spies a little, France nothing and then more.
    const blind = endTurn(attacking, world).state;
    const spying = endTurn(setShares(attacking, { ...NO_SHARES, espionage: 10 }), world).state;

    expect(knownTraining(blind, 'DEU')).toEqual({ turn: 1, level: 25 });
    expect(knownTraining(blind, 'FRA', 'DEU')).toEqual({ level: level(blind, 'FRA') });
    expect(knownTraining(spying, 'DEU')).toEqual({ level: level(spying, 'DEU') });
    expect(knownTraining(spying, 'FRA', 'DEU')).toEqual({ turn: 1, level: 50 });
  });

  it('is kept until a newer look', () => {
    const before = looked({ ...trained(50, 25), turn: 9 }, 4, 12);

    expect(knownTraining(endTurn(before, world).state, 'DEU')).toEqual({ turn: 4, level: 12 });
  });

  it("is the holder's alone in a rebellion", () => {
    const risen: GameState = {
      ...trained(50, 25),
      ownership: { ...start.ownership, normandy: 'DEU' },
      army: { ...start.army, normandy: 100 },
      attitudes: { ...start.attitudes, normandy: { FRA: 100, DEU: 10 } },
      rebelling: { normandy: 'FRA' },
    };
    const { rebelBattles, state } = endTurn(risen, world);
    // Germany's recruits thin its level of 25.
    const training = rebelBattles[0]?.defenderTraining ?? 0;

    expect(training).toBeGreaterThan(15);
    expect(rebelBattles).toMatchObject([{ attackerStrength: 1, attackerTraining: 0 }]);
    expect(rebelBattles[0]?.defenderStrength).toBeCloseTo(
      fortStrength(rebelBattles[0]?.fort ?? 0) * soldierStrength(training),
    );
    expect(knownTraining(state, 'DEU')).toEqual({ turn: 1, level: training });
    expect(knownTraining(state, 'FRA', 'DEU')?.turn).not.toBe(1);
  });
});

describe('the AI and the levels', () => {
  /** Dice that always roll the middle, which strays from no aim. */
  const middle = () => loaded(0.5);

  it('drifts to the training that makes its army the cheapest, in the room it has', () => {
    const state = { ...start, army: { ...start.army, bavaria: 500_000 } };
    const aim = cheapestTraining(budget(state, world, 'DEU'), 500_000, 100);

    expect(aim).toBeGreaterThan(20);
    expect(aiTraining(state, world, 'DEU', 100, middle())).toBe(Math.round(0.2 * aim));
    expect(aiTraining(state, world, 'DEU', 2, middle())).toBeLessThanOrEqual(2);
    expect(aiShares(state, world, 'DEU', middle()).training).toBeGreaterThan(0);
    expect(aiTraining({ ...state, army: {} }, world, 'DEU', 100, middle())).toBe(0);
  });

  it('mans its borders the more strongly the better it takes its neighbour to be trained', () => {
    // Half of Normandy's 80,000 soldiers is worth less than the least garrison, untrained.
    const facing = (state: GameState) => {
      const army = { ...state.army, normandy: 80_000, bavaria: 0 };
      const countries = { ...state.countries, DEU: funds(60_000_000) };
      return aiRecruits(seeing({ ...state, army, countries }, 'DEU'), world, 'DEU', middle());
    };
    const seen = { ...trained(50, 0), seenTraining: { DEU: { FRA: { turn: 1, level: 50 } } } };

    expect(facing(trained(50, 0))).toEqual({ bavaria: 52_400 });
    expect(facing(seen)).toEqual({ bavaria: 60_000 });
  });

  it('spares an army it knows to be better trained', () => {
    const war: GameState = {
      ...trained(0, 0),
      wars: [{ sides: ['DEU', 'FRA'], calmSince: 2 }],
      army: { ...start.army, normandy: 10_000 },
    };
    const sighted = seeing(war, 'DEU');
    const warned = { ...sighted, seenTraining: { DEU: { FRA: { turn: 1, level: 99 } } } };

    expect(aiOrders(sighted, world, 'DEU', middle())).toHaveLength(1);
    expect(aiOrders(warned, world, 'DEU', middle())).toEqual([]);
  });

  it('hires no more for the front than its budget and a tenth of its treasury feed', () => {
    const war: GameState = { ...start, wars: [{ sides: ['DEU', 'FRA'], calmSince: 2 }] };
    // An army that costs all Germany collects but 10,000 coins, beside a treasury of 1,000,000.
    const { collected } = budget(war, world, 'DEU');
    const soldiers = Math.floor((collected - 10_000) / 10);
    const state = {
      ...war,
      army: { ...war.army, bavaria: soldiers },
      countries: { ...war.countries, DEU: funds(1_000_000_000) },
    };
    const poor = { ...state, countries: { ...war.countries, DEU: funds(1_000_000) } };

    expect(aiRecruits(state, world, 'DEU', middle())).toEqual({ bavaria: 131_000 });
    expect(aiRecruits(poor, world, 'DEU', middle())).toEqual({ bavaria: 1_000 });
    const broke = { ...poor, army: { ...war.army, bavaria: soldiers + 20_000 } };
    expect(aiRecruits(broke, world, 'DEU', middle())).toEqual({});
  });
});
