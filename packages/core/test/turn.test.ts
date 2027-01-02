import { describe, expect, it, vi } from 'vitest';

import { AI_PEACE_CHANCE, sidesOf, WAR_CHANCE } from '../src/game.ts';
import {
  budget,
  CAPTURE_GRIEVANCE,
  enemies,
  endTurn,
  FORT_PRICE,
  fortify,
  giveOrder,
  GRIEVANCE_HEALING,
  isDefeated,
  makePeace,
  NO_SHARES,
  orderTargets,
  relationsBetween,
  REPUTATION_CONQUEST_COST,
  REPUTATION_HEALING,
  REPUTATION_WAR_COST,
  setRecruitment,
  setShares,
  SHARED_ENEMY_GAIN,
  WAR_GRIEVANCE,
  mustered,
} from '../src/index.ts';
import type {
  Battle,
  CountryId,
  GameState,
  RegionId,
  Relation,
  Shares,
  Turn,
  War,
  World,
} from '../src/index.ts';
import { france as world, frugalGame, funds, rhine, seeing, standing } from './worlds.ts';

// Trade has tests of its own in `trade.test.ts`; without it the coins here stay round.
vi.mock('../src/trade.ts', async (original) => ({
  ...(await original<object>()),
  tradePartners: () => [],
}));

/** The state a turn of the France world ends in. */
const play = (state: GameState): GameState => endTurn(state, world).state;

const turns = (state: GameState, count: number): GameState =>
  Array.from({ length: count }).reduce<GameState>((next) => play(next), state);

/**
 * What `state` leaves the treasury of a `country` the AI plays by the shares it spent as the turn
 * ended in `after`, which holds its share for welfare of the next turn already.
 */
const incomeOf = (state: GameState, after: GameState, map: World, country: CountryId): number => {
  const values = state.countries[country] ?? funds(0);
  const shares = {
    ...(after.countries[country] ?? values).shares,
    welfare: values.shares.welfare,
  };
  const countries = { ...state.countries, [country]: { ...values, shares } };
  return budget({ ...state, countries }, map, country).income;
};

/** A game of France with Normandy holding a third of Bavaria's garrison: Germany stays at peace. */
const guarded = (): GameState => {
  const start = frugalGame(world, 'FRA', 7);
  return { ...start, army: { ...start.army, normandy: 17_500 } };
};

describe('endTurn', () => {
  it('moves the game one turn on and grows every region', () => {
    const next = play(frugalGame(world, 'FRA', 7));
    const { brittany = 0, bavaria = 0 } = next.population;

    expect(next.turn).toBe(2);
    expect(next.country).toBe('FRA');
    expect(brittany).toBeGreaterThan(3_400_000);
    expect(bavaria).toBeGreaterThan(13_100_000);
  });

  it('tells the growth of every region', () => {
    const { state, growth } = endTurn(frugalGame(world, 'FRA', 7), world);

    expect(Object.keys(growth)).toEqual([...world.regions.keys()]);
    expect(state.population.bavaria).toBeCloseTo(13_100_000 + (growth['bavaria'] ?? 0), 6);
  });

  it('leaves the state it was given unchanged', () => {
    const start = frugalGame(world, 'FRA', 7);

    play(start);

    expect(start).toEqual(frugalGame(world, 'FRA', 7));
  });

  it('brings every detachment to its target and clears the orders', () => {
    const ordered = giveOrder(frugalGame(world, 'FRA', 7), world, {
      from: 'brittany',
      to: 'normandy',
      size: 5_000,
    });

    const next = play(ordered);

    expect(next.army).toEqual({
      brittany: 8_600,
      normandy: 5_000,
      corsica: 1_400,
      bavaria: 52_400,
      alsace: 30_000,
    });
    expect(next.orders).toEqual([]);
  });

  it('keeps the state plain data that survives JSON', () => {
    const ordered = giveOrder(frugalGame(world, 'FRA', 7), world, {
      from: 'brittany',
      to: 'normandy',
      size: 1,
    });
    const state = turns(ordered, 7);

    expect(JSON.parse(JSON.stringify(state))).toEqual(state);
  });
});

describe('battles in endTurn', () => {
  /**
   * France with `normandy` soldiers in Normandy next to Germany's one region, Bavaria, with its
   * 52,400 or `bavaria`, and the forts given. A German has a strength of 1.5 × 1.25 there, and with
   * nowhere to go the garrison fights to the end. Nobody has a coin.
   */
  const armed = (
    normandy: number,
    { bavaria = 52_400, forts = {} }: { bavaria?: number; forts?: GameState['forts'] } = {},
  ): GameState => {
    const start = frugalGame(world, 'FRA', 7);
    return {
      ...start,
      army: { ...start.army, normandy, bavaria },
      forts,
      countries: { FRA: funds(0), DEU: funds(0) },
    };
  };
  const attack = (state: GameState, from: string, size: number): GameState =>
    giveOrder(state, world, { from, to: 'bavaria', size });

  it('leaves both armies in a region that is fought for, and goes on in the next turn', () => {
    // 104,650 against a worth of 98,250: each side loses an eighth of their sum, 25,362.5.
    // Germany pays its soldiers from its treasury: a region that is fought for pays no taxes.
    const paid = { ...armed(104_650), countries: { FRA: funds(0), DEU: funds(900_000) } };
    const turn = endTurn(attack(paid, 'normandy', 104_650), world);

    expect(turn.battles).toEqual<Battle[]>([
      {
        region: 'bavaria',
        attacker: 'FRA',
        defender: 'DEU',
        attackers: 104_650,
        defenders: 52_400,
        attackersLeft: 79_287,
        defendersLeft: 38_873,
        captured: false,
        goesOn: true,
        fort: 0,
        attackerStrength: 1,
        defenderStrength: 1.875,
        attackerTraining: 0,
        defenderTraining: 0,
      },
    ]);
    expect(turn.state.ownership.bavaria).toBe('DEU');
    expect(turn.state.abroad).toEqual({ bavaria: { FRA: 79_287 } });
    expect([turn.state.army.normandy, turn.state.army.bavaria]).toEqual([0, 38_873]);
    expect(endTurn(turn.state, world).battles).toMatchObject([
      { region: 'bavaria', attacker: 'FRA', attackers: 79_287 },
    ]);
  });

  it('captures a region once none of its garrison is left, the attackers its garrison', () => {
    const { state: next, growth } = endTurn(
      attack(armed(15_000, { bavaria: 1_000 }), 'normandy', 15_000),
      world,
    );

    expect(next.ownership.bavaria).toBe('FRA');
    // Then 13,100 partisans at 1 fall on the garrison at 1.5, for Germany, which has no other region.
    expect(next.army.bavaria).toBe(15_000 - 1_875 - 8_733);
    expect(next.army.normandy).toBe(0);
    expect(next.abroad).toEqual({});
    expect(next.population.bavaria).toBe(13_086_900 + (growth['bavaria'] ?? 0));
  });

  it('sends attackers the garrison outweighs home to the largest garrison next to it', () => {
    // 15,000 against a worth of 98,250: each side loses 14,156.25.
    const { state, battles } = endTurn(attack(armed(15_000), 'normandy', 15_000), world);

    expect(battles).toMatchObject([{ attackersLeft: 843, captured: false, goesOn: false }]);
    expect(state.army).toMatchObject({ normandy: 0, alsace: 30_843, bavaria: 44_850 });
    expect(state.abroad).toEqual({});
  });

  it('takes the strength of the defenders from their fort, which stands while they fight', () => {
    const { state, battles } = endTurn(
      attack(armed(110_000, { forts: { bavaria: 2 } }), 'normandy', 110_000),
      world,
    );

    // 52,400 at 2.5 × 1.25 are worth 163,750: each side loses 34,218.75.
    expect(battles).toMatchObject([{ fort: 2, attackersLeft: 75_781, defendersLeft: 41_450 }]);
    expect(state.forts).toEqual({ bavaria: 2 });
  });

  it('gathers the detachments of a turn into one army, whichever region they come from', () => {
    const { battles } = endTurn(
      attack(attack(armed(75_000), 'normandy', 75_000), 'alsace', 30_000),
      world,
    );

    expect(battles.map(({ attackers }) => attackers)).toEqual([105_000]);
  });

  it('reinforces an army that fights there already, and lets a part of it withdraw', () => {
    const fighting: GameState = {
      ...armed(20_000),
      wars: [{ sides: ['DEU', 'FRA'], calmSince: 1 }],
      abroad: { bavaria: { FRA: 80_000 } },
    };
    const withdrawn = giveOrder(fighting, world, { from: 'bavaria', to: 'alsace', size: 30_000 });

    expect(endTurn(attack(fighting, 'normandy', 20_000), world).battles).toMatchObject([
      { attackers: 100_000 },
    ]);
    expect(endTurn(withdrawn, world).battles).toMatchObject([{ attackers: 50_000 }]);
    expect(play(withdrawn).army.alsace).toBe(60_000);
  });

  it('ends a battle its attackers have all withdrawn from', () => {
    const fighting: GameState = {
      ...armed(0),
      wars: [{ sides: ['DEU', 'FRA'], calmSince: 1 }],
      abroad: { bavaria: { FRA: 80_000 } },
    };
    const turn = endTurn(
      giveOrder(fighting, world, { from: 'bavaria', to: 'normandy', size: 80_000 }),
      world,
    );

    expect(turn.battles).toEqual([]);
    expect(turn.state.abroad).toEqual({});
    expect(turn.state.army.normandy).toBe(80_000);
  });

  it('hands over a region its garrison has marched out of, its fort whole', () => {
    const besieged: GameState = {
      ...armed(9_000, { bavaria: 0, forts: { normandy: 2 } }),
      wars: [{ sides: ['DEU', 'FRA'], calmSince: 1 }],
      abroad: { normandy: { DEU: 100_000 } },
    };
    const { state, battles } = endTurn(
      giveOrder(besieged, world, { from: 'normandy', to: 'brittany', size: 9_000 }),
      world,
    );

    expect(battles).toMatchObject([{ defenders: 0, attackersLeft: 100_000, captured: true }]);
    expect(state.ownership.normandy).toBe('DEU');
    expect(state.army.brittany).toBe(22_600);
    expect(state.forts).toEqual({ normandy: 2 });
  });

  it('turns an attack on a region an earlier order took empty into a reinforcement', () => {
    const next = play(
      attack(attack(armed(10_000, { bavaria: 0 }), 'normandy', 10_000), 'alsace', 30_000),
    );

    expect(next.ownership.bavaria).toBe('FRA');
    // Less the 8,733 Germany's partisans cost them.
    expect(next.army.bavaria).toBe(40_000 - 8_733);
    expect(next.army.alsace).toBe(0);
  });

  it('lets a captured region send orders from the next turn', () => {
    const next = play(attack(armed(15_000, { bavaria: 1_000 }), 'normandy', 15_000));

    expect(orderTargets(next, world, 'bavaria')).toEqual(['normandy', 'alsace']);
  });

  it('razes the fort of a region taken from its garrison', () => {
    const forts = { bavaria: 1, alsace: 2 };
    const stormed = play(attack(armed(20_000, { bavaria: 1_000, forts }), 'normandy', 20_000));

    expect(stormed.ownership.bavaria).toBe('FRA');
    expect(stormed.forts).toEqual({ alsace: 2 });
  });

  it('hands the fort of a region taken empty to its taker whole', () => {
    const next = play(
      attack(armed(20_000, { bavaria: 0, forts: { bavaria: 3 } }), 'normandy', 20_000),
    );

    expect(next.ownership.bavaria).toBe('FRA');
    expect(next.forts).toEqual({ bavaria: 3 });
  });
});

