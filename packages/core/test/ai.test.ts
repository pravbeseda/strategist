import { describe, expect, it } from 'vitest';

import { AI_PEACE_CHANCE, WAR_CHANCE } from '../src/game.ts';
import {
  aiDeclarations,
  aiEspionage,
  aiFortify,
  aiOrders,
  aiPeace,
  aiRecruits,
  declarationChance,
  giveOrder,
  newGame,
} from '../src/index.ts';
import type { CountryId, GameState, RegionId, Relation, War } from '../src/index.ts';
import { Dice } from '../src/random.ts';
import { depth, funds, rhine, seeing } from './worlds.ts';

/** The roll `seed` gives, and the seed after it. */
function draw(seed: number): { value: number; seed: number } {
  const dice = new Dice(seed);
  return { value: dice.roll(), seed: dice.seed };
}

/** What `aiDeclarations` gives for `state` with the dice of `seed`, and the seed after it. */
function declare(state: GameState, seed = 7) {
  const dice = new Dice(seed);
  return { ...aiDeclarations(state, rhine, dice), seed: dice.seed };
}

/** What `aiPeace` gives for `state` with the dice of `seed`, and the seed after it. */
function settle(state: GameState, seed = 7) {
  const dice = new Dice(seed);
  return { ...aiPeace(state, dice), seed: dice.seed };
}

/** France on the Rhine at war with Germany, with `army` changed and known to every country. */
function atWar(army: Readonly<Record<RegionId, number>> = {}): GameState {
  return warring([['DEU', 'FRA']], army);
}

/**
 * France on the Rhine with `army` changed and known to every country, and every pair of `wars` at
 * war.
 */
function warring(
  wars: readonly (readonly [CountryId, CountryId])[],
  army: Readonly<Record<RegionId, number>> = {},
): GameState {
  const start = newGame(rhine, 'FRA', 7);
  return seeing(
    {
      ...start,
      wars: wars.map((sides): War => ({ sides, calmSince: 1 })),
      army: { ...start.army, ...army },
    },
    'FRA',
    'DEU',
    'CHE',
  );
}

