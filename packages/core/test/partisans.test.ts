import { describe, expect, it } from 'vitest';

import {
  aiOrders,
  aiRecruits,
  endTurn,
  giveOrder,
  growthPerTurn,
  isDefeated,
  newGame,
  PARTISAN_RATE,
  PARTISAN_STRENGTH,
  PARTISAN_TURNS,
  uprising,
} from '../src/index.ts';
import type { CountryId, GameState } from '../src/index.ts';
import { against, evenOdds, france as world, funds, rhine, seeing } from './worlds.ts';

/**
 * The game of `player` on turn `turn` with no coins anywhere, so that no one raises a fort or
 * recruits, and Germany holding Normandy, which France held as the game began, with `garrison`
 * soldiers since turn `taken`.
 */
const occupied = (player: CountryId, turn: number, taken: number, garrison: number): GameState => {
  const start = newGame(world, player, 7);
  return {
    ...start,
    turn,
    countries: { FRA: funds(0), DEU: funds(0) },
    ownership: { ...start.ownership, normandy: 'DEU' },
    army: { ...start.army, normandy: garrison },
    taken: { normandy: taken },
  };
};

const grown = (people: number) => people + growthPerTurn(people);

describe('uprising', () => {
  it('raises a share of the people for the turns from the capture', () => {
    expect(PARTISAN_RATE).toBe(0.001);
    expect(PARTISAN_TURNS).toBe(4);
    expect(uprising(occupied('DEU', 3, 3, 0), 'normandy')).toEqual({
      country: 'FRA',
      partisans: 3_300,
      turns: 4,
    });
    expect(uprising(occupied('DEU', 6, 3, 0), 'normandy')?.turns).toBe(1);
    expect(uprising(occupied('DEU', 7, 3, 0), 'normandy')).toBeUndefined();
  });

  it('rounds the partisans down, and raises none from too few people', () => {
    const state = occupied('DEU', 3, 3, 0);
    const few = (people: number) => ({
      ...state,
      population: { ...state.population, normandy: people },
    });

    expect(uprising(few(1_999.9), 'normandy')?.partisans).toBe(1);
    expect(uprising(few(999.9), 'normandy')).toBeUndefined();
  });

  it('raises none on land its holder held as the game began, or for a country destroyed', () => {
    const state = occupied('DEU', 3, 3, 0);
    const conquered = {
      ...state,
      ownership: {
        brittany: 'DEU',
        normandy: 'DEU',
        corsica: 'DEU',
        bavaria: 'DEU',
        alsace: 'DEU',
      },
    };

    expect(uprising(state, 'bavaria')).toBeUndefined();
    expect(uprising({ ...state, taken: {} }, 'normandy')).toBeUndefined();
    expect(uprising(conquered, 'normandy')).toBeUndefined();
  });

  it("raises the favourite's share of the attitudes of the people, for the favourite", () => {
    const state = occupied('DEU', 3, 3, 0);
    const mixed = (attitudes: Record<string, number>) => ({
      ...state,
      attitudes: { ...state.attitudes, normandy: attitudes },
    });

    expect(uprising(mixed({ FRA: 60, DEU: 20 }), 'normandy')).toEqual({
      country: 'FRA',
      partisans: 2_475,
      turns: 4,
    });
    expect(uprising(mixed({ FRA: 20, DEU: 60 }), 'normandy')).toBeUndefined();
  });

  it('raises the people for a third country they like best, against the holder', () => {
    const start = newGame(rhine, 'CHE', 7);
    const state = {
      ...start,
      turn: 3,
      ownership: { ...start.ownership, alsace: 'DEU' },
      taken: { alsace: 3 },
      attitudes: { ...start.attitudes, alsace: { FRA: 10, DEU: 15, CHE: 20 } },
    };

    expect(uprising(state, 'alsace')).toEqual({ country: 'CHE', partisans: 844, turns: 4 });
  });
});