describe('forts in endTurn', () => {
  /**
   * France and Germany at war, Germany seeing Normandy's 12,000, worth 22,500 on French land and
   * 30,000 behind a fort, half of Bavaria's 52,400 between them.
   */
  const threatened = (): GameState => {
    const start = frugalGame(world, 'FRA', 7);
    return seeing(
      {
        ...start,
        wars: [{ sides: ['DEU', 'FRA'], calmSince: 1 }],
        army: { ...start.army, normandy: 12_000 },
      },
      'DEU',
    );
  };

  it("raises the player's forts ordered, paid, and clears the orders", () => {
    const next = play(fortify(guarded(), 'brittany'));

    expect(next.forts).toEqual({ brittany: 1 });
    expect(next.fortifying).toEqual([]);
    expect(next.countries.FRA?.treasury).toBe(
      (play(guarded()).countries.FRA?.treasury ?? 0) - FORT_PRICE,
    );
  });

  it('raises them before the queues run, so that they stand in the battles of the turn', () => {
    const open = endTurn(threatened(), world);
    const fortified = endTurn(fortify(threatened(), 'normandy'), world);

    expect(open.battles).toMatchObject([{ fort: 0, defenderStrength: 1.875 }]);
    expect(fortified.battles).toMatchObject([{ fort: 1, defenderStrength: 2.5 }]);
    expect(fortified.state.forts).toEqual({ normandy: 1 });
  });

  it('raises no fort of the AI beside an army that has not left yet, a peace broken in its own turn or not', () => {
    const war: GameState = {
      ...onTheRhine({ alsace: 100_000, saarland: 0, baden: 10_000 }, ['DEU']),
      turn: 5,
      abroad: { baden: { FRA: 20_000 } },
    };
    const rich = { ...war, countries: { ...war.countries, DEU: funds(50_000_000) } };
    const broken = order(makePeace(rich, 'DEU'), 'lorraine', 'saarland', 1);

    for (const state of [rich, broken]) {
      const turn = endTurn(state, rhine);
      expect(turn.battles).toContainEqual(expect.objectContaining({ region: 'baden', fort: 0 }));
      expect(turn.state.forts.baden).toBeUndefined();
    }
  });

  it('raises a fort of the AI where a neighbour outnumbers it, from the state as the turn began', () => {
    const start = frugalGame(world, 'FRA', 7);
    // Half of Normandy's 120,000 outnumbers the 56,250 Bavaria's 30,000 are worth.
    const exposed = seeing(
      { ...start, army: { ...start.army, normandy: 120_000, bavaria: 30_000 } },
      'DEU',
    );

    expect(endTurn(exposed, world).state.forts).toEqual({ bavaria: 1 });
  });
});

describe('income in endTurn', () => {
  const start = frugalGame(world, 'FRA', 7);
  const broke = { FRA: funds(0), DEU: funds(0) };

  it("adds every country's income to its treasury, less its shares for spies and culture, the countries at peace too", () => {
    const peace = guarded();
    const next = play(peace);
    const last = play(next);

    // Germany's spies start at 1 % of its budget and see France, which pays none.
    expect(next.countries.DEU?.shares.espionage).toBe(1);
    expect(last.countries.DEU?.shares.espionage).toBe(1);

    expect(next.countries.FRA?.treasury).toBe(
      (peace.countries.FRA?.treasury ?? 0) + budget(peace, world, 'FRA').income,
    );
    expect(next.countries.DEU?.treasury).toBe(
      budget(peace, world, 'DEU').income + incomeOf(peace, next, world, 'DEU'),
    );
    expect(last.countries.DEU?.treasury).toBe(
      budget(peace, world, 'DEU').income +
        incomeOf(peace, next, world, 'DEU') +
        incomeOf(next, last, world, 'DEU'),
    );
  });

  it('counts the regions and soldiers after the battles and the people before they grow', () => {
    const armed = {
      ...start,
      countries: broke,
      army: { ...start.army, normandy: 15_000, bavaria: 1_000 },
    };

    const next = play(giveOrder(armed, world, { from: 'normandy', to: 'bavaria', size: 15_000 }));

    // Bavaria's 13,100,000 people less 13,100 partisans pay France, and of the 15,000 who took it
    // 13,125 are left by the battle and 4,392 by the partisans.
    expect(next.countries.FRA?.treasury).toBe(8_940_000 + 13_086_900 - (45_000 + 4_392) * 10);
    expect(next.countries.DEU).toMatchObject({ treasury: 0, espionage: 0 });
  });

  it("tells the budget the player's country was paid by, once the battles are over", () => {
    const armed = {
      ...start,
      countries: broke,
      army: { ...start.army, normandy: 15_000, bavaria: 1_000 },
    };

    const { state, paid } = endTurn(
      giveOrder(armed, world, { from: 'normandy', to: 'bavaria', size: 15_000 }),
      world,
    );

    expect(paid?.taxes).toBe(8_940_000 + 13_086_900);
    expect(paid?.upkeep).toBe((45_000 + 4_392) * 10);
    expect(paid?.income).toBe(state.countries.FRA?.treasury);
  });
});

