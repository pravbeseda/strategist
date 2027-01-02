import { describe, expect, it, vi } from 'vitest';

import {
  AI_GARRISON_SHARE,
  AI_HOARD_BOLDNESS,
  AI_HOARD_FROM,
  AI_HOARD_FULL,
  AI_RESTRAINT_FLOOR,
  AI_WAR_CHANCE_MOST,
  aiCulture,
  aiEspionage,
  cultureAim,
  welfareAim,
} from '../src/ai.ts';
import { AI_PEACE_CHANCE, WAR_CHANCE } from '../src/game.ts';
import {
  aiDeclarations,
  aiFortify,
  aiOrders,
  aiPeace,
  aiRecruits,
  aiShares,
  aiWelfare,
  budget,
  declarationChance,
  endTurn,
  giveOrder,
  newGame,
  NO_SHARES,
  TRUCE_TURNS,
} from '../src/index.ts';
import type {
  CountryId,
  CountryState,
  GameState,
  Goal,
  RegionId,
  Relation,
  Shares,
  War,
  World,
} from '../src/index.ts';
import { Dice } from '../src/random.ts';
import {
  against,
  depth,
  evenOdds,
  frugalGame,
  funds,
  loaded,
  rhine,
  seeing,
  standing,
} from './worlds.ts';

// Trade has tests of its own in `trade.test.ts`; without it the coins here stay round.
vi.mock('../src/trade.ts', async (original) => ({
  ...(await original<object>()),
  tradePartners: () => [],
}));

/** The roll `seed` gives, and the seed after it. */
function draw(seed: number): { value: number; seed: number } {
  const dice = new Dice(seed);
  return { value: dice.roll(), seed: dice.seed };
}

/** The orders of `country` by dice that give it what `outnumbers` gives, or by `dice`. */
const plan = (state: GameState, world: World, country: CountryId, dice = evenOdds()) =>
  aiOrders(state, world, country, dice);

/** The recruits of `country` by dice against a garrison that is not empty, or by `dice`. */
const recruit = (state: GameState, world: World, country: CountryId, dice = against()) =>
  aiRecruits(state, world, country, dice);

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
  const start = frugalGame(rhine, 'FRA', 7);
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
    expect(plan(atWar({ saarland: 14_000, baden: 50_000 }), rhine, 'DEU')).toEqual([
      { from: 'saarland', to: 'lorraine', size: 7_000 },
      { from: 'baden', to: 'alsace', size: 25_000 },
    ]);
  });

  it("picks the weakest of the regions half the garrison outnumbers by the defenders' strength", () => {
    expect(plan(atWar({ saarland: 20_000, alsace: 2_000, baden: 0 }), rhine, 'DEU')).toEqual([
      { from: 'saarland', to: 'alsace', size: 10_000 },
    ]);
  });

  it("stays where half the garrison outnumbers no region of the player by the defenders' strength", () => {
    // Half of Saarland's 9,000 falls short of Lorraine's 3,000 at a strength of 1.875 on own land.
    expect(plan(atWar(), rhine, 'DEU')).toEqual([]);
    expect(plan(atWar({ saarland: 9_000 }), rhine, 'DEU')).toEqual([]);
  });

  it('counts the fort of the region it attacks', () => {
    // Half of Saarland's 12,000 outnumbers Lorraine's 3,000 at 1.875, and not at the 2.5 of a fort.
    const state = atWar({ saarland: 12_000 });

    expect(plan(state, rhine, 'DEU')).toEqual([{ from: 'saarland', to: 'lorraine', size: 6_000 }]);
    expect(plan({ ...state, forts: { lorraine: 1 } }, rhine, 'DEU')).toEqual([]);
  });

  it("counts the defenders' own land and its own reputation", () => {
    // Half of Saarland's 10,000 falls short of Lorraine's 3,000 at 1.875 on French land, and
    // outnumbers them at 1.5 on land Switzerland has taken.
    const swiss = warring([['CHE', 'DEU']], { saarland: 10_000 });
    const taken = { ...swiss, ownership: { ...swiss.ownership, lorraine: 'CHE' } };

    expect(plan(taken, rhine, 'DEU')).toEqual([{ from: 'saarland', to: 'lorraine', size: 5_000 }]);
    // Once its people like Switzerland best, it is Swiss land, at 1.875 again.
    const settled = { ...taken.attitudes, lorraine: { FRA: 40, CHE: 50 } };
    expect(plan({ ...taken, attitudes: settled }, rhine, 'DEU')).toEqual([]);
    // At a reputation of −40 its own soldiers fight at 0.8, and 5,000 fall short of 4,500 / 0.8.
    const reputed = {
      ...taken,
      countries: { ...taken.countries, DEU: { ...funds(0), reputation: -40 } },
    };
    expect(plan(reputed, rhine, 'DEU')).toEqual([]);
  });

  it('rounds half up', () => {
    expect(plan(atWar({ saarland: 5, lorraine: 1, baden: 0 }), rhine, 'DEU')).toEqual([
      { from: 'saarland', to: 'lorraine', size: 3 },
    ]);
  });

  it('leaves the regions of other countries alone', () => {
    expect(plan(atWar({ saarland: 0, basel: 0, baden: 50_000 }), rhine, 'DEU')).toEqual([
      { from: 'baden', to: 'alsace', size: 25_000 },
    ]);
  });

  it("sees the whole garrison, the player's orders not taken out of it", () => {
    const ordered = giveOrder(atWar({ saarland: 0, baden: 18_000 }), rhine, {
      from: 'alsace',
      to: 'lorraine',
      size: 9_500,
    });

    expect(plan(ordered, rhine, 'DEU')).toEqual([]);
  });
});

