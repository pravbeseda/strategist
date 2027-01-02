import { describe, expect, it } from 'vitest';

import {
  availableSoldiers,
  cancelOrder,
  countriesAtWar,
  countryTotals,
  enemies,
  giveOrder,
  isDefeated,
  isVictorious,
  knownGarrison,
  makePeace,
  newGame,
  NO_SHARES,
  orderedOut,
  orderTargets,
  ordersAgainst,
  PEACE_CALM_TURNS,
  peaceOffers,
  setRecruitment,
  turnsToPeace,
} from '../src/index.ts';
import type { GameState, Goal, Order, RegionId } from '../src/index.ts';
import { france as world, funds, rhine } from './worlds.ts';

describe('newGame', () => {
  it("starts at turn 1 with the player's country, the scenario's map, people and armies, at peace, no relations moved, no mission, no sightings, every treasury holding a turn's income, no spy paid, no culture and nothing spent on it, what holds its welfare spent on it, the people of every region liking its first owner alone", () => {
    expect(newGame(world, 'DEU', 7)).toEqual({
      turn: 1,
      country: 'DEU',
      wars: [],
      relations: [],
      missions: {},
      offers: [],
      offered: [],
      allianceOffers: [],
      allianceOffered: [],
      calls: [],
      pledges: [],
      petitions: [],
      asked: [],
      answered: [],
      seed: 7,
      // Each with the 162,329 coins their trade brings both, less the army and 6 % of the rest.
      countries: {
        FRA: {
          ...funds(8_652_329 - (8_652_329 * 6) / 100),
          shares: { ...NO_SHARES, welfare: 6 },
        },
        DEU: {
          ...funds(12_738_329 - (12_738_329 * 6) / 100),
          shares: { ...NO_SHARES, welfare: 6 },
        },
      },
      ownership: {
        brittany: 'FRA',
        normandy: 'FRA',
        corsica: 'FRA',
        bavaria: 'DEU',
        alsace: 'FRA',
      },
      population: {
        brittany: 3_400_000,
        normandy: 3_300_000,
        corsica: 340_000,
        bavaria: 13_100_000,
        alsace: 1_900_000,
      },
      army: { brittany: 13_600, normandy: 0, corsica: 1_400, bavaria: 52_400, alsace: 30_000 },
      abroad: {},
      orders: [],
      recruits: {},
      disbanding: {},
      forts: {},
      fortifying: [],
      intel: {},
      seenTraining: {},
      taken: {},
      rebelling: {},
      joined: {},
      spoils: {},
      givenBack: [],
      warned: {},
      attitudes: {
        brittany: { FRA: 50 },
        normandy: { FRA: 50 },
        corsica: { FRA: 50 },
        bavaria: { DEU: 50 },
        alsace: { FRA: 50 },
      },
      // Told by the tests of the demography.
      nations: expect.any(Object) as unknown,
    });
  });
});

describe('newGame treasuries', () => {
  it('start at 0 for a country whose army costs more than its people pay', () => {
    // Basel's 200,000 people pay 200,000 coins for 24,000 soldiers who cost 240,000.
    expect(newGame(rhine, 'FRA', 7).countries.CHE?.treasury).toBe(0);
  });
});

describe('orderTargets', () => {
  const start = newGame(world, 'FRA', 7);

  it("lists every neighbour of a region of the player's with soldiers in it, foreign ones too", () => {
    expect(orderTargets(start, world, 'brittany')).toEqual(['normandy']);
    expect(orderTargets(start, world, 'alsace')).toEqual(['bavaria']);
  });

  it('lists none from an empty garrison, an island, or a foreign region', () => {
    expect(orderTargets(start, world, 'normandy')).toEqual([]);
    expect(orderTargets(start, world, 'corsica')).toEqual([]);
    expect(orderTargets(start, world, 'bavaria')).toEqual([]);
  });

  it("lists the neighbours of the player's own for their army in a foreign region, until all of it is ordered out", () => {
    const abroad = { ...start, abroad: { bavaria: { FRA: 500 } } };
    const withdrawn = giveOrder(abroad, world, { from: 'bavaria', to: 'alsace', size: 500 });

    expect(orderTargets(abroad, world, 'bavaria')).toEqual(['normandy', 'alsace']);
    expect(availableSoldiers(abroad, 'bavaria')).toBe(500);
    expect(orderTargets(withdrawn, world, 'bavaria')).toEqual([]);
    expect(orderTargets({ ...start, abroad: { bavaria: { CHE: 500 } } }, world, 'bavaria')).toEqual(
      [],
    );
  });

  it('lists none once the whole garrison is ordered out', () => {
    const ordered = giveOrder(start, world, { from: 'brittany', to: 'normandy', size: 13_600 });

    expect(orderTargets(ordered, world, 'brittany')).toEqual([]);
  });
});