describe('a deficit in endTurn', () => {
  const start = guarded();
  const { disposable } = budget(start, world, 'FRA');
  /** France with `treasury` as the turn ends, its shares `over` a budget or not. */
  const spending = (treasury: number, shares: Shares) =>
    endTurn(
      { ...start, countries: { ...start.countries, FRA: { ...funds(treasury), shares } } },
      world,
    );
  const over = { welfare: 30, espionage: 10, culture: 50, training: 40 };

  it('is paid from the treasury and leaves the shares as they are', () => {
    const turn = spending(disposable, over);

    expect(turn.state.countries.FRA?.treasury).toBeCloseTo(disposable * 0.7);
    expect(turn.state.countries.FRA?.shares).toEqual(over);
  });

  it('is paid with the last coin of the treasury', () => {
    const turn = spending(disposable * 0.3, over);

    expect(turn.state.countries.FRA?.treasury).toBeCloseTo(0);
    expect(turn.state.countries.FRA?.shares).toEqual(over);
  });

  it('is brought down to nothing by the shares that give way once the treasury cannot pay it', () => {
    const turn = spending(disposable * 0.2, { ...over, training: 60 });
    const left = { welfare: 0, espionage: 0, culture: 40, training: 60 };
    const spent = spending(disposable * 0.2, left);

    expect(turn.state.countries.FRA).toEqual(spent.state.countries.FRA);
    expect(turn.paid).toEqual(spent.paid);
    expect(turn.state.countries.FRA).toMatchObject({
      treasury: disposable * 0.2,
      shares: left,
    });
    expect(turn.deserters).toBe(0);
  });

  it('sends soldiers home only once no share spends anything', () => {
    const armed = {
      ...start,
      countries: { ...start.countries, FRA: { ...funds(0), shares: over } },
      army: { ...start.army, normandy: 1_000_000 },
    };
    const frugal = { ...armed, countries: { ...armed.countries, FRA: funds(0) } };

    const turn = endTurn(armed, world);

    expect(turn.deserters).toBeGreaterThan(0);
    expect(turn.deserters).toBe(endTurn(frugal, world).deserters);
    expect(turn.state.countries.FRA?.shares).toEqual({ ...over, espionage: 0, welfare: 10 });
  });
});

describe('desertion in endTurn', () => {
  const start = frugalGame(world, 'FRA', 7);
  const broke = { FRA: funds(0), DEU: funds(0) };
  // France's 8,940,000 coins of taxes against 10,450,000 of upkeep: 151,000 soldiers go unpaid.
  const armed = { ...start, countries: broke, army: { ...start.army, normandy: 1_000_000 } };

  it('sends the soldiers a treasury in debt cannot pay home, in proportion to the garrisons, the remainder from the largest, and clears the debt', () => {
    const turn = endTurn(armed, world);

    expect(turn.deserters).toBe(151_000);
    expect(turn.state.countries.FRA?.treasury).toBe(0);
    expect(turn.state.countries.DEU?.treasury).toBe(incomeOf(armed, turn.state, world, 'DEU'));
    expect(turn.state.army).toEqual({
      brittany: 13_600 - 1_965,
      normandy: 1_000_000 - 144_498,
      corsica: 1_400 - 202,
      bavaria: 52_400,
      alsace: 30_000 - 4_335,
    });
  });

  it('brings the deserters back to the people of their regions before the people grow', () => {
    const { state, growth } = endTurn(armed, world);

    expect(state.population.normandy).toBeCloseTo(
      3_300_000 + 144_498 + (growth['normandy'] ?? 0),
      6,
    );
  });

  it('rounds the soldiers it cannot pay up', () => {
    const taxed = { ...armed, population: { ...armed.population, corsica: 340_005 } };

    expect(endTurn(taxed, world).deserters).toBe(151_000);
  });

  it('pays the whole debt with deserters when the treasury had some coins left', () => {
    const saved = { ...armed, countries: { ...broke, FRA: funds(10_005) } };

    const turn = endTurn(saved, world);

    expect(turn.deserters).toBe(150_000);
    expect(turn.state.countries.FRA?.treasury).toBe(0);
  });

  it('tells as paid the upkeep the coins there were covered, and not what the deserters were owed', () => {
    const saved = { ...armed, countries: { ...broke, FRA: funds(10_005) } };

    expect(endTurn(armed, world).paid).toMatchObject({
      upkeep: 8_940_000,
      disposable: 0,
      income: 0,
    });
    expect(endTurn(saved, world).paid).toMatchObject({
      upkeep: 8_950_005,
      disposable: -10_005,
      income: -10_005,
    });
  });

  it("lets every country in debt lose its own soldiers, and counts the player's only", () => {
    const germanArmy = { ...start, countries: broke, army: { ...start.army, bavaria: 2_000_000 } };

    const turn = endTurn(germanArmy, world);

    expect(turn.deserters).toBe(0);
    expect(turn.state.army.bavaria).toBe(2_000_000 - 690_000);
    expect(turn.state.countries.DEU?.treasury).toBe(0);
  });

  it('sends no one home from a treasury that pays its army', () => {
    expect(endTurn(start, world).deserters).toBe(0);
  });
});

describe('recruitment in endTurn', () => {
  const start = frugalGame(world, 'FRA', 7);
  const rich = { ...start, countries: { ...start.countries, FRA: funds(40_000_000) } };

  it('moves the recruits from the people into the garrison, pays for them and clears the order', () => {
    const { state: next, growth } = endTurn(setRecruitment(rich, 'brittany', 30_000), world);
    const recruited = mustered(rich, { brittany: 30_000 });

    expect(next.army.brittany).toBe(43_600);
    expect(next.population.brittany).toBeCloseTo(3_370_000 + (growth['brittany'] ?? 0), 6);
    expect(next.countries.FRA?.treasury).toBe(10_000_000 + budget(recruited, world, 'FRA').income);
    expect(next.recruits).toEqual({});
  });

  it('brings the recruits in before the battles, while the AI plans from the garrisons it knew as the turn began', () => {
    const turn = endTurn(
      setRecruitment(
        seeing({ ...rich, wars: [{ sides: ['DEU', 'FRA'], calmSince: 1 }] }, 'DEU'),
        'normandy',
        30_000,
      ),
      world,
    );

    expect(turn.battles).toEqual<Battle[]>([
      {
        region: 'normandy',
        attacker: 'DEU',
        defender: 'FRA',
        attackers: 26_200,
        defenders: 30_000,
        attackersLeft: 15_893,
        defendersLeft: 24_503,
        captured: false,
        goesOn: true,
        fort: 0,
        attackerStrength: 1,
        defenderStrength: 1.875,
        attackerTraining: 0,
        defenderTraining: 0,
      },
    ]);
    expect(turn.state.army.normandy).toBe(24_503);
  });

  it('keeps the recruits out of the marches of their turn', () => {
    const ordered = giveOrder(setRecruitment(rich, 'brittany', 5_000), world, {
      from: 'brittany',
      to: 'normandy',
      size: 13_600,
    });

    const next = play(ordered);

    expect(next.army.brittany).toBe(5_000);
    expect(next.army.normandy).toBe(13_600);
  });
});

/**
 * A game of France on the Rhine, with `army` changed and at war with `wars`; Germany and
 * Switzerland know every garrison as it stands.
 */
function onTheRhine(
  army: Readonly<Record<RegionId, number>> = {},
  wars: CountryId[] = [],
): GameState {
  const start = frugalGame(rhine, 'FRA', 7);
  return seeing(
    {
      ...start,
      wars: wars.map((country) => ({ sides: sidesOf(country, 'FRA'), calmSince: start.turn })),
      army: { ...start.army, ...army },
    },
    'DEU',
    'CHE',
  );
}