describe('risings', () => {
  it('strike the garrison a capture left, at the end of the turn it was taken', () => {
    const state = { ...newGame(world, 'DEU', 7), countries: { FRA: funds(0), DEU: funds(0) } };
    const turn = endTurn(
      giveOrder(state, world, { from: 'bavaria', to: 'normandy', size: 10_000 }),
      world,
    );

    expect(turn.battles).toMatchObject([
      { region: 'normandy', captured: true, attackersLeft: 10_000 },
    ]);
    expect(PARTISAN_STRENGTH).toBe(1);
    expect(turn.risings).toEqual([
      {
        region: 'normandy',
        attacker: 'FRA',
        defender: 'DEU',
        attackers: 3_300,
        defenders: 10_000,
        attackersLeft: 0,
        defendersLeft: 10_000 - 2_200,
        captured: false,
        goesOn: false,
        fort: 0,
        attackerStrength: 1,
        defenderStrength: 1.5,
        attackerTraining: 0,
        defenderTraining: 0,
      },
    ]);
    expect(turn.state.army['normandy']).toBe(7_800);
    expect(turn.state.population['normandy']).toBeCloseTo(grown(3_300_000 - 3_300));
    expect(turn.state.taken).toEqual({ normandy: 1 });
  });

  it('take the region back for the country that held it as the game began, the partisans its garrison', () => {
    const turn = endTurn(occupied('DEU', 2, 1, 2_000), world);

    expect(turn.risings).toMatchObject([{ captured: true, attackersLeft: 3_300 - 3_000 }]);
    expect(turn.state.ownership['normandy']).toBe('FRA');
    expect(turn.state.army['normandy']).toBe(300);
    expect(turn.state.taken).toEqual({});
  });

  it('rise against the first owner that takes back a region that likes another country best', () => {
    const state = {
      ...occupied('FRA', 2, 1, 100),
      wars: [{ sides: ['DEU', 'FRA'] as const, calmSince: 2 }],
      attitudes: { ...occupied('FRA', 2, 1, 100).attitudes, normandy: { FRA: 20, DEU: 60 } },
    };
    const retaken = endTurn(
      giveOrder(state, world, { from: 'brittany', to: 'normandy', size: 5_000 }),
      world,
    );

    expect(retaken.state.ownership['normandy']).toBe('FRA');
    expect(retaken.risings).toMatchObject([
      { region: 'normandy', attacker: 'DEU', defender: 'FRA', attackers: 2_475 },
    ]);
  });

  it('take the fort of a region with no soldiers whole, and pull down one they storm', () => {
    const empty = { ...occupied('DEU', 2, 1, 0), forts: { normandy: 2 } };
    const held = { ...occupied('DEU', 2, 1, 1_000), forts: { normandy: 2 } };

    expect(endTurn(empty, world).state.forts).toEqual({ normandy: 2 });
    expect(endTurn(held, world).risings).toMatchObject([
      { captured: true, attackersLeft: 3_300 - 2_500, fort: 2, defenderStrength: 2.5 },
    ]);
    expect(endTurn(held, world).state.forts).toEqual({});
  });

  it('end after the last of their turns', () => {
    const last = endTurn(occupied('DEU', 4, 1, 10_000), world);

    expect(last.risings).toHaveLength(1);
    expect(last.state.taken).toEqual({});
    expect(endTurn(occupied('DEU', 5, 1, 10_000), world).risings).toEqual([]);
  });

  it('raise none in a region taken back by its favourite, and start anew when another occupier takes it', () => {
    const state = {
      ...occupied('FRA', 2, 1, 100),
      wars: [{ sides: ['DEU', 'FRA'] as const, calmSince: 2 }],
    };
    const retaken = endTurn(
      giveOrder(state, world, { from: 'brittany', to: 'normandy', size: 5_000 }),
      world,
    );

    expect(retaken.battles.find(({ region }) => region === 'normandy')).toMatchObject({
      captured: true,
    });
    // Every capture starts the turns, but people who like France best raise no partisans against it.
    expect(retaken.risings).toEqual([]);
    expect(retaken.state.taken).toEqual({ normandy: 2 });

    const swiss = newGame(rhine, 'CHE', 7);
    const german = {
      ...swiss,
      turn: 3,
      countries: { FRA: funds(0), DEU: funds(0), CHE: funds(0) },
      ownership: { ...swiss.ownership, alsace: 'DEU' },
      army: { ...swiss.army, alsace: 1_000 },
      taken: { alsace: 1 },
    };
    const swissTurn = endTurn(
      giveOrder(german, rhine, { from: 'basel', to: 'alsace', size: 10_000 }),
      rhine,
    );

    expect(swissTurn.risings).toMatchObject([
      { attacker: 'FRA', defender: 'CHE', attackers: 1_900 },
    ]);
    expect(swissTurn.state.taken).toEqual({ alsace: 3 });
  });

  it('start no war, cost no reputation, spoil no relations and keep the calm of a war', () => {
    const state = occupied('DEU', 3, 2, 0);
    const reputed = {
      ...state,
      countries: { FRA: { ...funds(0), reputation: -10 }, DEU: { ...funds(0), reputation: -10 } },
    };
    const atWar = { ...state, wars: [{ sides: ['DEU', 'FRA'] as const, calmSince: 2 }] };

    const turn = endTurn(reputed, world);
    expect(turn.risings).toMatchObject([{ captured: true }]);
    expect(turn.battles).toEqual([]);
    expect(turn.state.wars).toEqual([]);
    expect(turn.state.relations).toEqual([]);
    expect(turn.state.countries['FRA']?.reputation).toBe(-9);
    expect(turn.state.countries['DEU']?.reputation).toBe(-9);
    expect(endTurn(atWar, world).state.wars).toEqual(atWar.wars);
  });

  it('give each side a sighting of the garrison they left', () => {
    const held = endTurn(occupied('FRA', 2, 1, 10_000), world).state;
    const lost = endTurn(occupied('DEU', 2, 1, 0), world).state;

    expect(held.intel['FRA']).toEqual({ normandy: { turn: 2, soldiers: 7_800 } });
    expect(lost.intel['DEU']).toEqual({ normandy: { turn: 2, soldiers: 3_300 } });
  });

  it('rise at once, for every country that held a region as the battles ended, whatever the order of the map', () => {
    // Switzerland holds only Alsace, which France's partisans take back, and Germany holds Basel,
    // which comes later on the map; Switzerland still held a region as the battles ended.
    const start = newGame(rhine, 'FRA', 7);
    const state = {
      ...start,
      turn: 2,
      countries: { FRA: funds(0), DEU: funds(0), CHE: funds(0) },
      ownership: { ...start.ownership, alsace: 'CHE', basel: 'DEU' },
      army: { ...start.army, alsace: 0, basel: 0 },
      taken: { alsace: 1, basel: 1 },
    };
    const turn = endTurn(state, rhine);

    expect(turn.risings).toMatchObject([
      { region: 'alsace', attacker: 'FRA', captured: true },
      { region: 'basel', attacker: 'CHE', captured: true },
    ]);
    expect(turn.destroyed).toEqual([]);
  });

  it('destroy a country that loses its last region to them, the player too', () => {
    const lastRegion = (player: CountryId): GameState => {
      const state = occupied(player, 2, 1, 0);
      return { ...state, ownership: { ...state.ownership, bavaria: 'FRA' } };
    };

    expect(endTurn(lastRegion('FRA'), world).destroyed).toEqual(['DEU']);
    expect(isDefeated(endTurn(lastRegion('DEU'), world).state)).toBe(true);
  });
});