describe('aiOrders', () => {
  it("sends half of each border garrison at a region of the player it outnumbers by the defenders' strength", () => {
    expect(aiOrders(atWar({ saarland: 14_000, baden: 50_000 }), rhine, 'DEU')).toEqual([
      { from: 'saarland', to: 'lorraine', size: 7_000 },
      { from: 'baden', to: 'alsace', size: 25_000 },
    ]);
  });

  it("picks the weakest of the regions half the garrison outnumbers by the defenders' strength", () => {
    expect(aiOrders(atWar({ saarland: 20_000, alsace: 2_000, baden: 0 }), rhine, 'DEU')).toEqual([
      { from: 'saarland', to: 'alsace', size: 10_000 },
    ]);
  });

  it("stays where half the garrison outnumbers no region of the player by the defenders' strength", () => {
    // Half of Saarland's 9,000 falls short of Lorraine's 3,000 at a strength of 1.875 on own land.
    expect(aiOrders(atWar(), rhine, 'DEU')).toEqual([]);
    expect(aiOrders(atWar({ saarland: 9_000 }), rhine, 'DEU')).toEqual([]);
  });

  it('counts the fort of the region it attacks', () => {
    // Half of Saarland's 12,000 outnumbers Lorraine's 3,000 at 1.875, and not at the 2.5 of a fort.
    const state = atWar({ saarland: 12_000 });

    expect(aiOrders(state, rhine, 'DEU')).toEqual([
      { from: 'saarland', to: 'lorraine', size: 6_000 },
    ]);
    expect(aiOrders({ ...state, forts: { lorraine: 1 } }, rhine, 'DEU')).toEqual([]);
  });

  it("counts the defenders' own land and its own reputation", () => {
    // Half of Saarland's 10,000 falls short of Lorraine's 3,000 at 1.875 on French land, and
    // outnumbers them at 1.5 on land Switzerland has taken.
    const swiss = warring([['CHE', 'DEU']], { saarland: 10_000 });
    const taken = { ...swiss, ownership: { ...swiss.ownership, lorraine: 'CHE' } };

    expect(aiOrders(taken, rhine, 'DEU')).toEqual([
      { from: 'saarland', to: 'lorraine', size: 5_000 },
    ]);
    // Once the Swiss are the most numerous there, it is Swiss land, at 1.875 again.
    const settled = { ...taken.nations, lorraine: { FRA: 4, CHE: 5 } };
    expect(aiOrders({ ...taken, nations: settled }, rhine, 'DEU')).toEqual([]);
    // At a reputation of −40 its own soldiers fight at 0.8, and 5,000 fall short of 4,500 / 0.8.
    const reputed = {
      ...taken,
      countries: { ...taken.countries, DEU: { ...funds(0), reputation: -40 } },
    };
    expect(aiOrders(reputed, rhine, 'DEU')).toEqual([]);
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

describe('aiOrders in the fog', () => {
  /**
   * France on the Rhine at turn 5 of a war with Germany, which has seen only `seen` of the French
   * garrisons; `army` changes the garrisons as they stand.
   */
  const blind = (
    seen: GameState['intel'][CountryId] = {},
    army: Readonly<Record<RegionId, number>> = {},
  ): GameState => {
    const start = newGame(rhine, 'FRA', 7);
    return {
      ...start,
      turn: 5,
      wars: [{ sides: ['DEU', 'FRA'], calmSince: 2 }],
      army: { ...start.army, ...army },
      intel: { DEU: seen },
    };
  };

  it("takes a garrison it has never seen for 0.4 % of the region's people", () => {
    // Alsace's 1,900,000 people stand for 7,600 soldiers, whatever its 10,000 are: 14,250 attackers.
    expect(aiOrders(blind({}, { baden: 28_500 }), rhine, 'DEU')).toEqual([]);
    expect(aiOrders(blind({}, { baden: 28_502 }), rhine, 'DEU')).toEqual([
      { from: 'baden', to: 'alsace', size: 14_251 },
    ]);
  });

  it('attacks by an old sighting where the garrison has since grown', () => {
    // Lorraine held 1,000 at turn 2 and holds 3,000 now: half of Saarland's 8,000 will fall there.
    // Half of Baden's 22,000 falls short of the 7,600 Alsace's people stand for.
    const seen = { lorraine: { turn: 2, soldiers: 1_000 } };

    expect(aiOrders(blind(seen, { baden: 22_000 }), rhine, 'DEU')).toEqual([
      { from: 'saarland', to: 'lorraine', size: 4_000 },
    ]);
  });

  it('stays out of a region it saw reinforced, though the soldiers have since left', () => {
    const state = blind(
      { lorraine: { turn: 2, soldiers: 9_000 } },
      { saarland: 14_000, lorraine: 0, baden: 22_000 },
    );

    expect(aiOrders(state, rhine, 'DEU')).toEqual([]);
  });

  it('picks the weakest region by what it knows, not by what stands there', () => {
    // Alsace's 10,000 were 1,000 when last seen, fewer than the 4,000 seen in Lorraine's 3,000.
    const seen = { lorraine: { turn: 2, soldiers: 4_000 }, alsace: { turn: 3, soldiers: 1_000 } };

    expect(aiOrders(blind(seen, { saarland: 20_000, baden: 0 }), rhine, 'DEU')).toEqual([
      { from: 'saarland', to: 'alsace', size: 10_000 },
    ]);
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

describe('aiOrders against another country', () => {
  it('attacks the weakest region of an enemy other than the player and brings soldiers to that front', () => {
    // Half of Baden's 50,000 outnumbers Basel's 12,000 at their strength; Saarland is a step behind Baden.
    expect(
      aiOrders(warring([['CHE', 'DEU']], { baden: 50_000, basel: 12_000 }), rhine, 'DEU'),
    ).toEqual([
      { from: 'baden', to: 'basel', size: 25_000 },
      { from: 'saarland', to: 'baden', size: 4_000 },
    ]);
  });

  it('fights the player at the same time, each front region at the weakest enemy region next to it', () => {
    const state = warring(
      [
        ['CHE', 'DEU'],
        ['DEU', 'FRA'],
      ],
      { saarland: 14_000, baden: 50_000, basel: 5_000 },
    );

    expect(aiOrders(state, rhine, 'DEU')).toEqual([
      { from: 'saarland', to: 'lorraine', size: 7_000 },
      { from: 'baden', to: 'basel', size: 25_000 },
    ]);
  });
});

describe('aiRecruits', () => {
  /** France on the Rhine at war with Germany, which holds `treasury` coins. */
  const funded = (treasury: number): GameState => {
    const state = atWar();
    return { ...state, countries: { ...state.countries, DEU: funds(treasury) } };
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

  it('recruits on the front against an enemy other than the player', () => {
    expect(aiRecruits(warring([['CHE', 'DEU']]), rhine, 'DEU')).toEqual({ baden: 3_420 });
  });

  it('recruits nothing without a region next to an enemy', () => {
    const state = atWar();
    const swiss: GameState = {
      ...state,
      wars: [{ sides: ['CHE', 'FRA'], calmSince: 1 }],
      countries: { ...state.countries, CHE: funds(1e9) },
    };
    const cutOff = { ...swiss, ownership: { ...swiss.ownership, alsace: 'DEU' } };

    expect(aiRecruits(swiss, rhine, 'CHE')).toEqual({ basel: 2_000 });
    expect(aiRecruits(cutOff, rhine, 'CHE')).toEqual({});
  });
});

describe('aiFortify', () => {
  /** France on the Rhine at peace, with `army` changed and known to every country. */
  const seen = (army: Readonly<Record<RegionId, number>>): GameState => warring([], army);

  it('raises no fort where no half of a foreign garrison outnumbers its defence', () => {
    // Half of Alsace's 10,000 falls short of Saarland's 8,000 at 1.875, half of Basel's 24,000 of Baden's 30,000.
    expect(aiFortify(seen({}), rhine, 'DEU')).toBeUndefined();
  });

  it('raises the fort of the region a neighbour outnumbers most', () => {
    // Half of Alsace's 40,000 outnumbers the 15,000 Saarland's 8,000 are worth 1.33 times, the
    // 11,250 of Baden's 6,000 1.78 times.
    expect(aiFortify(seen({ alsace: 40_000 }), rhine, 'DEU')).toBe('saarland');
    expect(aiFortify(seen({ alsace: 40_000, baden: 6_000 }), rhine, 'DEU')).toBe('baden');
  });

  it('passes over a region with no garrison, which falls to any attacker whatever its fort', () => {
    // Half of Alsace's 30,000 outnumbers Saarland's none and the 11,250 Baden's 6,000 are worth.
    expect(aiFortify(seen({ alsace: 30_000, saarland: 0 }), rhine, 'DEU')).toBeUndefined();
    expect(aiFortify(seen({ alsace: 30_000, saarland: 0, baden: 6_000 }), rhine, 'DEU')).toBe(
      'baden',
    );
  });

  it('counts the fort a region has', () => {
    const state = seen({ alsace: 40_000, baden: 6_000 });

    // At a strength of 2.5 × 1.25, Baden's 6,000 are worth 18,750, which half of Alsace outnumbers
    // less than Saarland's 15,000.
    expect(aiFortify({ ...state, forts: { baden: 2 } }, rhine, 'DEU')).toBe('saarland');
  });

  it('passes over a region at the highest level, or one whose next level its treasury does not pay for', () => {
    const state = seen({ alsace: 40_000, baden: 6_000 });
    const poor = { ...state, countries: { ...state.countries, DEU: funds(2_999_999) } };

    expect(aiFortify({ ...state, forts: { baden: 3 } }, rhine, 'DEU')).toBe('saarland');
    expect(aiFortify({ ...poor, forts: { baden: 2 } }, rhine, 'DEU')).toBe('saarland');
    expect(
      aiFortify({ ...poor, countries: { ...poor.countries, DEU: funds(999_999) } }, rhine, 'DEU'),
    ).toBeUndefined();
  });

  it('judges a neighbour by what it knows', () => {
    // Unseen, Alsace's 30,000 stand for the 7,600 of its people, whose half outnumbers no defence.
    const start = newGame(rhine, 'FRA', 7);

    expect(
      aiFortify({ ...start, army: { ...start.army, alsace: 30_000 } }, rhine, 'DEU'),
    ).toBeUndefined();
  });
});

describe('aiEspionage', () => {
  /**
   * France on the Rhine with Germany's sum for a border at `sum`, already paid, and what France and
   * Switzerland paid for one; Germany's 3,420,000 coins of income are spread over three borders.
   */
  const spying = (
    sum: number,
    paid: { FRA: number; CHE: number },
    wars: readonly War[] = [],
    treasury = 3_420_000,
  ): GameState => {
    const start = newGame(rhine, 'FRA', 7);
    return {
      ...start,
      wars,
      countries: {
        FRA: { ...funds(0), espionage: paid.FRA, espionagePaid: paid.FRA },
        DEU: { ...funds(treasury), espionage: sum, espionagePaid: sum },
        CHE: { ...funds(0), espionage: paid.CHE, espionagePaid: paid.CHE },
      },
    };
  };
  const withSwitzerland: readonly War[] = [{ sides: ['CHE', 'DEU'], calmSince: 1 }];

  it('starts from AI_ESPIONAGE_START of its income spread over its borders', () => {
    expect(aiEspionage(newGame(rhine, 'FRA', 7), rhine, 'DEU')).toBe(11_400);
  });

  it('raises its sum by AI_ESPIONAGE_STEP while a neighbour pays as much or more', () => {
    expect(aiEspionage(spying(20_000, { FRA: 30_000, CHE: 0 }), rhine, 'DEU')).toBe(25_000);
    expect(aiEspionage(spying(20_000, { FRA: 0, CHE: 20_000 }), rhine, 'DEU')).toBe(25_000);
  });

  it('rounds a raised sum up, so that a single coin grows', () => {
    expect(aiEspionage(spying(1, { FRA: 5, CHE: 0 }), rhine, 'DEU')).toBe(2);
  });

  it('keeps its sum while it sees every neighbour at peace', () => {
    expect(aiEspionage(spying(20_000, { FRA: 10_000, CHE: 0 }), rhine, 'DEU')).toBe(20_000);
  });

  it('stays within AI_ESPIONAGE_PEACE of its income with no enemy next to it', () => {
    expect(aiEspionage(spying(50_000, { FRA: 90_000, CHE: 0 }), rhine, 'DEU')).toBe(57_000);
    expect(aiEspionage(spying(200_000, { FRA: 0, CHE: 0 }), rhine, 'DEU')).toBe(57_000);
  });

  it('needs to see only its enemies next to it once it has one', () => {
    const state = spying(20_000, { FRA: 30_000, CHE: 0 }, withSwitzerland, 1e9);

    expect(aiEspionage(state, rhine, 'DEU')).toBe(20_000);
  });

  it('lowers its sum by the step while it sees its enemies and cannot pay the recruits of its front', () => {
    // Baden, the front against Switzerland, may recruit 28,000; the treasury pays for 3,420.
    const state = spying(20_000, { FRA: 30_000, CHE: 0 }, withSwitzerland);

    expect(aiEspionage(state, rhine, 'DEU')).toBe(15_000);
  });

  it('raises its sum against an enemy it does not see, up to AI_ESPIONAGE_WAR of its income', () => {
    expect(
      aiEspionage(spying(20_000, { FRA: 0, CHE: 20_000 }, withSwitzerland), rhine, 'DEU'),
    ).toBe(25_000);
    expect(
      aiEspionage(spying(200_000, { FRA: 0, CHE: 300_000 }, withSwitzerland), rhine, 'DEU'),
    ).toBe(228_000);
  });

  it('counts an enemy away from its borders as peace', () => {
    // Switzerland borders Alsace and Baden; at war with a France that lost Alsace, it has no front.
    const state = spying(0, { FRA: 0, CHE: 0 }, [{ sides: ['CHE', 'FRA'], calmSince: 1 }]);
    const cutOff = { ...state, ownership: { ...state.ownership, alsace: 'DEU', basel: 'CHE' } };
    const armed = { ...cutOff, army: { ...cutOff.army, basel: 0 } };

    // Basel's 200,000 coins of income over two borders, Alsace and Baden.
    expect(aiEspionage(armed, rhine, 'CHE')).toBe(1_000);
    expect(
      aiEspionage(
        {
          ...armed,
          countries: {
            ...armed.countries,
            CHE: { ...funds(0), espionage: 9_000 },
          },
        },
        rhine,
        'CHE',
      ),
    ).toBe(5_000);
  });

  it('sets nothing aside without an income or without borders', () => {
    const start = newGame(rhine, 'FRA', 7);
    const conquered = { ...start, ownership: { ...start.ownership, basel: 'DEU' } };

    expect(aiEspionage(start, rhine, 'CHE')).toBe(0);
    expect(aiEspionage(conquered, rhine, 'CHE')).toBe(0);
  });
});

describe('aiDeclarations', () => {
  /** France on the Rhine at peace, with `army` changed and known to every country. */
  const atPeace = (army: Readonly<Record<RegionId, number>>): GameState => warring([], army);
  /** The state with the relations of each pair given. */
  const related = (
    state: GameState,
    ...relations: [sides: Relation['sides'], value: number][]
  ): GameState => ({ ...state, relations: relations.map(([sides, value]) => ({ sides, value })) });
  /** Half of Saarland's 8,000 outnumbers Lorraine's 1,000 at their strength. */
  const open = atPeace({ lorraine: 1_000 });
  const seeds = Array.from({ length: 256 }, (_, seed) => seed);

  it('declares war on the player from a country whose attacks find a target there, when its draw falls below WAR_CHANCE', () => {
    for (const seed of seeds) {
      const drawn = draw(seed);
      expect(declare(open, seed)).toEqual({
        declarations: drawn.value < WAR_CHANCE ? [{ country: 'DEU', enemy: 'FRA' }] : [],
        rolls: [{ country: 'DEU', enemy: 'FRA', roll: drawn.value, chance: WAR_CHANCE }],
        seed: drawn.seed,
      });
    }
    const declared = seeds.map((seed) => declare(open, seed).declarations);
    expect(declared).toContainEqual([{ country: 'DEU', enemy: 'FRA' }]);
    expect(declared).toContainEqual([]);
  });

  it('draws against the chance the relations of the pair give, twice WAR_CHANCE at the worst', () => {
    const hostile = related(open, [['DEU', 'FRA'], -100]);
    const chance = declarationChance(-100);

    for (const seed of seeds) {
      const drawn = draw(seed);
      expect(declare(hostile, seed)).toEqual({
        declarations: drawn.value < chance ? [{ country: 'DEU', enemy: 'FRA' }] : [],
        rolls: [{ country: 'DEU', enemy: 'FRA', roll: drawn.value, chance }],
        seed: drawn.seed,
      });
    }
    // Some draw declares here that WAR_CHANCE alone would not let.
    expect(seeds.some((seed) => draw(seed).value >= WAR_CHANCE && draw(seed).value < chance)).toBe(
      true,
    );
  });

  it('draws for a friendly country that finds a target, and never declares', () => {
    const friendly = related(open, [['DEU', 'FRA'], 50]);

    for (const seed of seeds) {
      const drawn = draw(seed);
      expect(declare(friendly, seed)).toEqual({
        declarations: [],
        rolls: [{ country: 'DEU', enemy: 'FRA', roll: drawn.value, chance: 0 }],
        seed: drawn.seed,
      });
    }
  });

  it('declares war on another neighbour when its draw falls below WAR_CHANCE, as on the player', () => {
    // Half of Baden's 30,000 outnumbers Basel's 5,000 at their strength.
    const exposed = atPeace({ basel: 5_000 });

    for (const seed of seeds) {
      const drawn = draw(seed);
      expect(declare(exposed, seed)).toEqual({
        declarations: drawn.value < WAR_CHANCE ? [{ country: 'DEU', enemy: 'CHE' }] : [],
        rolls: [{ country: 'DEU', enemy: 'CHE', roll: drawn.value, chance: WAR_CHANCE }],
        seed: drawn.seed,
      });
    }
    const declared = seeds.map((seed) => declare(exposed, seed).declarations);
    expect(declared).toContainEqual([{ country: 'DEU', enemy: 'CHE' }]);
    expect(declared).toContainEqual([]);
  });

  it('draws nothing for a pair without a target, or at war', () => {
    const atWar: GameState = { ...open, wars: [{ sides: ['DEU', 'FRA'], calmSince: 1 }] };

    expect(declare(atPeace({}))).toEqual({ declarations: [], rolls: [], seed: 7 });
    expect(declare(atWar)).toEqual({ declarations: [], rolls: [], seed: 7 });
  });

  it('draws for each pair with a target against one chance, in the order of the declaring country, then of the target', () => {
    // Half of Basel's 24,000 and of Baden's 100,000 outnumber Alsace's 5,000 at their strength, and
    // half of Baden's outnumbers Basel's.
    const exposed = atPeace({ alsace: 5_000, baden: 100_000 });

    for (const seed of seeds) {
      const swiss = draw(seed);
      const onSwitzerland = draw(swiss.seed);
      const onFrance = draw(onSwitzerland.seed);
      expect(declare(exposed, seed)).toEqual({
        declarations: [
          ...(swiss.value < WAR_CHANCE ? [{ country: 'CHE', enemy: 'FRA' }] : []),
          ...(onSwitzerland.value < WAR_CHANCE ? [{ country: 'DEU', enemy: 'CHE' }] : []),
          ...(onFrance.value < WAR_CHANCE ? [{ country: 'DEU', enemy: 'FRA' }] : []),
        ],
        rolls: [
          { country: 'CHE', enemy: 'FRA', roll: swiss.value, chance: WAR_CHANCE },
          { country: 'DEU', enemy: 'CHE', roll: onSwitzerland.value, chance: WAR_CHANCE },
          { country: 'DEU', enemy: 'FRA', roll: onFrance.value, chance: WAR_CHANCE },
        ],
        seed: onFrance.seed,
      });
    }
  });

  it('gives each pair the chance of its own relations', () => {
    // The same three pairs: Switzerland hostile to France and warm to Germany, which has no
    // relations with France.
    const exposed = related(
      atPeace({ alsace: 5_000, baden: 100_000 }),
      [['CHE', 'FRA'], -100],
      [['CHE', 'DEU'], 25],
    );

    expect(declare(exposed).rolls.map(({ chance }) => chance)).toEqual([
      declarationChance(-100),
      declarationChance(25),
      WAR_CHANCE,
    ]);
  });

  it('draws nothing for a country against a neighbour that has just declared war on it', () => {
    // Switzerland's Lorraine, half of whose 40,000 outnumbers Saarland's 8,000 and not Alsace's
    // 14,000, faces Baden, half of whose 30,000 outnumbers Basel's 5,000.
    const state = atPeace({ lorraine: 40_000, basel: 5_000, alsace: 14_000 });
    const mutual = { ...state, ownership: { ...state.ownership, lorraine: 'CHE' } };

    for (const seed of seeds) {
      const swiss = draw(seed);
      const german = draw(swiss.seed);
      expect(declare(mutual, seed)).toEqual(
        swiss.value < WAR_CHANCE
          ? {
              declarations: [{ country: 'CHE', enemy: 'DEU' }],
              rolls: [{ country: 'CHE', enemy: 'DEU', roll: swiss.value, chance: WAR_CHANCE }],
              seed: swiss.seed,
            }
          : {
              declarations: german.value < WAR_CHANCE ? [{ country: 'DEU', enemy: 'CHE' }] : [],
              rolls: [
                { country: 'CHE', enemy: 'DEU', roll: swiss.value, chance: WAR_CHANCE },
                { country: 'DEU', enemy: 'CHE', roll: german.value, chance: WAR_CHANCE },
              ],
              seed: german.seed,
            },
      );
    }
    expect(seeds.some((seed) => draw(seed).value < WAR_CHANCE)).toBe(true);
  });
});

describe('aiDeclarations in the fog', () => {
  const start = newGame(rhine, 'FRA', 7);
  /**
   * Half of Saarland's 8,000 outnumbers Lorraine's 1,000 by the defenders' strength, for whoever
   * knows of it; half of Baden's and of Basel's 22,000 falls short of the 7,600 Alsace's people
   * stand for.
   */
  const open: GameState = {
    ...start,
    army: { ...start.army, lorraine: 1_000, baden: 22_000, basel: 22_000 },
  };
  const pairs = (state: GameState) =>
    declare(state).rolls.map(({ country, enemy }) => [country, enemy]);

  it('draws for a neighbour it takes for weak by its people, not for a breach it has not seen', () => {
    // Unseen, Lorraine stands for 9,200 soldiers, and Basel's 22,000 for the 800 of its people.
    expect(pairs(open)).toEqual([['DEU', 'CHE']]);
  });

  it('draws for the breach it has seen, and not for a neighbour it has seen strong', () => {
    const seen = {
      lorraine: { turn: 1, soldiers: 1_000 },
      basel: { turn: 1, soldiers: 24_000 },
    };

    expect(pairs({ ...open, intel: { DEU: seen } })).toEqual([['DEU', 'FRA']]);
  });
});

describe('aiPeace', () => {
  /** France on the Rhine at turn 5, with `wars`. */
  const at = (...wars: War[]): GameState => ({ ...newGame(rhine, 'FRA', 7), turn: 5, wars });
  const seeds = Array.from({ length: 64 }, (_, seed) => seed);

  it('ends a war between two countries calm for PEACE_CALM_TURNS when its draw falls below AI_PEACE_CHANCE', () => {
    const calm = at({ sides: ['CHE', 'DEU'], calmSince: 3 });

    for (const seed of seeds) {
      const drawn = draw(seed);
      expect(settle(calm, seed)).toEqual({
        peace: drawn.value < AI_PEACE_CHANCE ? [['CHE', 'DEU']] : [],
        rolls: [{ sides: ['CHE', 'DEU'], roll: drawn.value }],
        seed: drawn.seed,
      });
    }
    const ended = seeds.map((seed) => settle(calm, seed).peace);
    expect(ended).toContainEqual([['CHE', 'DEU']]);
    expect(ended).toContainEqual([]);
  });

  it("draws nothing for a war calm for fewer turns, or for one of the player's", () => {
    const state = at(
      { sides: ['CHE', 'DEU'], calmSince: 4 },
      { sides: ['DEU', 'FRA'], calmSince: 1 },
    );

    expect(settle(state)).toEqual({ peace: [], rolls: [], seed: 7 });
  });

  it('draws for each calm war in the order of its pair', () => {
    // The countries need not be the world's: peace looks at the wars alone.
    const state = at(
      { sides: ['DEU', 'POL'], calmSince: 1 },
      { sides: ['AUT', 'HUN'], calmSince: 2 },
      { sides: ['AUT', 'DEU'], calmSince: 3 },
    );

    expect(settle(state).rolls.map(({ sides }) => sides)).toEqual([
      ['AUT', 'DEU'],
      ['AUT', 'HUN'],
      ['DEU', 'POL'],
    ]);
  });
});