const order = (state: GameState, from: RegionId, to: RegionId, size: number): GameState =>
  giveOrder(state, rhine, { from, to, size });

/** The turn as each of `count` seeds plays it, so that every order of a small slice comes up. */
const everySeed = (state: GameState, count = 64): Turn[] =>
  Array.from({ length: count }, (_, seed) => endTurn({ ...state, seed }, rhine));

describe('war in endTurn', () => {
  const repelled = order(onTheRhine(), 'alsace', 'baden', 5_000);

  it('starts a war at a battle, a repelled attack too, calm from the next turn, and keeps it', () => {
    const turn = endTurn(repelled, rhine);

    expect(turn.state.wars).toEqual<War[]>([
      // Germany, far stronger, sets out for Alsace or Lorraine.
      {
        ...{ sides: ['DEU', 'FRA'], calmSince: 2, attack: { by: 'FRA', turn: 2 } },
        goals: { DEU: { region: expect.any(String) as string, since: 2 } },
      },
    ]);
    expect(turn.battles).toEqual<Battle[]>([
      {
        region: 'baden',
        attacker: 'FRA',
        defender: 'DEU',
        attackers: 5_000,
        defenders: 30_000,
        attackersLeft: 0,
        defendersLeft: 27_333,
        captured: false,
        goesOn: false,
        fort: 0,
        attackerStrength: 1,
        defenderStrength: 1.875,
        attackerTraining: 0,
        defenderTraining: 0,
      },
    ]);
    expect(enemies(endTurn(turn.state, rhine).state, 'FRA')).toEqual(['DEU']);
  });

  it('starts the calm anew when the country takes a region of the player', () => {
    const answer = endTurn(onTheRhine({ lorraine: 500 }, ['DEU']), rhine);

    expect(answer.battles).toMatchObject([{ region: 'lorraine', captured: true }]);
    expect(answer.state.wars).toContainEqual<War>({ sides: ['DEU', 'FRA'], calmSince: 2 });
  });

  it('starts it anew while an assault of the country goes on, and not once it has stalled', () => {
    // Alsace's 10,000 are worth 18,750.
    const fought = (german: number) =>
      endTurn(
        {
          ...onTheRhine({ saarland: 0, baden: 0 }, ['DEU']),
          abroad: { alsace: { DEU: german } },
        },
        rhine,
      ).state;

    expect(fought(30_000).wars).toEqual<War[]>([{ sides: ['DEU', 'FRA'], calmSince: 2 }]);
    expect(fought(30_000).abroad).not.toEqual({});
    expect(fought(18_000).wars).toEqual<War[]>([{ sides: ['DEU', 'FRA'], calmSince: 1 }]);
  });

  it("keeps the calm through an assault of the player's", () => {
    // Baden's 30,000 are worth 56,250.
    const { state, battles } = endTurn(
      { ...onTheRhine({}, ['DEU']), abroad: { baden: { FRA: 100_000 } } },
      rhine,
    );

    expect(battles).toMatchObject([{ region: 'baden', goesOn: true }]);
    expect(state.wars).toEqual<War[]>([{ sides: ['DEU', 'FRA'], calmSince: 1 }]);
  });

  it('keeps the calm through an attack of its own that stalls and a region the player takes', () => {
    // Baden's 25,000 planned against the 18,750 Alsace's 10,000 are worth meet the 7,000 recruits
    // who join it first; Lorraine's 60,000 drive Saarland's 8,000 and its 900 recruits out.
    const funded = onTheRhine({ lorraine: 60_000, baden: 50_000 }, ['DEU']);
    const rich = { ...funded, countries: { ...funded.countries, FRA: funds(7_000_000) } };
    const ordered = order(setRecruitment(rich, 'alsace', 7_000), 'lorraine', 'saarland', 60_000);

    const turn = endTurn(ordered, rhine);

    expect(turn.battles.map(({ region, captured }) => [region, captured])).toEqual([
      ['alsace', false],
      ['saarland', true],
    ]);
    expect(turn.state.wars).toContainEqual<War>({ sides: ['DEU', 'FRA'], calmSince: 1 });
  });

  it('leaves a country not at war where it stands', () => {
    // As many Swiss soldiers as Basel's taxes pay for, so that none desert.
    const solvent = onTheRhine({ basel: 20_000 });

    const turn = endTurn(solvent, rhine);

    expect(turn.battles).toEqual([]);
    expect(turn.state.army).toEqual(solvent.army);
  });

  it('brings the recruits of a country at war into its front garrisons, paid from its treasury', () => {
    // Half of Saarland and of Baden outnumbers no region of the player's, and half of Alsace and of
    // Lorraine none of Germany's: no battle and no fort.
    const guarded = onTheRhine({ alsace: 23_000, lorraine: 23_000 }, ['DEU']);
    const recruited = mustered(guarded, { saarland: 900, baden: 2_520 });

    const turn = endTurn(guarded, rhine);

    expect(turn.battles).toEqual([]);
    expect([turn.state.army.saarland, turn.state.army.baden]).toEqual([8_900, 32_520]);
    expect(turn.state.countries.DEU?.treasury).toBe(incomeOf(recruited, turn.state, rhine, 'DEU'));
    expect(turn.state.recruits).toEqual({});
  });

  it('brings them in before the battles, so that they defend at once', () => {
    const guarded = onTheRhine({ alsace: 23_000, lorraine: 23_000 }, ['DEU']);

    const turn = endTurn(order(guarded, 'lorraine', 'saarland', 20_000), rhine);

    // Saarland's 8,000 and its 900 recruits.
    expect(turn.battles).toEqual<Battle[]>([
      {
        region: 'saarland',
        attacker: 'FRA',
        defender: 'DEU',
        attackers: 20_000,
        defenders: 8_900,
        attackersLeft: 15_414,
        defendersLeft: 6_454,
        captured: false,
        goesOn: true,
        fort: 0,
        attackerStrength: 1,
        defenderStrength: 1.875,
        attackerTraining: 0,
        defenderTraining: 0,
      },
    ]);
  });

  it('marches with the garrisons as the turn began, leaving its recruits behind', () => {
    const turn = endTurn(onTheRhine({ saarland: 14_000, baden: 50_000 }, ['DEU']), rhine);

    expect(turn.battles.map(({ region, attackers }) => [region, attackers])).toEqual([
      ['alsace', 25_000],
      ['lorraine', 7_000],
    ]);
    expect([turn.state.army.saarland, turn.state.army.baden]).toEqual([7_900, 27_520]);
  });

  it('leaves a country it has made peace with out of the turn: no attacks, no recruits', () => {
    // As many Swiss soldiers as Basel's taxes pay for, so that none desert.
    const peace = makePeace({ ...onTheRhine({ basel: 20_000 }, ['DEU']), turn: 3 }, 'DEU');

    const turn = endTurn(peace, rhine);

    expect(turn.battles).toEqual([]);
    expect(turn.state.army).toEqual(peace.army);
  });

  it('starts a new war at an attack after peace, calm from the next turn', () => {
    const peace = makePeace({ ...onTheRhine({}, ['DEU']), turn: 3 }, 'DEU');

    const turn = endTurn(order(peace, 'alsace', 'baden', 5_000), rhine);

    expect(turn.state.wars).toMatchObject([
      { sides: ['DEU', 'FRA'], calmSince: 4, attack: { by: 'FRA', turn: 4 } },
    ]);
  });

  it('answers from the turn after, the garrison it drives out leaving for the next region', () => {
    const exposed = order(onTheRhine({ lorraine: 1_000 }), 'alsace', 'baden', 5_000);
    const answer = endTurn(endTurn(exposed, rhine).state, rhine);

    // The war France started left it a reputation of −10: its soldiers on its own land fight at
    // 1.5 × 1.25 × 0.95.
    expect(answer.battles).toEqual<Battle[]>([
      {
        region: 'alsace',
        attacker: 'DEU',
        defender: 'FRA',
        attackers: 13_667,
        defenders: 5_000,
        attackersLeft: 10_845,
        defendersLeft: 3_415,
        captured: false,
        goesOn: true,
        fort: 0,
        attackerStrength: 1,
        defenderStrength: 1.78125,
        attackerTraining: 0,
        defenderTraining: 0,
      },
      {
        region: 'lorraine',
        attacker: 'DEU',
        defender: 'FRA',
        attackers: 4_000,
        defenders: 1_000,
        attackersLeft: 3_277,
        defendersLeft: 594,
        captured: true,
        goesOn: false,
        fort: 0,
        attackerStrength: 1,
        defenderStrength: 1.78125,
        attackerTraining: 0,
        defenderTraining: 0,
      },
    ]);
    expect(answer.state.army.alsace).toBe(3_415 + 594);
  });

  it('can take the last region of the player, whose war outlasts their fall', () => {
    const last = onTheRhine({ alsace: 500 }, ['DEU']);

    const turn = endTurn({ ...last, ownership: { ...last.ownership, lorraine: 'DEU' } }, rhine);

    expect(isDefeated(turn.state)).toBe(true);
    expect(turn.destroyed).toEqual([]);
    expect(enemies(turn.state, 'FRA')).toEqual(['DEU']);
  });
});