describe('aiOrders with a goal', () => {
  /** France at war with Germany, which fights for `goal`. */
  const aimed = (goal: Goal, army: Readonly<Record<RegionId, number>>): GameState => {
    const state = atWar(army);
    return { ...state, wars: state.wars.map((war) => ({ ...war, goals: { DEU: goal } })) };
  };
  const alsace = { region: 'alsace', since: 1 };

  it('attacks it from every region next to it, by the odds of all they send', () => {
    // 10,000 in Alsace are worth 18,750: neither 12,500 outnumber them, and both do.
    const army = { saarland: 25_000, baden: 25_000 };
    const together = [
      { from: 'saarland', to: 'alsace', size: 12_500 },
      { from: 'baden', to: 'alsace', size: 12_500 },
    ];
    expect(plan(aimed(alsace, { ...army, lorraine: 30_000 }), rhine, 'DEU')).toEqual(together);
    // Saarland has Lorraine, empty, to take, and goes for the goal all the same.
    expect(plan(aimed(alsace, { ...army, lorraine: 0 }), rhine, 'DEU')).toEqual(together);
  });

  it('takes what is weak besides where the goal is out of reach for now', () => {
    const army = { saarland: 14_000, baden: 1_000, alsace: 90_000 };
    expect(plan(aimed(alsace, army), rhine, 'DEU')).toEqual([
      { from: 'saarland', to: 'lorraine', size: 7_000 },
    ]);
  });

  it('gets there what another border on the way can spare', () => {
    // Franconia, next to Swabia, which France holds, is two steps from Baden, next to the goal.
    const start = frugalGame(depth, 'FRA', 7);
    const sent = (swabia: number) => {
      const state: GameState = {
        ...start,
        ownership: { ...start.ownership, swabia: 'FRA' },
        army: {
          ...start.army,
          alsace: 900_000,
          baden: 10,
          palatinate: 0,
          franconia: 20_000,
          swabia,
        },
        wars: [{ sides: ['DEU', 'FRA'], calmSince: 1, goals: { DEU: alsace } }],
      };
      return plan(seeing(state, 'DEU'), depth, 'DEU').filter(({ from }) => from === 'franconia');
    };

    expect(sent(12_000)).toEqual([{ from: 'franconia', to: 'palatinate', size: 10_000 }]);
    // Half of 60,000 is worth 16,000 of its defenders.
    expect(sent(60_000)).toEqual([{ from: 'franconia', to: 'palatinate', size: 4_000 }]);
    expect(sent(90_000)).toEqual([]);
    // One that attacks over its own border spares no more.
    expect(sent(1_000)).toEqual([{ from: 'franconia', to: 'swabia', size: 10_000 }]);
  });

  it('leaves it to the next turn once the regions next to it have turned it down together', () => {
    const state = aimed(alsace, {
      saarland: 25_000,
      baden: 25_000,
      alsace: 100,
      lorraine: 900_000,
    });
    const cultured = { ...funds(0), shares: { ...NO_SHARES, culture: 50 } };
    const torn = { ...state, countries: { ...state.countries, DEU: cultured } };

    expect(plan(torn, rhine, 'DEU', loaded(0))).toHaveLength(2);
    expect(plan(torn, rhine, 'DEU', loaded(0.99, 0))).toEqual([]);
  });

  it('attacks nothing for an ally whose war is over by now', () => {
    const army = { baden: 90_000, basel: 100 };
    const both = warring(
      [
        ['CHE', 'DEU'],
        ['CHE', 'FRA'],
      ],
      army,
    );
    const helping = (state: GameState): GameState => ({
      ...state,
      wars: state.wars.map((war) =>
        war.sides.includes('DEU') ? { ...war, goals: { DEU: { ally: 'FRA' } } } : war,
      ),
    });

    const attacks = (state: GameState) =>
      plan(helping(state), rhine, 'DEU').filter(({ to }) => to === 'basel');
    expect(attacks(both)).toEqual([{ from: 'baden', to: 'basel', size: 45_000 }]);
    expect(attacks(warring([['CHE', 'DEU']], army))).toEqual([]);
  });

  it('attacks nothing once it is over, but where its army fights already', () => {
    const over = aimed({ over: 1 }, { saarland: 50_000, baden: 50_000 });
    expect(plan(over, rhine, 'DEU')).toEqual([]);

    const fighting = { ...over, abroad: { lorraine: { DEU: 1_000 } } };
    expect(plan(fighting, rhine, 'DEU')).toEqual([
      { from: 'saarland', to: 'lorraine', size: 25_000 },
    ]);
  });

  it('marches towards it, not to another front', () => {
    // Franconia may go by Swabia or the Palatinate; Swabia alone is next to the goal.
    const start = frugalGame(depth, 'FRA', 7);
    const state: GameState = {
      ...start,
      ownership: { ...start.ownership, baden: 'FRA' },
      army: { ...start.army, baden: 900_000, palatinate: 10, swabia: 10, franconia: 1_000 },
      wars: [
        { sides: ['DEU', 'FRA'], calmSince: 1, goals: { DEU: { region: 'baden', since: 1 } } },
      ],
    };
    expect(plan(state, depth, 'DEU')).toEqual([{ from: 'franconia', to: 'palatinate', size: 500 }]);
  });
});

describe('aiOrders by the odds', () => {
  /** Whether Germany attacks Lorraine, whose 3,000 are worth 5,625, with half of `saarland`. */
  const attacks = (saarland: number, roll: number): boolean =>
    plan(atWar({ saarland, baden: 0 }), rhine, 'DEU', loaded(roll)).length > 0;

  it('never attacks at odds of 0.8, and always from odds of 1.25', () => {
    expect(attacks(9_000, 0)).toBe(false);
    expect(attacks(9_002, 0)).toBe(true);
    expect(attacks(14_062, 0.99995)).toBe(false);
    expect(attacks(14_064, 0.99995)).toBe(true);
  });

  it('attacks at equal forces by a roll below four in nine', () => {
    expect(attacks(11_250, 0.444)).toBe(true);
    expect(attacks(11_250, 0.445)).toBe(false);
  });

  it('always attacks an empty region, and never with nobody to send', () => {
    const empty = (saarland: number) => atWar({ saarland, lorraine: 0, baden: 0 });

    expect(plan(empty(1), rhine, 'DEU', against())).toEqual([
      { from: 'saarland', to: 'lorraine', size: 1 },
    ]);
    expect(plan(empty(0), rhine, 'DEU', loaded(0))).toEqual([]);
  });

  it('picks the weakest of the regions whose roll came up', () => {
    // Half of Saarland's 12,000 attacks Lorraine's 3,000 at 59 % and Alsace's 2,900 at 67 %.
    const state = atWar({ saarland: 12_000, alsace: 2_900, baden: 0 });
    const target = (...rolls: number[]) =>
      plan(state, rhine, 'DEU', loaded(...rolls)).map(({ to }) => to);

    expect(target(0.5, 0.5)).toEqual(['alsace']);
    expect(target(0.5, 0.9)).toEqual(['lorraine']);
    expect(target(0.9, 0.5)).toEqual(['alsace']);
    expect(target(0.9, 0.9)).toEqual([]);
  });
});