describe('orderedOut and availableSoldiers', () => {
  it("counts the soldiers of a region's orders", () => {
    const start = newGame(world, 'FRA', 7);
    const ordered = giveOrder(start, world, { from: 'brittany', to: 'normandy', size: 6_800 });

    expect(orderedOut(ordered, 'brittany')).toBe(6_800);
    expect(orderedOut(ordered, 'normandy')).toBe(0);
  });

  it('leaves the rest of the garrison available for further orders', () => {
    const start = newGame(world, 'FRA', 7);
    const ordered = giveOrder(start, world, { from: 'brittany', to: 'normandy', size: 6_800 });

    expect(availableSoldiers(ordered, 'brittany')).toBe(6_800);
    expect(availableSoldiers(ordered, 'normandy')).toBe(0);
  });
});

describe('giveOrder', () => {
  const start = newGame(world, 'FRA', 7);
  const order = { from: 'brittany', to: 'normandy', size: 6_800 };

  it('keeps the detachment in its garrison until the turn ends', () => {
    const next = giveOrder(start, world, order);

    expect(next.army.brittany).toBe(13_600);
    expect(next.orders).toEqual([order]);
  });

  it('merges a detachment into the order on the same route, in its place in the queue', () => {
    const attack = { from: 'alsace', to: 'bavaria', size: 1_000 };
    const queued = giveOrder(giveOrder(start, world, order), world, attack);

    const next = giveOrder(queued, world, { ...order, size: 100 });

    expect(next.army.brittany).toBe(13_600);
    expect(next.orders).toEqual([{ ...order, size: 6_900 }, attack]);
  });

  it('refuses more soldiers than the garrison less its orders', () => {
    const ordered = giveOrder(start, world, order);

    expect(() => giveOrder(ordered, world, { ...order, size: 6_801 })).toThrow(RangeError);
  });

  it.each([
    ['a region that is not a neighbour', { from: 'brittany', to: 'corsica', size: 1 }],
    ['a foreign region beyond the neighbours', { from: 'brittany', to: 'bavaria', size: 1 }],
    ['a foreign region to march from', { from: 'bavaria', to: 'normandy', size: 1 }],
    ['no soldiers', { ...order, size: 0 }],
    ['more soldiers than the garrison', { ...order, size: 13_601 }],
    ['a fraction of a soldier', { ...order, size: 1.5 }],
  ])('refuses an order with %s', (_, refused) => {
    expect(() => giveOrder(start, world, refused)).toThrow(RangeError);
  });
});

describe('cancelOrder', () => {
  it('drops the order', () => {
    const start = newGame(world, 'FRA', 7);
    const ordered = giveOrder(start, world, { from: 'brittany', to: 'normandy', size: 6_800 });

    expect(cancelOrder(ordered, 'brittany', 'normandy')).toEqual(start);
    expect(cancelOrder(start, 'brittany', 'normandy')).toEqual(start);
  });
});

describe('isDefeated', () => {
  it('holds once the player has no region left', () => {
    const start = newGame(world, 'DEU', 7);

    expect(isDefeated(start)).toBe(false);
    expect(isDefeated({ ...start, ownership: { ...start.ownership, bavaria: 'FRA' } })).toBe(true);
  });
});