describe('destroyed countries in endTurn', () => {
  it('names a country that loses its last region, and ends its war', () => {
    // Basel's 1,000 have nowhere to go, and fall to the last.
    const turn = endTurn(
      order(onTheRhine({ alsace: 60_000, basel: 1_000 }), 'alsace', 'basel', 50_000),
      rhine,
    );

    expect(turn.battles.map(({ region, captured }) => [region, captured])).toEqual([
      ['basel', true],
    ]);
    expect(turn.destroyed).toEqual(['CHE']);
    expect(enemies(turn.state, 'FRA')).not.toContain('CHE');
  });

  it('names none for a country that keeps a region, whose war goes on', () => {
    const turn = endTurn(
      order(onTheRhine({ lorraine: 60_000 }), 'lorraine', 'saarland', 60_000),
      rhine,
    );

    expect(turn.battles.map(({ region, captured }) => [region, captured])).toEqual([
      ['saarland', true],
    ]);
    expect(turn.destroyed).toEqual([]);
    expect(enemies(turn.state, 'FRA')).toContain('DEU');
  });

  it('ends a war with a country destroyed before the turn, as an older save may hold', () => {
    const state = onTheRhine({}, ['CHE']);

    const turn = endTurn({ ...state, ownership: { ...state.ownership, basel: 'FRA' } }, rhine);

    expect(turn.destroyed).toEqual([]);
    expect(turn.state.wars).toEqual([]);
  });

  it('names them in the order of their ids, whatever order they fell in', () => {
    // Germany falls before Switzerland: Saarland and Baden first, then Basel.
    const ordered = [
      ['lorraine', 'saarland', 50_000],
      ['alsace', 'baden', 100_000],
      ['alsace', 'basel', 50_000],
    ] as const;
    const state = ordered.reduce(
      (next, [from, to, size]) => order(next, from, to, size),
      onTheRhine({
        alsace: 200_000,
        lorraine: 50_000,
        saarland: 1_000,
        baden: 1_000,
        basel: 1_000,
      }),
    );

    const turn = endTurn(state, rhine);

    expect(turn.battles.every(({ captured }) => captured)).toBe(true);
    expect(turn.destroyed).toEqual(['CHE', 'DEU']);
    expect(turn.state.wars).toEqual([]);
  });
});

describe('sightings in endTurn', () => {
  it('gives the region of a repelled attack its defenders left, dated by the turn', () => {
    const turn = endTurn(order(onTheRhine(), 'alsace', 'baden', 5_000), rhine);

    expect(turn.state.intel.FRA).toEqual({ baden: { turn: 1, soldiers: 27_333 } });
  });

  it('gives a region the AI takes its captors left, and keeps the sightings of earlier turns', () => {
    const exposed = order(onTheRhine({ lorraine: 1_000 }), 'alsace', 'baden', 5_000);

    const answer = endTurn(endTurn(exposed, rhine).state, rhine);

    expect(answer.state.intel.FRA).toEqual({
      baden: { turn: 1, soldiers: 27_333 },
      // Lorraine's 2,302 partisans take 1,534 of the 3,277 who took it: the last fight decides.
      lorraine: { turn: 2, soldiers: 1_743 },
    });
  });

  it('gives none to a region the player holds or takes', () => {
    // Baden's 25,000 fight for Alsace, which 7,000 recruits join; Lorraine takes Saarland.
    const funded = onTheRhine({ lorraine: 60_000, baden: 50_000 }, ['DEU']);
    const rich = { ...funded, countries: { ...funded.countries, FRA: funds(7_000_000) } };
    const ordered = order(setRecruitment(rich, 'alsace', 7_000), 'lorraine', 'saarland', 60_000);

    const turn = endTurn(ordered, rhine);

    expect(turn.battles.map(({ region }) => region)).toEqual(
      expect.arrayContaining(['alsace', 'saarland']),
    );
    expect(turn.state.intel.FRA).toBeUndefined();
  });

  it('takes the sighting away from a region the player takes', () => {
    const start = frugalGame(world, 'FRA', 7);
    const sighted: GameState = {
      ...start,
      turn: 2,
      countries: { FRA: funds(0), DEU: funds(0) },
      army: { ...start.army, normandy: 15_000, bavaria: 1_000 },
      intel: { FRA: { bavaria: { turn: 1, soldiers: 52_400 } } },
    };

    const next = play(giveOrder(sighted, world, { from: 'normandy', to: 'bavaria', size: 15_000 }));

    expect(next.ownership.bavaria).toBe('FRA');
    expect(next.intel.FRA).toBeUndefined();
  });

  it('keeps a sighting through peace and the turns after it', () => {
    const sighted: GameState = {
      ...onTheRhine({}, ['DEU']),
      turn: 3,
      intel: { FRA: { baden: { turn: 1, soldiers: 27_500 } } },
    };

    const next = endTurn(makePeace(sighted, 'DEU'), rhine).state;

    expect(next.intel.FRA).toEqual(sighted.intel.FRA);
  });
});

describe('declarations of war in endTurn', () => {
  describe("with Lorraine emptied into Alsace, so that half of Saarland outnumbers it by the defenders' strength", () => {
    const outcomes = everySeed(order(onTheRhine(), 'lorraine', 'alsace', 2_500));
    const declared = outcomes.find(({ declarations }) => declarations.length > 0);

    it('declares war at the end of the turn under some seeds, calm from the next turn', () => {
      expect(declared?.declarations).toEqual([{ country: 'DEU', enemy: 'FRA' }]);
      expect(declared?.battles).toEqual([]);
      expect(declared?.state.wars).toEqual<War[]>([
        {
          ...{ sides: ['DEU', 'FRA'], calmSince: 2, attack: { by: 'DEU', turn: 2 } },
          goals: { DEU: { region: 'lorraine', since: 2 } },
        },
      ]);
      expect(outcomes.find(({ declarations }) => declarations.length === 0)?.state.wars).toEqual(
        [],
      );
    });

    it('tells the roll that decided, below WAR_CHANCE when it declared and not otherwise', () => {
      const calm = outcomes.find(({ declarations }) => declarations.length === 0);

      expect(declared?.warRolls.map(({ country, enemy }) => [country, enemy])).toEqual([
        ['DEU', 'FRA'],
      ]);
      expect(declared?.warRolls[0]?.roll).toBeLessThan(WAR_CHANCE);
      expect(calm?.warRolls[0]?.roll).toBeGreaterThanOrEqual(WAR_CHANCE);
      expect(calm?.warRolls[0]?.chance).toBe(WAR_CHANCE);
    });

    it('draws against the chance the relations give as the turn began', () => {
      const hostile: GameState = {
        ...order(onTheRhine(), 'lorraine', 'alsace', 2_500),
        relations: [standing('DEU', 'FRA', -100)],
      };

      const turn = endTurn(hostile, rhine);

      expect(turn.warRolls.map(({ country, enemy, chance }) => [country, enemy, chance])).toEqual([
        ['DEU', 'FRA', 2 * WAR_CHANCE],
      ]);
    });

    it('strikes at the region it found in the next turn', () => {
      // The war Germany declared left it a reputation of −10, and its soldiers a strength of 0.95:
      // each side loses a worth of 592.2.
      const untrained = declared && {
        ...declared.state,
        countries: Object.fromEntries(
          Object.entries(declared.state.countries).map(([id, own]) => [
            id,
            { ...own, training: 0 },
          ]),
        ),
      };
      expect(untrained && endTurn(untrained, rhine).battles).toEqual<Battle[]>([
        {
          region: 'lorraine',
          attacker: 'DEU',
          defender: 'FRA',
          attackers: 4_000,
          defenders: 500,
          attackersLeft: 3_376,
          defendersLeft: 184,
          captured: true,
          goesOn: false,
          fort: 0,
          attackerStrength: 0.95,
          defenderStrength: 1.875,
          attackerTraining: 0,
          defenderTraining: 0,
        },
      ]);
    });
  });

  it('looks for targets after the battles, and draws nothing for a country at war', () => {
    // Alsace's 6,000 fall at Baden. Switzerland's spies, more than France's, show it the
    // 4,000 left, which half of Basel's 18,000 outnumbers at their strength.
    const outcomes = everySeed(order(onTheRhine({ basel: 18_000 }), 'alsace', 'baden', 6_000));

    expect(
      new Set(
        outcomes.map(({ declarations }) => declarations.map(({ country }) => country).join()),
      ),
    ).toEqual(new Set(['CHE', '']));
    expect(
      new Set(outcomes.map(({ warRolls }) => warRolls.map(({ country }) => country).join())),
    ).toEqual(new Set(['CHE']));
  });
});