describe('aiOrders of a country given to culture', () => {
  /** Germany at 50 % for culture, with Saarland alone to attack, certain of Lorraine. */
  const given = (attitudes: GameState['attitudes'] = {}): GameState => {
    const state = atWar({ saarland: 20_000, baden: 0 });
    return {
      ...state,
      attitudes: { ...state.attitudes, ...attitudes },
      countries: {
        ...state.countries,
        DEU: { ...funds(0), shares: { ...NO_SHARES, culture: 50 } },
      },
    };
  };
  const attack = [{ from: 'saarland', to: 'lorraine', size: 10_000 }];

  it('attacks land not its own with what the share leaves of the chance', () => {
    // The square of the half of its budget left.
    expect(plan(given(), rhine, 'DEU', loaded(0.24))).toEqual(attack);
    expect(plan(given(), rhine, 'DEU', loaded(0.26))).toEqual([]);
  });

  it('attacks its own land as ever', () => {
    const german = { lorraine: { DEU: 50, FRA: 40 } };

    expect(plan(given(german), rhine, 'DEU', loaded(0.99))).toEqual(attack);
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
    const start = frugalGame(rhine, 'FRA', 7);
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
    expect(plan(blind({}, { baden: 28_500 }), rhine, 'DEU')).toEqual([]);
    expect(plan(blind({}, { baden: 28_502 }), rhine, 'DEU')).toEqual([
      { from: 'baden', to: 'alsace', size: 14_251 },
    ]);
  });

  it('attacks by an old sighting where the garrison has since grown', () => {
    // Lorraine held 1,000 at turn 2 and holds 3,000 now: half of Saarland's 8,000 will fall there.
    // Half of Baden's 22,000 falls short of the 7,600 Alsace's people stand for.
    const seen = { lorraine: { turn: 2, soldiers: 1_000 } };

    expect(plan(blind(seen, { baden: 22_000 }), rhine, 'DEU')).toEqual([
      { from: 'saarland', to: 'lorraine', size: 4_000 },
    ]);
  });

  it('stays out of a region it saw reinforced, though the soldiers have since left', () => {
    const state = blind(
      { lorraine: { turn: 2, soldiers: 9_000 } },
      { saarland: 14_000, lorraine: 0, baden: 22_000 },
    );

    expect(plan(state, rhine, 'DEU')).toEqual([]);
  });

  it('picks the weakest region by what it knows, not by what stands there', () => {
    // Alsace's 10,000 were 1,000 when last seen, fewer than the 4,000 seen in Lorraine's 3,000.
    const seen = { lorraine: { turn: 2, soldiers: 4_000 }, alsace: { turn: 3, soldiers: 1_000 } };

    expect(plan(blind(seen, { saarland: 20_000, baden: 0 }), rhine, 'DEU')).toEqual([
      { from: 'saarland', to: 'alsace', size: 10_000 },
    ]);
  });
});

describe('aiOrders in a battle', () => {
  /** `atWar` with the armies `abroad`; a defender on its own land has a strength of 1.875. */
  const fighting = (
    army: Readonly<Record<RegionId, number>>,
    abroad: GameState['abroad'],
  ): GameState => ({ ...atWar(army), abroad });

  it('keeps the garrison of a region that is fought for where it is', () => {
    const state = fighting({ alsace: 1, lorraine: 1, saarland: 0 }, { baden: { FRA: 1_000 } });

    expect(plan(state, rhine, 'DEU')).toEqual([]);
  });

  it('counts its army that fights there already in the odds of an attack', () => {
    // Half of Baden's 10,000 and its 14,000 in Alsace against a worth of 18,750.
    const state = fighting({ saarland: 0, baden: 10_000 }, { alsace: { DEU: 14_000 } });

    expect(plan(state, rhine, 'DEU')).toEqual([{ from: 'baden', to: 'alsace', size: 5_000 }]);
    expect(plan({ ...state, abroad: {} }, rhine, 'DEU')).toEqual([]);
  });

  it('reinforces a battle for its own region where that saves it', () => {
    // Baden's 10,000 are worth 18,750, and with half of Saarland's 8,000 26,250.
    const besieged = (french: number) =>
      plan(
        fighting({ alsace: 40_000, lorraine: 40_000, baden: 10_000 }, { baden: { FRA: french } }),
        rhine,
        'DEU',
        against(),
      );

    expect(besieged(20_000)).toEqual([{ from: 'saarland', to: 'baden', size: 4_000 }]);
    // Safe as it is, at odds of 2.5, and lost all the same, below odds of 0.8.
    expect(besieged(7_500)).toEqual([]);
    expect(besieged(33_000)).toEqual([]);
  });

  it('withdraws an army that is losing, the likelier the worse its odds', () => {
    // Alsace's 10,000 are worth 18,750, and nobody marches to help.
    const orders = (german: number, dice: Dice) =>
      plan(
        fighting({ saarland: 1, baden: 2 }, { alsace: { DEU: german } }),
        rhine,
        'DEU',
        dice,
      ).filter(({ from }) => from === 'alsace');
    const leaves = (size: number) => [{ from: 'alsace', to: 'baden', size }];

    expect(orders(6_250, loaded(0))).toEqual(leaves(6_250));
    expect(orders(12_500, against())).toEqual(leaves(12_500));
    expect(orders(12_500, loaded(0))).toEqual([]);
    expect(orders(18_750, against())).toEqual([]);
  });

  it('withdraws no army from a battle it reinforces, whatever the dice', () => {
    // 10,000 and half of Baden's 40,000 against a worth of 33,334: odds of 0.9.
    const state = fighting(
      { alsace: 17_778, saarland: 0, baden: 40_000 },
      { alsace: { DEU: 10_000 } },
    );
    const plans = Array.from({ length: 400 }, (_, seed) =>
      plan(state, rhine, 'DEU', new Dice(seed))
        .map(({ from, to }) => `${from} → ${to}`)
        .join(),
    );

    expect(new Set(plans)).toEqual(new Set(['baden → alsace', 'alsace → baden']));
  });

  it('stays in a losing battle where no region of its own is next to it', () => {
    const state = {
      ...fighting({ saarland: 0, baden: 0 }, { lorraine: { DEU: 100 } }),
      ownership: { ...atWar().ownership, saarland: 'FRA' },
    };

    expect(plan(state, rhine, 'DEU', against())).toEqual([]);
  });
});

