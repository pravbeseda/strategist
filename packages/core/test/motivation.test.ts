import { describe, expect, it } from 'vitest';

import {
  attackerStrength,
  defence,
  defenderStrength,
  endTurn,
  giveOrder,
  HOME_STRENGTH,
  newGame,
  REPUTATION_STRENGTH,
  reputationStrength,
} from '../src/index.ts';
import type { GameState } from '../src/index.ts';
import { france as world, funds } from './worlds.ts';

const start = newGame(world, 'FRA', 7);

/**
 * France and Germany with no coins, so that neither raises a fort or recruits before a battle, at
 * the reputations given.
 */
const reputed = (fra: number, deu: number, state: GameState = start): GameState => ({
  ...state,
  countries: { FRA: { ...funds(0), reputation: fra }, DEU: { ...funds(0), reputation: deu } },
});

/** Germany holding Normandy, whose people are French, with `garrison` soldiers. */
const occupied = (garrison: number): GameState => ({
  ...reputed(0, 0),
  ownership: { ...start.ownership, normandy: 'DEU' },
  army: { ...start.army, normandy: garrison },
});

describe('reputationStrength', () => {
  it('is the share of its strength a soldier keeps, half of it at the worst reputation', () => {
    expect(REPUTATION_STRENGTH).toBe(0.5);
    expect(reputationStrength(0)).toBe(1);
    expect(reputationStrength(-40)).toBe(0.8);
    expect(reputationStrength(-100)).toBe(0.5);
  });
});

describe('defence', () => {
  it("multiplies the fort's strength, own land's, the reputation's and the training's", () => {
    expect(HOME_STRENGTH).toBe(1.25);
    expect(defence(2, true, -40, 50)).toEqual({
      fort: 2.5,
      home: 1.25,
      reputation: 0.8,
      training: 3,
      total: 7.5,
    });
    expect(defence(0, false, 0, 0)).toEqual({
      fort: 1.5,
      home: 1,
      reputation: 1,
      training: 1,
      total: 1.5,
    });
  });
});

describe('defenderStrength', () => {
  it('counts own land where the people like the holder best, whoever held the region first', () => {
    const germans = { ...start.attitudes, normandy: { FRA: 40, DEU: 50 } };

    expect(defenderStrength(start, 'bavaria').total).toBe(1.875);
    expect(defenderStrength(occupied(0), 'normandy')).toEqual(defence(0, false, 0, 0));
    expect(defenderStrength({ ...occupied(0), attitudes: germans }, 'normandy')).toEqual(
      defence(0, true, 0, 0),
    );
    expect(defenderStrength({ ...start, attitudes: germans }, 'normandy')).toEqual(
      defence(0, false, 0, 0),
    );
  });

  it("takes the fort of the region, or the level given, and the holder's reputation", () => {
    const state = { ...reputed(0, -40), forts: { bavaria: 2 } };

    expect(defenderStrength(state, 'bavaria')).toEqual(defence(2, true, -40, 0));
    expect(defenderStrength(state, 'bavaria', 3)).toEqual(defence(3, true, -40, 0));
  });
});

describe('attackerStrength', () => {
  it("is the reputation's share of a soldier's strength", () => {
    expect(attackerStrength(reputed(-40, 0), 'FRA')).toBe(0.8);
    expect(attackerStrength(start, 'DEU')).toBe(1);
  });
});

describe('motivation in battles', () => {
  const attack = (state: GameState, from: string, to: string, size: number) =>
    endTurn(giveOrder(state, world, { from, to, size }), world);

  it('gives a defender off its own land the strength of its fort alone, and none for liberation', () => {
    expect(attack(occupied(1_000), 'brittany', 'normandy', 1_500).battles).toMatchObject([
      { captured: false, attackersLeft: 0, defendersLeft: 0, attackerStrength: 1 },
    ]);
    expect(attack(occupied(1_000), 'brittany', 'normandy', 1_501).battles).toMatchObject([
      { captured: true, attackersLeft: 1, defendersLeft: 0, defenderStrength: 1.5 },
    ]);
  });

  it("gives a conqueror own land's strength where it is liked best, as the turn began", () => {
    // Germany is liked best until the turn's culture, which comes after the battle.
    const state: GameState = {
      ...occupied(1_000),
      countries: {
        FRA: { ...funds(1_000_000), culture: 100 },
        DEU: funds(0),
      },
      attitudes: { ...start.attitudes, normandy: { FRA: 50, DEU: 50.000001 } },
    };
    const turn = attack(state, 'brittany', 'normandy', 1_875);

    expect(turn.battles).toMatchObject([{ captured: false, defenderStrength: 1.875 }]);
    expect(turn.shifts).toContainEqual({ region: 'normandy', country: 'FRA', previous: 'DEU' });
  });

  it("weakens the soldiers of a country with a bad reputation, the attacker's", () => {
    const state = reputed(-100, 0);
    const garrisoned = { ...state, army: { ...state.army, normandy: 400, bavaria: 100 } };

    expect(attack(garrisoned, 'normandy', 'bavaria', 375).battles).toMatchObject([
      { captured: false, attackersLeft: 0, defendersLeft: 0 },
    ]);
    expect(attack(garrisoned, 'normandy', 'bavaria', 376).battles).toEqual([
      {
        region: 'bavaria',
        attacker: 'FRA',
        defender: 'DEU',
        attackers: 376,
        defenders: 100,
        attackersLeft: 1,
        defendersLeft: 0,
        captured: true,
        fort: 0,
        attackerStrength: 0.5,
        defenderStrength: 1.875,
        attackerTraining: 0,
        defenderTraining: 0,
      },
    ]);
  });

  it("and the defender's", () => {
    const state = reputed(0, -40);
    const garrisoned = { ...state, army: { ...state.army, normandy: 400, bavaria: 100 } };

    expect(attack(garrisoned, 'normandy', 'bavaria', 150).battles).toMatchObject([
      { captured: false, defendersLeft: 0 },
    ]);
    expect(attack(garrisoned, 'normandy', 'bavaria', 151).battles).toMatchObject([
      { captured: true, attackersLeft: 1, defenderStrength: 1.5 },
    ]);
  });

  it('rounds the losses to whole soldiers', () => {
    const state = reputed(-40, 0);
    const garrisoned = { ...state, army: { ...state.army, normandy: 400, bavaria: 3 } };

    // Each defender is worth 1.875 / 0.8 = 2.34375 attackers.
    expect(attack(garrisoned, 'normandy', 'bavaria', 9).battles).toMatchObject([
      { captured: true, attackersLeft: 9 - 8 },
    ]);
    expect(attack(garrisoned, 'normandy', 'bavaria', 5).battles).toMatchObject([
      { captured: false, defendersLeft: 3 - 2 },
    ]);
  });
});