describe('isVictorious', () => {
  it('holds once the player holds every region, and not while another country holds one', () => {
    const start = newGame(rhine, 'FRA', 7);
    const allButBasel = { ...start.ownership, saarland: 'FRA', baden: 'FRA' };

    expect(isVictorious(start)).toBe(false);
    expect(isVictorious({ ...start, ownership: allButBasel })).toBe(false);
    expect(isVictorious({ ...start, ownership: { ...allButBasel, basel: 'FRA' } })).toBe(true);
  });
});

describe('enemies', () => {
  it('gives the countries at war with a country, from either side of each pair, in the order of ids', () => {
    const wars: GameState = {
      ...newGame(rhine, 'FRA', 7),
      wars: [
        { sides: ['DEU', 'FRA'], calmSince: 2 },
        { sides: ['CHE', 'DEU'], calmSince: 2 },
        { sides: ['CHE', 'FRA'], calmSince: 2 },
      ],
    };

    expect(enemies(wars, 'FRA')).toEqual(['CHE', 'DEU']);
    expect(enemies(wars, 'DEU')).toEqual(['CHE', 'FRA']);
    expect(enemies({ ...wars, wars: [] }, 'FRA')).toEqual([]);
  });
});

describe('countriesAtWar', () => {
  it('gives every country in a war once, in the order of ids', () => {
    const wars: GameState = {
      ...newGame(rhine, 'FRA', 7),
      wars: [
        { sides: ['DEU', 'FRA'], calmSince: 2 },
        { sides: ['CHE', 'DEU'], calmSince: 2 },
      ],
    };

    expect(countriesAtWar(wars)).toEqual(['CHE', 'DEU', 'FRA']);
    expect(countriesAtWar({ ...wars, wars: [] })).toEqual([]);
  });
});

describe('turnsToPeace', () => {
  const start = newGame(world, 'FRA', 7);
  const calm: GameState = { ...start, wars: [{ sides: ['DEU', 'FRA'], calmSince: 2 }] };

  it('counts the calm turns a country at war still needs down to 0, and stays there', () => {
    const counts = [2, 3, 4, 7].map((turn) => turnsToPeace({ ...calm, turn }, 'DEU'));

    expect(PEACE_CALM_TURNS).toBe(2);
    expect(counts).toEqual([2, 1, 0, 0]);
  });

  it('has no end while the country fights for a goal, and goes by the calm once that is over', () => {
    const left = (goal: Goal) =>
      turnsToPeace(
        { ...calm, turn: 3, wars: [{ sides: ['DEU', 'FRA'], calmSince: 2, goals: { DEU: goal } }] },
        'DEU',
      );

    expect(left({ region: 'normandy', since: 2 })).toBe(Infinity);
    expect(left({ ally: 'CHE' })).toBe(Infinity);
    expect(left({ over: 3 })).toBe(1);
  });

  it('gives nothing for a country at peace', () => {
    expect(turnsToPeace(calm, 'FRA')).toBeUndefined();
  });
});

describe('peaceOffers', () => {
  const start = newGame(world, 'FRA', 7);

  it('gives an enemy as it comes to agree to peace, then once in a pause', () => {
    const calm: GameState = { ...start, wars: [{ sides: ['DEU', 'FRA'], calmSince: 5 }] };
    const offered = Array.from({ length: 60 }, (_, index) => index + 1).filter(
      (turn) => peaceOffers({ ...calm, turn }).length > 0,
    );

    expect(offered).toEqual([7, 27, 47]);
    expect(peaceOffers({ ...calm, turn: 7 })).toEqual(['DEU']);
  });

  it('waits for the goal of the enemy to be over', () => {
    const offered = (goal: Goal) =>
      Array.from({ length: 40 }, (_, index) => index + 1).filter(
        (turn) =>
          peaceOffers({
            ...start,
            turn,
            wars: [{ sides: ['DEU', 'FRA'], calmSince: 5, goals: { DEU: goal } }],
          }).length > 0,
      );

    expect(offered({ region: 'normandy', since: 5 })).toEqual([]);
    expect(offered({ over: 12 })).toEqual([12, 32]);
    expect(offered({ over: 6 })).toEqual([7, 27]);
  });

  it('leaves out the wars of others', () => {
    const wars: GameState['wars'] = [{ sides: ['CHE', 'DEU'], calmSince: 5 }];

    expect(peaceOffers({ ...start, turn: 7, wars })).toEqual([]);
  });
});