describe('the queue in endTurn', () => {
  // Baden sends 25,000 at Alsace, which is empty, in the slice where Lorraine sends it 13,000.
  const raced = order(
    onTheRhine({ alsace: 0, lorraine: 13_000, saarland: 0, baden: 50_000 }, ['DEU']),
    'lorraine',
    'alsace',
    13_000,
  );

  it('runs a slice in the order its seed gives, the same seed giving the same turn', () => {
    const first = everySeed(raced).map(({ battles }) => battles[0]?.defenders);

    expect(endTurn(raced, rhine)).toEqual(endTurn(raced, rhine));
    expect(endTurn(raced, rhine).state.seed).not.toBe(raced.seed);
    expect(new Set(first)).toEqual(new Set([13_000, 0]));
  });

  it('fights for a region lost earlier in the turn', () => {
    const lost = everySeed(raced).find(({ battles }) => battles.length === 2);

    expect(lost?.battles).toMatchObject([
      { region: 'alsace', attacker: 'DEU', defender: 'FRA', defenders: 0, captured: true },
      { region: 'alsace', attacker: 'FRA', defender: 'DEU', attackers: 13_000, defenders: 25_000 },
    ]);
    expect(lost?.state.ownership.alsace).toBe('DEU');
  });

  describe('with two countries at war', () => {
    // Baden sends 25,000 and Basel 22,000 at Alsace, which Lorraine reinforces with 30,000.
    const besieged = order(
      onTheRhine({ saarland: 0, lorraine: 30_000, baden: 50_000, basel: 44_000 }, ['CHE', 'DEU']),
      'lorraine',
      'alsace',
      30_000,
    );

    it('lets them fight for one region together, sharing the losses', () => {
      const fights = (attacker: CountryId, attackers: number, attackersLeft: number): Battle => ({
        region: 'alsace',
        attacker,
        defender: 'FRA',
        attackers,
        defenders: 40_000,
        attackersLeft,
        defendersLeft: 31_866,
        captured: false,
        goesOn: true,
        fort: 0,
        attackerStrength: 1,
        defenderStrength: 1.875,
        attackerTraining: 0,
        defenderTraining: 0,
      });

      // 47,000 against a worth of 75,000: each side loses 15,250.
      const { battles } = endTurn(besieged, rhine);
      expect(battles).toHaveLength(2);
      expect(battles).toEqual(
        expect.arrayContaining([fights('DEU', 25_000, 16_888), fights('CHE', 22_000, 14_861)]),
      );
    });

    it('keeps them from fighting each other while at peace', () => {
      for (const { battles } of everySeed(besieged)) {
        for (const { attacker, defender } of battles) expect([attacker, defender]).toContain('FRA');
      }
    });
  });
});