describe('aiOrders behind the front', () => {
  const start = frugalGame(depth, 'FRA', 7);
  const atWar: GameState = { ...start, wars: [{ sides: ['DEU', 'FRA'], calmSince: 1 }] };

  it('brings half of each garrison behind the front a step nearer to it, after the attacks', () => {
    expect(plan({ ...atWar, army: { ...atWar.army, baden: 50_000 } }, depth, 'DEU')).toEqual([
      { from: 'baden', to: 'alsace', size: 25_000 },
      { from: 'palatinate', to: 'baden', size: 500 },
      { from: 'swabia', to: 'baden', size: 2 },
      { from: 'franconia', to: 'palatinate', size: 4 },
    ]);
  });

  it('leaves a region with no way to the front, or nobody in it, where it stands', () => {
    const orders = plan({ ...atWar, army: { ...atWar.army, palatinate: 0 } }, depth, 'DEU');

    expect(orders.map(({ from }) => from)).not.toContain('heligoland');
    expect(orders.map(({ from }) => from)).not.toContain('palatinate');
  });

  it('keeps the front where it is when it has nobody to attack', () => {
    const orders = plan({ ...atWar, army: { ...atWar.army, baden: 10 } }, depth, 'DEU');

    expect(orders.map(({ from }) => from)).not.toContain('baden');
  });
});