describe('makePeace', () => {
  const start = newGame(rhine, 'FRA', 7);
  const atWar: GameState = { ...start, turn: 4, wars: [{ sides: ['DEU', 'FRA'], calmSince: 2 }] };
  const give = (state: GameState, from: RegionId, to: RegionId, size: number) =>
    giveOrder(state, rhine, { from, to, size });
  const ordered = setRecruitment(
    give(
      give(
        give(give(atWar, 'alsace', 'baden', 4_000), 'alsace', 'lorraine', 1_000),
        'lorraine',
        'saarland',
        2_000,
      ),
      'alsace',
      'basel',
      3_000,
    ),
    'alsace',
    1_000,
  );

  it("finds the player's orders into the regions of a country", () => {
    expect(ordersAgainst(ordered, 'DEU')).toEqual<Order[]>([
      { from: 'alsace', to: 'baden', size: 4_000 },
      { from: 'lorraine', to: 'saarland', size: 2_000 },
    ]);
  });

  it("ends the war and drops the player's orders into the country's regions, keeping the rest", () => {
    const peace = makePeace(ordered, 'DEU');

    expect(peace.wars).toEqual([]);
    expect(peace.orders).toEqual<Order[]>([
      { from: 'alsace', to: 'lorraine', size: 1_000 },
      { from: 'alsace', to: 'basel', size: 3_000 },
    ]);
    expect(peace.recruits).toEqual(ordered.recruits);
  });

  it('refuses a country with calm turns to go, or one at peace', () => {
    expect(() => makePeace({ ...ordered, turn: 3 }, 'DEU')).toThrow(RangeError);
    expect(() => makePeace(ordered, 'CHE')).toThrow(RangeError);
  });
});

describe('knownGarrison', () => {
  const sighted: GameState = {
    ...newGame(world, 'FRA', 7),
    turn: 2,
    intel: {
      FRA: { bavaria: { turn: 1, soldiers: 22_400 } },
      DEU: { alsace: { turn: 2, soldiers: 30_000 }, normandy: { turn: 1, soldiers: 5 } },
    },
  };

  it("gives the whole garrison of a region of the player's, undated", () => {
    expect(knownGarrison(sighted, 'alsace')).toEqual({ soldiers: 30_000 });
  });

  it('gives the sighting of a foreign region, dated by its turn', () => {
    expect(knownGarrison(sighted, 'bavaria')).toEqual({ turn: 1, soldiers: 22_400 });
  });

  it('gives nothing for a foreign region never sighted', () => {
    expect(knownGarrison(newGame(world, 'FRA', 7), 'bavaria')).toBeUndefined();
  });

  it("gives what another country knows: its own garrisons, its sightings and no one else's", () => {
    expect(knownGarrison(sighted, 'bavaria', 'DEU')).toEqual({ soldiers: 52_400 });
    expect(knownGarrison(sighted, 'normandy', 'DEU')).toEqual({ turn: 1, soldiers: 5 });
    expect(knownGarrison(sighted, 'brittany', 'DEU')).toBeUndefined();
  });

  it('gives a sighting of the turn itself as the garrison, undated', () => {
    expect(knownGarrison(sighted, 'alsace', 'DEU')).toEqual({ soldiers: 30_000 });
  });
});

describe('countryTotals', () => {
  const start = newGame(world, 'FRA', 7);

  it("sums the people and soldiers of the country's regions only", () => {
    expect(countryTotals(start, 'FRA')).toEqual({
      population: 3_400_000 + 3_300_000 + 340_000 + 1_900_000,
      army: 13_600 + 0 + 1_400 + 30_000,
    });
  });

  it('follows the regions that change hands', () => {
    const captured = { ...start, ownership: { ...start.ownership, alsace: 'DEU' } };

    expect(countryTotals(captured, 'DEU')).toEqual({
      population: 13_100_000 + 1_900_000,
      army: 52_400 + 30_000,
    });
  });

  it('counts nothing for a country without regions', () => {
    expect(countryTotals(start, 'ITA')).toEqual({ population: 0, army: 0 });
  });
});