describe('wars between countries in endTurn', () => {
  /** France on the Rhine with `army` changed, at war with `wars`, and Germany at war with Switzerland. */
  const swissWar = (
    army: Readonly<Record<RegionId, number>> = {},
    wars: CountryId[] = [],
  ): GameState => {
    const state = onTheRhine(army, wars);
    return { ...state, wars: [...state.wars, { sides: ['CHE', 'DEU'], calmSince: 1 }] };
  };
  const funded = (state: GameState, country: CountryId, treasury: number): GameState => ({
    ...state,
    countries: { ...state.countries, [country]: funds(treasury) },
  });
  const war = (state: GameState, one: CountryId, other: CountryId): War | undefined =>
    state.wars.find(({ sides }) => sides.join() === sidesOf(one, other).join());

  it('lets a country at war with another attack it, bring soldiers to that front and recruit there', () => {
    // Half of Baden's 50,000 outnumbers the 24,375 Basel's 13,000 are worth, but not with the 999
    // recruits Switzerland pays for, one coin short of a fort; Germany recruits its 3,420 in Baden,
    // and Saarland sends 4,000 there.
    const state = funded(swissWar({ baden: 50_000, basel: 13_000 }), 'CHE', 999_999);

    const turn = endTurn(state, rhine);

    expect(turn.battles).toEqual<Battle[]>([
      {
        region: 'basel',
        attacker: 'DEU',
        defender: 'CHE',
        attackers: 25_000,
        defenders: 13_999,
        attackersLeft: 18_593,
        defendersLeft: 10_582,
        captured: false,
        goesOn: true,
        fort: 0,
        attackerStrength: 1,
        defenderStrength: 1.875,
        attackerTraining: 0,
        defenderTraining: 0,
      },
    ]);
    expect([turn.state.army.saarland, turn.state.army.baden]).toEqual([4_000, 32_420]);
    expect(endTurn(state, rhine)).toEqual(turn);
  });

  it('lets it fight the player at the same time', () => {
    const turn = endTurn(
      swissWar({ saarland: 14_000, baden: 50_000, basel: 5_000 }, ['DEU']),
      rhine,
    );

    expect(
      turn.battles.map(({ region, attacker, defender }) => [region, attacker, defender]),
    ).toEqual(
      expect.arrayContaining([
        ['lorraine', 'DEU', 'FRA'],
        ['basel', 'DEU', 'CHE'],
      ]),
    );
  });

  describe("with the player's Alsace and Germany's Baden both against an empty Basel", () => {
    // Alsace sends 15,000 and Baden 25,000 there in one slice; the first takes it.
    const raced = (wars: CountryId[]) =>
      everySeed(
        order(
          funded(swissWar({ alsace: 20_000, basel: 0, baden: 50_000 }, wars), 'CHE', 0),
          'alsace',
          'basel',
          15_000,
        ),
      );
    const germanFirst = (outcomes: Turn[]) =>
      outcomes.filter(({ battles }) => battles[0]?.attacker === 'DEU');

    it("skips the player's order into a region that passed during the turn to a country at peace with the player", () => {
      const outcomes = germanFirst(raced([]));

      expect(outcomes).not.toEqual([]);
      for (const { battles, state } of outcomes) {
        expect(battles.map(({ region, attacker }) => [region, attacker])).toEqual([
          ['basel', 'DEU'],
        ]);
        expect(state.army.alsace).toBe(20_000);
        expect(war(state, 'DEU', 'FRA')).toBeUndefined();
      }
    });

    it('fights for it when the player is at war with the new holder', () => {
      const outcomes = germanFirst(raced(['DEU']));

      expect(outcomes).not.toEqual([]);
      for (const { battles } of outcomes) {
        expect(battles.map(({ attacker, defender }) => [attacker, defender])).toEqual([
          ['DEU', 'CHE'],
          ['FRA', 'DEU'],
        ]);
      }
    });
  });

  describe('with Basel and Baden both against an empty Alsace', () => {
    // Basel sends 22,000 and Baden 25,000 there in one slice; the first takes it.
    const army = { alsace: 0, saarland: 0, baden: 50_000, basel: 44_000 };

    it('skips an order into a region that passed during the turn to a country at peace with its own', () => {
      const outcomes = everySeed(onTheRhine(army, ['CHE', 'DEU']));

      expect(new Set(outcomes.map(({ battles }) => battles.length))).toEqual(new Set([1]));
      expect(new Set(outcomes.map(({ battles }) => battles[0]?.attacker))).toEqual(
        new Set(['CHE', 'DEU']),
      );
    });

    it('fights for it when the two countries are at war', () => {
      for (const { battles } of everySeed(swissWar(army, ['CHE', 'DEU']))) {
        expect(battles.map(({ region }) => region)).toEqual(['alsace', 'alsace']);
        expect(battles[1]?.defender).toBe(battles[0]?.attacker);
      }
    });
  });

  describe('with Lorraine Swiss', () => {
    const swissLorraine = (army: Readonly<Record<RegionId, number>>): GameState => {
      const state = swissWar(army);
      return { ...state, ownership: { ...state.ownership, lorraine: 'CHE' } };
    };

    it('starts the calm anew when either country takes a region of the other', () => {
      // Half of Saarland's 20,000 fell Lorraine's 500 to the last; half of Basel's 44,000 drive
      // Baden's 4,000 out while Germany has no coins for recruits.
      const german = endTurn(swissLorraine({ saarland: 20_000, lorraine: 500 }), rhine);
      const swiss = endTurn(
        funded(swissLorraine({ basel: 44_000, baden: 4_000 }), 'DEU', 0),
        rhine,
      );

      expect(german.battles.map(({ region, captured }) => [region, captured])).toEqual([
        ['lorraine', true],
      ]);
      expect(swiss.battles.map(({ region, captured }) => [region, captured])).toEqual([
        ['baden', true],
      ]);
      expect(war(german.state, 'CHE', 'DEU')?.calmSince).toBe(2);
      expect(war(swiss.state, 'CHE', 'DEU')?.calmSince).toBe(2);
    });

    it('keeps the calm through an attack that does not outweigh the garrison', () => {
      // Basel's 22,000 meet Baden's 10,000 and 2,520 recruits.
      const turn = endTurn(swissLorraine({ basel: 44_000, baden: 10_000 }), rhine);

      expect(turn.battles.map(({ region, captured }) => [region, captured])).toEqual([
        ['baden', false],
      ]);
      expect(war(turn.state, 'CHE', 'DEU')?.calmSince).toBe(1);
    });
  });

  it('names a country another destroys, and ends its wars', () => {
    // Half of Baden's 50,000 fell Basel's 1,000 to the last, and Alsace's 20,000 leave Germany no
    // breach on France afterwards.
    const turn = endTurn(swissWar({ baden: 50_000, basel: 1_000, alsace: 20_000 }, ['CHE']), rhine);

    expect(turn.battles.map(({ region, captured }) => [region, captured])).toEqual([
      ['basel', true],
    ]);
    expect(turn.destroyed).toEqual(['CHE']);
    expect(turn.state.wars).toEqual([]);
  });

  it('gives a country no sighting of a battle it did not fight, and drops its sighting of a region taken in one', () => {
    const seen = { basel: { turn: 1, soldiers: 24_000 } };
    const sighted = (state: GameState): GameState => ({
      ...state,
      turn: 2,
      intel: { ...state.intel, FRA: seen },
    });
    const repelled = funded(swissWar({ baden: 50_000, basel: 16_000 }), 'CHE', 999_999);
    const captured = swissWar({ baden: 50_000, basel: 1_000 });

    expect(endTurn(sighted(repelled), rhine).state.intel.FRA).toEqual(seen);
    expect(endTurn(sighted(captured), rhine).state.intel.FRA).toBeUndefined();
  });

  it('gives both sides of a battle a sighting of its region, the side that lost it too', () => {
    // 100,000 of Alsace's 120,000 drive Saarland's garrison out, its 996 partisans take 664 of
    // those left, and France's spies outbid Germany's.
    const armed = setShares(onTheRhine({ alsace: 120_000 }), { ...NO_SHARES, espionage: 10 });

    const turn = endTurn(order(armed, 'alsace', 'saarland', 100_000), rhine);
    const [taken] = turn.battles;

    expect(turn.state.intel.DEU?.saarland).toEqual({
      turn: 1,
      soldiers: (taken?.attackersLeft ?? 0) - 664,
    });
    expect(turn.state.intel.FRA?.saarland).toBeUndefined();
  });

  it('keeps no sighting for a country destroyed', () => {
    const turn = endTurn(swissWar({ baden: 50_000, basel: 1_000 }), rhine);

    expect(turn.destroyed).toEqual(['CHE']);
    expect(Object.keys(turn.state.intel)).not.toContain('CHE');
  });

  it('lets a country attack by what it last saw, and turn back where the garrison has since grown', () => {
    // Germany saw 1,000 in Lorraine at turn 2; France's spies outbid Germany's, and 9,000 stand
    // there now. Half of Saarland's 8,000 march in and leave outweighed.
    const blind: GameState = {
      ...onTheRhine({ lorraine: 9_000 }, ['DEU']),
      turn: 5,
      wars: [{ sides: ['DEU', 'FRA'], calmSince: 2 }],
      countries: {
        FRA: { ...funds(0), shares: { ...NO_SHARES, espionage: 10 }, espionage: 100 },
        DEU: { ...funds(0), shares: { ...NO_SHARES, espionage: 1 }, espionage: 10 },
        CHE: funds(0),
      },
      intel: {
        DEU: { lorraine: { turn: 2, soldiers: 1_000 }, alsace: { turn: 2, soldiers: 10_000 } },
      },
    };

    const turn = endTurn(blind, rhine);

    expect(turn.battles).toEqual<Battle[]>([
      {
        region: 'lorraine',
        attacker: 'DEU',
        defender: 'FRA',
        attackers: 4_000,
        defenders: 9_000,
        attackersLeft: 1_390,
        defendersLeft: 7_608,
        captured: false,
        goesOn: false,
        fort: 0,
        attackerStrength: 1,
        defenderStrength: 1.875,
        attackerTraining: 0,
        defenderTraining: 0,
      },
    ]);
    // The battle showed Germany what stands there.
    expect(turn.state.intel.DEU?.lorraine).toEqual({ turn: 5, soldiers: 7_608 });
  });

  describe('declarations', () => {
    // Half of Baden's 30,000 outnumbers Basel's 5,000 at their strength.
    const outcomes = everySeed(onTheRhine({ basel: 5_000 }), 256);
    const declared = outcomes.find(({ declarations }) => declarations.length > 0);

    it('lets a country declare war on a neighbour other than the player below WAR_CHANCE, calm from the next turn', () => {
      expect(declared?.declarations).toEqual([{ country: 'DEU', enemy: 'CHE' }]);
      expect(declared?.warRolls[0]?.roll).toBeLessThan(WAR_CHANCE);
      expect(declared?.state.wars).toMatchObject([
        {
          ...{ sides: ['CHE', 'DEU'], calmSince: 2, attack: { by: 'DEU', turn: 2 } },
          goals: { DEU: { region: 'basel', since: 2 } },
        },
      ]);
      expect(outcomes.find(({ declarations }) => declarations.length === 0)?.state.wars).toEqual(
        [],
      );
    });

    it('draws nothing for peace for a war declared in the turn', () => {
      expect(declared?.peaceRolls).toEqual([]);
    });
  });

  describe('peace', () => {
    // At the end of turn 2, the war has been calm for turns 1 and 2.
    const calm = { ...swissWar(), turn: 2 };
    const outcomes = everySeed(calm);

    it('ends a war calm for PEACE_CALM_TURNS below AI_PEACE_CHANCE, each country keeping its regions', () => {
      const ended = outcomes.find(({ peace }) => peace.length > 0);
      const goesOn = outcomes.find(({ peace }) => peace.length === 0);

      expect(ended?.peace).toEqual([['CHE', 'DEU']]);
      expect(ended?.peaceRolls.map(({ sides }) => sides)).toEqual([['CHE', 'DEU']]);
      expect(ended?.peaceRolls[0]?.roll).toBeLessThan(AI_PEACE_CHANCE);
      expect(ended?.state.wars).toEqual([]);
      expect(ended?.state.ownership).toEqual(calm.ownership);
      expect(goesOn?.peaceRolls[0]?.roll).toBeGreaterThanOrEqual(AI_PEACE_CHANCE);
      expect(goesOn?.state.wars).toEqual(calm.wars);
    });

    it('draws nothing for a war calm for fewer turns', () => {
      const turn = endTurn({ ...calm, turn: 1 }, rhine);

      expect(turn.peaceRolls).toEqual([]);
      expect(turn.peace).toEqual([]);
    });
  });
});