describe('aiOrders against another country', () => {
  it('attacks the weakest region of an enemy other than the player and brings soldiers to that front', () => {
    // Half of Baden's 50,000 outnumbers Basel's 12,000 at their strength; Saarland is a step behind Baden.
    expect(plan(warring([['CHE', 'DEU']], { baden: 50_000, basel: 12_000 }), rhine, 'DEU')).toEqual(
      [
        { from: 'baden', to: 'basel', size: 25_000 },
        { from: 'saarland', to: 'baden', size: 4_000 },
      ],
    );
  });

  it('fights the player at the same time, each front region at the weakest enemy region next to it', () => {
    const state = warring(
      [
        ['CHE', 'DEU'],
        ['DEU', 'FRA'],
      ],
      { saarland: 14_000, baden: 50_000, basel: 5_000 },
    );

    expect(plan(state, rhine, 'DEU')).toEqual([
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
    expect(recruit(atWar(), rhine, 'DEU')).toEqual({ saarland: 900, baden: 2_520 });
  });

  it('rounds each region down, keeping the coins left over', () => {
    expect(recruit(funded(3_421_999), rhine, 'DEU')).toEqual({ saarland: 900, baden: 2_520 });
  });

  it('keeps each region to 1 % of its people', () => {
    expect(recruit(funded(1e9), rhine, 'DEU')).toEqual({ saarland: 10_000, baden: 28_000 });
  });

  it('recruits nothing behind the front', () => {
    const start = frugalGame(depth, 'FRA', 7);

    expect(
      recruit({ ...start, wars: [{ sides: ['DEU', 'FRA'], calmSince: 1 }] }, depth, 'DEU'),
    ).toEqual({ baden: 6_689 });
  });

  it('recruits on the front against an enemy other than the player', () => {
    expect(recruit(warring([['CHE', 'DEU']]), rhine, 'DEU')).toEqual({ baden: 3_420 });
  });

  it('recruits nothing without a region next to an enemy', () => {
    const state = atWar();
    const swiss: GameState = {
      ...state,
      wars: [{ sides: ['CHE', 'FRA'], calmSince: 1 }],
      countries: { ...state.countries, CHE: funds(1e9) },
    };
    const cutOff = { ...swiss, ownership: { ...swiss.ownership, alsace: 'DEU' } };

    expect(recruit(swiss, rhine, 'CHE')).toEqual({ basel: 2_000 });
    expect(recruit(cutOff, rhine, 'CHE')).toEqual({});
  });
});

describe('aiRecruits for the garrisons of the borders', () => {
  /** Germany on the Rhine with `treasury` coins, at war with no one or with the countries given. */
  const guarding = (
    army: Readonly<Record<RegionId, number>>,
    treasury = 15_200_000,
    ...wars: [CountryId, CountryId][]
  ): GameState => {
    const state = warring(wars, army);
    return { ...state, countries: { ...state.countries, DEU: funds(treasury) } };
  };

  it('mans an empty region next to another country for certain, to AI_GARRISON_SHARE of its people', () => {
    expect(AI_GARRISON_SHARE).toBe(0.004);
    expect(recruit(guarding({ saarland: 0, baden: 0 }), rhine, 'DEU')).toEqual({
      saarland: 4_000,
      baden: 11_200,
    });
  });

  it('mans a region against half the garrison of its strongest neighbour, each side at its strength', () => {
    // 15,000 of Alsace's 30,000 are worth 8,000 defenders of Saarland at 1.5 × 1.25, and 6,000 of
    // them behind a fort; Baden's share of its people stands above both.
    const state = guarding({ alsace: 30_000, saarland: 0, baden: 11_200 });

    expect(recruit(state, rhine, 'DEU')).toEqual({ saarland: 8_000 });
    expect(recruit({ ...state, forts: { saarland: 1 } }, rhine, 'DEU')).toEqual({
      saarland: 6_000,
    });
  });

  it('mans them up to twice as strongly from a treasury of 5 to 30 turns of income', () => {
    // An income of 3,800,000 with nobody under arms.
    const empty = (turns: number) => guarding({ saarland: 0, baden: 0 }, turns * 3_800_000);

    expect(recruit(empty(5), rhine, 'DEU')).toEqual({ saarland: 4_000, baden: 11_200 });
    expect(recruit(empty(17.5), rhine, 'DEU')).toEqual({ saarland: 6_000, baden: 16_800 });
    expect(recruit(empty(30), rhine, 'DEU')).toEqual({ saarland: 8_000, baden: 22_400 });
    expect(recruit(empty(300), rhine, 'DEU')).toEqual({ saarland: 8_000, baden: 22_400 });
  });

  it('tops up a garrison by a roll below the share of it that is missing', () => {
    const state = guarding({ saarland: 1_000 });

    expect(recruit(state, rhine, 'DEU', loaded(0.749))).toEqual({ saarland: 3_000 });
    expect(recruit(state, rhine, 'DEU', loaded(0.75))).toEqual({});
  });

  it('leaves alone a full garrison, and one behind the border', () => {
    const start = frugalGame(depth, 'FRA', 7);
    const rich = { ...start, countries: { ...start.countries, DEU: funds(1e9) } };

    expect(recruit(guarding({}), rhine, 'DEU', loaded(0))).toEqual({});
    expect(recruit(rich, depth, 'DEU', loaded(0))).toEqual({});
  });

  it('recruits no more than the treasury pays for and the income feeds', () => {
    expect(recruit(guarding({ saarland: 0, baden: 0 }, 5_500_000), rhine, 'DEU')).toEqual({
      saarland: 4_000,
      baden: 1_500,
    });
    // Taxes of 3,800,000 less the 205,405 that hold a welfare of 63 and the upkeep of 359,359 leave
    // 1,004 coins, the upkeep of 100.
    expect(recruit(guarding({ saarland: 0, baden: 359_359 }), rhine, 'DEU')).toEqual({
      saarland: 100,
    });
    expect(recruit(guarding({ saarland: 0, baden: 359_459 }), rhine, 'DEU')).toEqual({});
  });

  it('comes after the front, whose recruits count', () => {
    const atWar = (treasury: number) =>
      guarding({ saarland: 0, baden: 0 }, treasury, ['CHE', 'DEU']);

    expect(recruit(atWar(28_000_000), rhine, 'DEU')).toEqual({ baden: 28_000 });
    expect(recruit(atWar(30_000_000), rhine, 'DEU')).toEqual({ saarland: 2_000, baden: 28_000 });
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
    const start = frugalGame(rhine, 'FRA', 7);

    expect(
      aiFortify({ ...start, army: { ...start.army, alsace: 30_000 } }, rhine, 'DEU'),
    ).toBeUndefined();
  });
});

describe('aiEspionage', () => {
  /**
   * France on the Rhine with Germany spending `share` percent of its budget on spies, and the
   * level of the spies of each country for a border: two of them for Switzerland, three for the rest.
   */
  const spying = (
    share: number,
    levels: Readonly<Record<'DEU' | 'FRA' | 'CHE', number>>,
    wars: readonly War[] = [],
    treasury = 3_420_000,
  ): GameState => ({
    ...frugalGame(rhine, 'FRA', 7),
    wars,
    countries: {
      FRA: { ...funds(0), espionage: 3 * levels.FRA },
      DEU: {
        ...funds(treasury),
        shares: { ...NO_SHARES, espionage: share },
        espionage: 3 * levels.DEU,
      },
      CHE: { ...funds(0), espionage: 2 * levels.CHE },
    },
  });
  const seesAll = { DEU: 2, FRA: 1, CHE: 0 };
  const blindToFrance = { DEU: 1, FRA: 2, CHE: 0 };
  const blindToSwitzerland = { DEU: 1, FRA: 0, CHE: 1 };
  const withSwitzerland: readonly War[] = [{ sides: ['CHE', 'DEU'], calmSince: 1 }];

  it('starts from AI_ESPIONAGE_START', () => {
    expect(aiEspionage(frugalGame(rhine, 'FRA', 7), rhine, 'DEU')).toBe(1);
  });

  it('raises its share by AI_ESPIONAGE_STEP, rounded up, while a neighbour has as many spies a border or more', () => {
    expect(aiEspionage(spying(1, blindToFrance), rhine, 'DEU')).toBe(2);
    expect(aiEspionage(spying(4, blindToSwitzerland), rhine, 'DEU')).toBe(5);
  });

  it('keeps its share while it sees every neighbour at peace', () => {
    expect(aiEspionage(spying(3, seesAll), rhine, 'DEU')).toBe(3);
  });

  it('stays within AI_ESPIONAGE_PEACE with no enemy next to it', () => {
    expect(aiEspionage(spying(5, blindToFrance), rhine, 'DEU')).toBe(5);
    expect(aiEspionage(spying(20, seesAll), rhine, 'DEU')).toBe(5);
  });

  it('needs to see only its enemies next to it once it has one', () => {
    expect(aiEspionage(spying(8, blindToFrance, withSwitzerland, 1e9), rhine, 'DEU')).toBe(8);
  });

  it('lowers its share by the step while it sees its enemies and cannot pay the recruits of its front', () => {
    // Baden, the front against Switzerland, may recruit 28,000; the treasury pays for 3,420.
    expect(aiEspionage(spying(8, seesAll, withSwitzerland), rhine, 'DEU')).toBe(6);
  });

  it('raises its share against an enemy it does not see, up to AI_ESPIONAGE_WAR', () => {
    expect(aiEspionage(spying(8, blindToSwitzerland, withSwitzerland), rhine, 'DEU')).toBe(10);
    expect(aiEspionage(spying(18, blindToSwitzerland, withSwitzerland), rhine, 'DEU')).toBe(20);
  });

  it('counts an enemy away from its borders as peace', () => {
    // Switzerland borders Alsace and Baden; at war with a France that lost Alsace, it has no front.
    const state = spying(0, { DEU: 0, FRA: 0, CHE: 0 }, [{ sides: ['CHE', 'FRA'], calmSince: 1 }]);
    const cutOff = { ...state, ownership: { ...state.ownership, alsace: 'DEU' } };
    const swiss = { ...funds(0), shares: { ...NO_SHARES, espionage: 9 } };
    const paying = { ...cutOff, countries: { ...cutOff.countries, CHE: swiss } };

    expect(aiEspionage(cutOff, rhine, 'CHE')).toBe(1);
    expect(aiEspionage(paying, rhine, 'CHE')).toBe(5);
  });

  it('spends nothing without borders', () => {
    const start = frugalGame(rhine, 'FRA', 7);
    const conquered = { ...start, ownership: { ...start.ownership, basel: 'DEU' } };

    expect(aiEspionage(conquered, rhine, 'CHE')).toBe(0);
  });
});

describe('aiShares', () => {
  /** What Germany, blind and at war with Switzerland, spends after `shares`, by a roll of `value`. */
  const spends = (shares: Shares, value = 0.5): Shares => {
    const state = { ...warring([['CHE', 'DEU']]) };
    const countries = { ...state.countries, DEU: { ...funds(0), shares } };
    return aiShares({ ...state, countries }, rhine, 'DEU', loaded(value));
  };

  it('keeps the share for welfare, and plans the spies and then culture in the room left', () => {
    expect(spends({ welfare: 10, espionage: 8, culture: 40, training: 0 })).toEqual({
      welfare: 10,
      espionage: 10,
      // An aim of six tenths of 10 % at war, of the 80 % left.
      culture: Math.round(40 + 0.2 * (6 * 0.8 - 40)),
      // A fifth of the way to its aim of 6.
      training: 1,
    });
    expect(spends({ welfare: 95, espionage: 5, culture: 0, training: 0 }, 1 - 2 ** -32)).toEqual({
      welfare: 95,
      espionage: 5,
      culture: 0,
      training: 0,
    });
  });
});

describe('cultureAim', () => {
  /** Germany on the Rhine with both its regions manned, changed by `values` and `state`. */
  const germany = (
    values: Partial<CountryState> = {},
    state: Partial<GameState> = {},
    army: Readonly<Record<RegionId, number>> = {},
  ): number => {
    const start = warring([], army);
    return cultureAim(
      {
        ...start,
        ...state,
        countries: { ...start.countries, DEU: { ...funds(0), ...values } },
      },
      rhine,
      'DEU',
    );
  };
  const start = frugalGame(rhine, 'FRA', 7);

  it('is a fifth of the most for a country liked best at home, a clean name and no riches', () => {
    expect(germany()).toBe(10);
  });

  it('rises with the attitudes towards other countries and with a bad reputation, up to 50 %', () => {
    const half = { DEU: 30, FRA: 30 };
    const mixed = { attitudes: { ...start.attitudes, saarland: half, baden: half } };

    expect(germany({}, mixed)).toBeCloseTo(50 * (0.2 + 0.8 * 0.5));
    expect(germany({ reputation: -40 })).toBeCloseTo(50 * (0.2 + 0.8 * 0.4));
    expect(germany({ reputation: -40 }, mixed)).toBeCloseTo(50 * (0.2 + 0.8 * 0.9));
    expect(germany({ reputation: -80 }, mixed)).toBe(50);
  });

  it('rises with a better life than the neighbours lead, twice as much, and not with a worse one', () => {
    const { countries } = warring([]);
    const lives = (deu: number, che: number) => {
      const state = {
        ...warring([]),
        countries: {
          ...countries,
          DEU: { ...funds(0), welfare: deu },
          CHE: { ...funds(0), welfare: che },
        },
      };
      return cultureAim(state, rhine, 'DEU');
    };

    // France lives at 63: a lead of 17 over it and of 37 over Switzerland, 27 on average.
    expect(lives(80, 43)).toBeCloseTo(50 * (0.2 + 0.8 * 0.54));
    expect(lives(63, 43)).toBeCloseTo(50 * (0.2 + 0.8 * 0.2));
    expect(lives(50, 90)).toBeCloseTo(10);
  });

  it('rises with a treasury of 5 to 30 turns of its budget, half as much', () => {
    // 3,800,000 of taxes less the upkeep of 38,000 soldiers.
    const income = 3_420_000;

    expect(germany({ treasury: 5 * income })).toBe(10);
    expect(germany({ treasury: 17.5 * income })).toBeCloseTo(50 * (0.2 + 0.8 * 0.25));
    expect(germany({ treasury: 300 * income })).toBeCloseTo(50 * (0.2 + 0.8 * 0.5));
  });

  it('is six tenths of itself at war', () => {
    expect(germany({}, { wars: [{ sides: ['CHE', 'DEU'], calmSince: 1 }] })).toBeCloseTo(6);
  });

  it('gives way to the soldiers the borders lack, by their price against the means', () => {
    // 15,200,000 coins of recruits against ten turns of 3,800,000.
    const share = 1 - 15.2 / (15.2 + 38);

    expect(germany({}, {}, { saarland: 0, baden: 0 })).toBeCloseTo(10 * share);
    // With nothing left by the army, and nothing in the treasury, no coin is left for culture.
    expect(germany({}, {}, { saarland: 0, baden: 380_000 })).toBe(0);
  });
});

describe('aiCulture', () => {
  /** What Germany, whose aim is 10 %, spends after `culture` percent, by a roll of `value`. */
  const spends = (culture: number, value: number, room = 100): number => {
    const state = warring([]);
    const countries = {
      ...state.countries,
      DEU: { ...funds(0), shares: { ...NO_SHARES, culture } },
    };
    return aiCulture({ ...state, countries }, rhine, 'DEU', room, loaded(value));
  };

  it('goes a fifth of the way to its aim in whole percents', () => {
    expect(spends(0, 0.5)).toBe(2);
    expect(spends(10, 0.5)).toBe(10);
    expect(spends(40, 0.5)).toBe(34);
  });

  it('aims at its part of the room the other shares leave, and never takes more', () => {
    expect(spends(5, 0.5, 50)).toBe(5);
    expect(spends(30, 0.5, 50)).toBe(25);
    expect(spends(40, 1 - 2 ** -32, 20)).toBe(20);
  });

  it('strays by up to 10 either way, and never below nothing', () => {
    expect(spends(40, 0)).toBe(24);
    expect(spends(40, 1 - 2 ** -32)).toBe(44);
    expect(spends(0, 0)).toBe(0);
  });

  it('is nothing for a country without land, which rolls nothing', () => {
    const state = warring([]);
    const dice = new Dice(7);
    const fallen = { ...state, ownership: { ...state.ownership, basel: 'DEU' } };

    expect(aiCulture(fallen, rhine, 'CHE', 100, dice)).toBe(0);
    expect(dice.seed).toBe(7);
  });
});

describe('welfareAim', () => {
  /**
   * What the aim of Germany on the Rhine, both its regions manned, changed by `values`, `state` and
   * `army`, comes to in percent of all it collects.
   */
  const germany = (
    values: Partial<CountryState> = {},
    state: Partial<GameState> = {},
    army: Readonly<Record<RegionId, number>> = {},
  ): number => {
    const start = warring([], army);
    const countries = { ...start.countries, DEU: { ...funds(0), ...values } };
    const changed = { ...start, ...state, countries };
    const { collected, disposable } = budget(changed, rhine, 'DEU');
    return (welfareAim(changed, rhine, 'DEU') * disposable) / collected;
  };

  it('is what holds the welfare of a country, and 5 % for its growth, of all it collects', () => {
    expect(germany({ welfare: 40 })).toBeCloseTo(10 / 3 + 5);
    expect(germany({ welfare: 60 })).toBeCloseTo(5 + 5);
    expect(germany({ welfare: 80 })).toBeCloseTo(10 + 5);
  });

  it('is 25 % of it at most', () => {
    expect(germany({ welfare: 91 })).toBeCloseTo(25);
    expect(germany({ welfare: 100 })).toBeCloseTo(25);
  });

  it('leaves six tenths for the growth at war, and all that holds the welfare', () => {
    const wars: GameState['wars'] = [{ sides: ['CHE', 'DEU'], calmSince: 1 }];

    expect(germany({ welfare: 60 }, { wars })).toBeCloseTo(5 + 3);
  });

  it('gives the growth up to the soldiers the borders lack, and never what holds the welfare', () => {
    const open = germany({ welfare: 60 }, {}, { saarland: 0, baden: 0 });
    // An army that eats nine tenths of the 3,446,712 coins of taxes.
    const poor = germany({ welfare: 60 }, {}, { saarland: 0, baden: 310_000 });

    expect(open).toBeLessThan(10);
    expect(poor).toBeLessThan(open);
    expect(poor).toBeGreaterThan(5);
  });

  it('is all of what is left where the army leaves less than that', () => {
    // 120,000 coins of 3,800,000.
    const start = warring([], { baden: 360_000 });

    expect(welfareAim(start, rhine, 'DEU')).toBe(100);
  });
});

describe('aiWelfare', () => {
  /** What Germany, whose aim is 16 %, spends after `welfare` percent, by a roll of `value`. */
  const spends = (welfare: number, value: number): number => {
    const state = warring([]);
    const countries = {
      ...state.countries,
      DEU: { ...funds(0), welfare: 80, shares: { ...NO_SHARES, welfare } },
    };
    return aiWelfare({ ...state, countries }, rhine, 'DEU', loaded(value));
  };

  it('goes a fifth of the way to its aim in whole percents', () => {
    expect(spends(5, 0.5)).toBe(7);
    expect(spends(15, 0.5)).toBe(15);
    expect(spends(40, 0.5)).toBe(35);
  });

  it('strays by up to 3 either way, and never below nothing', () => {
    expect(spends(15, 0)).toBe(12);
    expect(spends(15, 1 - 2 ** -32)).toBe(18);
    expect(spends(0, 0)).toBe(0);
  });

  it('is nothing for a country without land, which rolls nothing', () => {
    const start = frugalGame(rhine, 'FRA', 7);
    const fallen = { ...start, ownership: { ...start.ownership, basel: 'DEU' } };
    const dice = loaded(0.5);
    let rolls = 0;
    const roll = dice.roll.bind(dice);
    dice.roll = () => (rolls++, roll());

    expect(aiWelfare(fallen, rhine, 'CHE', dice)).toBe(0);
    expect(rolls).toBe(0);
  });

  it("sets every other country's share as the turn ends, and leaves the player's", () => {
    const { state } = endTurn(newGame(rhine, 'FRA', 7), rhine);

    expect(state.countries.FRA?.shares.welfare).toBe(6);
    // An aim of up to 11.6 % from 6 %, a fifth of the way, within 3 of it either way.
    expect(state.countries.DEU?.shares.welfare).toBeGreaterThanOrEqual(3);
    expect(state.countries.DEU?.shares.welfare).toBeLessThanOrEqual(10);
  });
});

describe('aiDeclarations', () => {
  /** France on the Rhine at peace, with `army` changed and known to every country. */
  const atPeace = (army: Readonly<Record<RegionId, number>>): GameState => warring([], army);
  /** The state with the relations of each pair given. */
  const related = (
    state: GameState,
    ...relations: [sides: Relation['sides'], value: number][]
  ): GameState => ({
    ...state,
    relations: relations.map(([sides, value]) => standing(...sides, value)),
  });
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

  it('rolls for no war on one it made peace with of late', () => {
    const since = (peaceSince: number, turn: number) => {
      const relations = [{ ...standing('DEU', 'FRA', 0), peaceSince }];
      return aiDeclarations({ ...open, turn, relations }, rhine, loaded(0)).rolls;
    };

    // The state is that of the turn that begins, the roll still of the one that ends.
    expect(since(2, 2 + TRUCE_TURNS)).toEqual([]);
    expect(since(2, 3 + TRUCE_TURNS)).toHaveLength(1);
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

  it('rolls against a chance its own reputation restrains, steeply and never to nothing', () => {
    const chance = (reputation: number, relations = 0): number | undefined => {
      const state = related(open, [['DEU', 'FRA'], relations]);
      const countries = { ...state.countries, DEU: { ...funds(0), reputation } };
      return aiDeclarations({ ...state, countries }, rhine, loaded(1)).rolls[0]?.chance;
    };

    expect(AI_RESTRAINT_FLOOR).toBe(0.05);
    expect(chance(0)).toBe(WAR_CHANCE);
    expect(chance(-50)).toBe(WAR_CHANCE / 4);
    expect(chance(-70)).toBeCloseTo(WAR_CHANCE * 0.09);
    expect(chance(-80)).toBe(WAR_CHANCE * AI_RESTRAINT_FLOOR);
    expect(chance(-100)).toBe(WAR_CHANCE * AI_RESTRAINT_FLOOR);
    expect(chance(-50, -100)).toBe(declarationChance(-100) / 4);
    expect(chance(-100, 50)).toBe(0);
  });

  it('rolls against what its share of culture leaves of the chance', () => {
    const rolled = (values: Partial<CountryState>) => {
      const countries = { ...open.countries, DEU: { ...funds(0), ...values } };
      return aiDeclarations({ ...open, countries }, rhine, loaded(1)).rolls[0];
    };
    const chance = (values: Partial<CountryState>) => rolled(values)?.chance;

    const shares = { ...NO_SHARES, culture: 40 };
    expect(rolled({ shares })?.culture).toBe(40);
    expect(rolled({})).not.toHaveProperty('culture');
    expect(chance({ shares })).toBeCloseTo(WAR_CHANCE * 0.6 ** 2);
    expect(chance({ shares, reputation: -50 })).toBeCloseTo((WAR_CHANCE / 4) * 0.6 ** 2);
    expect(chance({ shares: { ...NO_SHARES, culture: 100 } })).toBe(0);
  });

  describe('of a country with a hoard', () => {
    /** Germany's roll with a treasury of so many turns of its taxes. */
    const rolled = (turns: number, relations: number, from = open) => {
      const state = related(from, [['DEU', 'FRA'], relations]);
      const treasury = turns * budget(state, rhine, 'DEU').taxes;
      const countries = { ...state.countries, DEU: funds(treasury) };
      return aiDeclarations({ ...state, countries }, rhine, loaded(1)).rolls[0];
    };
    const chance = (...given: Parameters<typeof rolled>) => rolled(...given)?.chance;

    it('rises with the hoard from AI_HOARD_FROM turns of its taxes to AI_HOARD_BOLDNESS times at AI_HOARD_FULL', () => {
      const usual = declarationChance(20);

      expect(chance(0, 20)).toBe(usual);
      expect(chance(AI_HOARD_FROM, 20)).toBeCloseTo(usual, 12);
      expect(chance((AI_HOARD_FROM + AI_HOARD_FULL) / 2, 20)).toBeCloseTo(
        (usual * (1 + AI_HOARD_BOLDNESS)) / 2,
        12,
      );
      expect(chance(AI_HOARD_FULL, 20)).toBeCloseTo(usual * AI_HOARD_BOLDNESS, 12);
      expect(chance(10 * AI_HOARD_FULL, 20)).toBeCloseTo(usual * AI_HOARD_BOLDNESS, 12);
    });

    it('leaves a war to chance at the worst relations, and none on a friend', () => {
      expect(declarationChance(-100) * AI_HOARD_BOLDNESS).toBeGreaterThan(AI_WAR_CHANCE_MOST);
      expect(chance(AI_HOARD_FULL, -100)).toBe(AI_WAR_CHANCE_MOST);
      expect(chance(AI_HOARD_FULL, 50)).toBe(0);
    });

    it('comes with the hoard it was raised by, and with none where nothing raised it', () => {
      expect(rolled(AI_HOARD_FROM + 5, 20)?.hoard).toBeCloseTo(AI_HOARD_FROM + 5, 9);
      expect(rolled(AI_HOARD_FROM - 5, 20)).not.toHaveProperty('hoard');
    });

    it('takes no few coins beside an army that eats the budget for a hoard', () => {
      const armed = { ...open, army: { ...open.army, saarland: 500_000 } };

      expect(budget(armed, rhine, 'DEU').disposable).toBeLessThan(0);
      expect(chance(1, 20, armed)).toBe(declarationChance(20));
    });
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
    // The same three pairs: Switzerland hostile to France and closer to Germany, which has no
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
  const start = frugalGame(rhine, 'FRA', 7);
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
  const at = (...wars: War[]): GameState => ({ ...frugalGame(rhine, 'FRA', 7), turn: 5, wars });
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

  it('draws nothing for a war a side of which fights for a goal', () => {
    const ending = (goals: Record<CountryId, Goal>) =>
      settle(at({ sides: ['CHE', 'DEU'], calmSince: 1, goals })).rolls.length > 0;

    expect(ending({ CHE: { over: 2 }, DEU: { region: 'basel', since: 2 } })).toBe(false);
    expect(ending({ CHE: { ally: 'FRA' }, DEU: { over: 2 } })).toBe(false);
    expect(ending({ CHE: { over: 2 }, DEU: { over: 5 } })).toBe(true);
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