describe('the AI against partisans', () => {
  /**
   * France's game on turn `turn` with Germany at war with it and holding Brittany, with 4,000
   * soldiers, and Normandy, with 3,000, both taken on turn 2; Bavaria is its front.
   */
  const deep = (turn: number): GameState => {
    const start = newGame(world, 'FRA', 7);
    return {
      ...start,
      turn,
      wars: [{ sides: ['DEU', 'FRA'], calmSince: 2 }],
      ownership: { ...start.ownership, brittany: 'DEU', normandy: 'DEU' },
      army: { ...start.army, brittany: 4_000, normandy: 3_000, bavaria: 1_000 },
      taken: { brittany: 2, normandy: 2 },
    };
  };

  it('keeps in a region that rises the soldiers its partisans are worth', () => {
    // Brittany's 3,400 partisans are worth 2,267 soldiers at a strength of 1.5, Normandy's 3,300 2,200.
    expect(aiOrders(deep(2), world, 'DEU', evenOdds())).toEqual([
      { from: 'brittany', to: 'normandy', size: 4_000 - 2_267 },
      { from: 'normandy', to: 'bavaria', size: 3_000 - 2_200 },
    ]);
    expect(aiOrders(deep(6), world, 'DEU', evenOdds())).toEqual([
      { from: 'brittany', to: 'normandy', size: 2_000 },
      { from: 'normandy', to: 'bavaria', size: 1_500 },
    ]);
  });

  /**
   * France's game on turn 3, Germany at peace holding Normandy, taken on turn 2, with 1,000 soldiers
   * and seeing Brittany empty, so that it raises no fort there.
   */
  const guarding = (treasury: number): GameState => {
    const start = newGame(world, 'FRA', 7);
    return seeing(
      {
        ...start,
        turn: 3,
        countries: { FRA: funds(0), DEU: funds(treasury) },
        ownership: { ...start.ownership, normandy: 'DEU' },
        army: { ...start.army, brittany: 0, normandy: 1_000 },
        taken: { normandy: 2 },
      },
      'DEU',
    );
  };

  it('recruits first the guard a region that rises lacks, at war or at peace', () => {
    expect(aiRecruits(guarding(1e9), world, 'DEU', against())).toEqual({ normandy: 1_200 });
    expect(aiRecruits(guarding(500_000), world, 'DEU', against())).toEqual({ normandy: 500 });
    expect(endTurn(guarding(1_200_000), world).risings).toMatchObject([
      { defenders: 2_200, captured: false },
    ]);
  });

  it('spends the rest on its front', () => {
    const state = {
      ...guarding(2_000_000),
      wars: [{ sides: ['DEU', 'FRA'] as const, calmSince: 2 }],
    };

    // 800 left over, by the people of Normandy and Bavaria, each next to a French region.
    expect(aiRecruits(state, world, 'DEU', against())).toEqual({
      normandy: 1_200 + 160,
      bavaria: 639,
    });
  });
});