describe('relations in endTurn', () => {
  const germany = (state: GameState): number => relationsBetween(state, 'FRA', 'DEU');

  it('starts a game without relations, and a turn without a war leaves none', () => {
    // As many Swiss soldiers as Basel's taxes pay for, so that none desert.
    const start = onTheRhine({ basel: 20_000 });

    expect(start.relations).toEqual([]);
    expect(endTurn(start, rhine).state.relations).toEqual([]);
  });

  it("takes WAR_GRIEVANCE at the player's first attack, and CAPTURE_GRIEVANCE more with a region taken", () => {
    const repelled = endTurn(order(onTheRhine(), 'alsace', 'baden', 5_000), rhine);
    const captured = endTurn(
      order(onTheRhine({ lorraine: 60_000 }), 'lorraine', 'saarland', 60_000),
      rhine,
    );

    expect(repelled.state.relations).toEqual<Relation[]>([
      { ...standing('DEU', 'FRA', -WAR_GRIEVANCE), peaceSince: 2 },
    ]);
    expect(germany(captured.state)).toBe(-WAR_GRIEVANCE - CAPTURE_GRIEVANCE);
  });

  it('takes WAR_GRIEVANCE at a declaration between two other countries', () => {
    // Half of Baden's 30,000 outnumbers Basel's 5,000 at their strength.
    const declared = everySeed(onTheRhine({ basel: 5_000 }), 256).find(
      ({ declarations }) => declarations.length > 0,
    );

    expect(declared?.declarations).toEqual([{ country: 'DEU', enemy: 'CHE' }]);
    expect(declared?.state.relations).toEqual<Relation[]>([
      { ...standing('CHE', 'DEU', -WAR_GRIEVANCE), peaceSince: 2 },
    ]);
  });

  it('heals a pair at peace turn by turn', () => {
    const strained: GameState = {
      ...onTheRhine({ basel: 20_000 }),
      relations: [standing('DEU', 'FRA', -10)],
    };

    const next = endTurn(strained, rhine).state;

    expect(germany(next)).toBe(-10 + GRIEVANCE_HEALING);
    expect(germany(endTurn(next, rhine).state)).toBe(-10 + 2 * GRIEVANCE_HEALING);
  });

  it('adds SHARED_ENEMY_GAIN to the player and a country at war with the same one', () => {
    const state = onTheRhine({}, ['DEU']);
    const shared = {
      ...state,
      wars: [...state.wars, { sides: sidesOf('CHE', 'DEU'), calmSince: 1 }],
    };

    const next = endTurn(shared, rhine).state;

    expect(enemies(next, 'DEU')).toEqual(['CHE', 'FRA']);
    expect(relationsBetween(next, 'FRA', 'CHE')).toBe(SHARED_ENEMY_GAIN);
  });

  it('drops the relations of a country destroyed', () => {
    const state: GameState = {
      ...onTheRhine({ alsace: 60_000, basel: 1_000 }),
      relations: [standing('CHE', 'DEU', 20)],
    };

    const turn = endTurn(order(state, 'alsace', 'basel', 50_000), rhine);

    expect(turn.destroyed).toEqual(['CHE']);
    expect(turn.state.relations.filter(({ sides }) => sides.includes('CHE'))).toEqual([]);
  });
});

describe('reputation in endTurn', () => {
  const reputations = (state: GameState): Record<CountryId, number> =>
    Object.fromEntries(
      Object.entries(state.countries).map(([country, { reputation }]) => [country, reputation]),
    );

  it('starts every country with a clean reputation, and a turn without a war leaves it clean', () => {
    // As many Swiss soldiers as Basel's taxes pay for, so that none desert.
    const start = onTheRhine({ basel: 20_000 });

    expect(reputations(start)).toEqual({ FRA: 0, DEU: 0, CHE: 0 });
    expect(reputations(endTurn(start, rhine).state)).toEqual({ FRA: 0, DEU: 0, CHE: 0 });
  });

  it("takes REPUTATION_WAR_COST at the player's first attack, and REPUTATION_CONQUEST_COST more with a region conquered", () => {
    const repelled = endTurn(order(onTheRhine(), 'alsace', 'baden', 5_000), rhine);
    const captured = endTurn(
      order(onTheRhine({ lorraine: 60_000 }), 'lorraine', 'saarland', 60_000),
      rhine,
    );

    expect(reputations(repelled.state).FRA).toBe(-REPUTATION_WAR_COST);
    expect(reputations(repelled.state).DEU).toBe(0);
    expect(reputations(captured.state).FRA).toBe(-REPUTATION_WAR_COST - REPUTATION_CONQUEST_COST);
  });

  it('takes it from the player who breaks a peace in its own turn, not from an enemy who still fights in their region', () => {
    const besieged: GameState = {
      ...onTheRhine({}, ['DEU']),
      turn: 5,
      abroad: { alsace: { DEU: 15_000 } },
    };
    const turn = endTurn(order(makePeace(besieged, 'DEU'), 'lorraine', 'saarland', 1_000), rhine);

    expect(turn.battles.map(({ attacker }) => attacker)).toEqual(['DEU', 'FRA']);
    expect(reputations(turn.state)).toMatchObject({ FRA: -REPUTATION_WAR_COST, DEU: 0 });
  });

  it('takes REPUTATION_WAR_COST from a country that declares war on another', () => {
    // Half of Baden's 30,000 outnumbers Basel's 5,000 at their strength.
    const declared = everySeed(onTheRhine({ basel: 5_000 }), 256).find(
      ({ declarations }) => declarations.length > 0,
    );

    expect(declared?.declarations).toEqual([{ country: 'DEU', enemy: 'CHE' }]);
    expect(declared && reputations(declared.state)).toEqual({
      FRA: 0,
      DEU: -REPUTATION_WAR_COST,
      CHE: 0,
    });
  });

  /** France on the Rhine through a quiet turn, with `treasury` coins and the reputation given. */
  const reputed = (reputation: number, treasury: number): GameState => {
    // As many Swiss soldiers as Basel's taxes pay for, so that none desert.
    const start = onTheRhine({ basel: 20_000 });
    return {
      ...start,
      countries: { ...start.countries, FRA: { ...funds(treasury), reputation } },
    };
  };

  it('pays a country less of its taxes by the reputation the turn began with', () => {
    // France's 4,200,000 people pay 4,200,000, and its 13,000 soldiers cost 130,000.
    const clean = endTurn(reputed(0, 0), rhine).state;
    const infamous = endTurn(reputed(-50, 0), rhine).state;

    expect(clean.countries.FRA?.treasury).toBe(4_200_000 - 130_000);
    expect(infamous.countries.FRA?.treasury).toBe(2_100_000 - 130_000);
    expect(infamous.countries.FRA?.reputation).toBe(-50 + REPUTATION_HEALING);
  });

  it('pays a country of the worst reputation nothing, so that its soldiers desert', () => {
    const turn = endTurn(reputed(-100, 0), rhine);

    expect(turn.deserters).toBe(13_000);
    expect(turn.state.countries.FRA?.treasury).toBe(0);
  });

  it('mends a reputation turn by turn', () => {
    const next = endTurn(reputed(-5, 0), rhine).state;

    expect(reputations(next).FRA).toBe(-5 + REPUTATION_HEALING);
    expect(reputations(endTurn(next, rhine).state).FRA).toBe(-5 + 2 * REPUTATION_HEALING);
  });
});
