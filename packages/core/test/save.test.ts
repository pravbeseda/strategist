import { describe, expect, it } from 'vitest';

import {
  ALLIANCE,
  endTurn,
  fortify,
  fromSave,
  giveOrder,
  loadWorld,
  GRATITUDE_LIMIT,
  MISSION_LIMIT,
  newGame,
  NO_SHARES,
  RELATIONS_LIMIT,
  SAVE_VERSION,
  setRecruitment,
  SHARED_ENEMY_LIMIT,
  toSave,
} from '../src/index.ts';

const world = loadWorld(
  {
    regions: [
      { id: 'brittany', names: { en: 'Brittany', ru: 'Бретань' } },
      { id: 'normandy', names: { en: 'Normandy', ru: 'Нормандия' } },
      { id: 'bavaria', names: { en: 'Bavaria', ru: 'Бавария' } },
    ],
    neighbours: {
      brittany: { normandy: 100 },
      normandy: { brittany: 100, bavaria: 100 },
      bavaria: { normandy: 100 },
    },
  },
  {
    countries: [
      {
        id: 'FRA',
        names: { en: 'France', ru: 'Франция' },
        nation: { en: 'French', ru: 'французы' },
        color: '#3a6ea5',
      },
      {
        id: 'DEU',
        names: { en: 'Germany', ru: 'Германия' },
        nation: { en: 'Germans', ru: 'немцы' },
        color: '#c9a227',
      },
    ],
    welfare: { FRA: 63, DEU: 63 },
    ownership: { brittany: 'FRA', normandy: 'FRA', bavaria: 'DEU' },
    population: { brittany: 3_400_000, normandy: 3_300_000, bavaria: 13_100_000 },
    army: { brittany: 13_600, normandy: 13_200, bavaria: 52_400 },
  },
);

const save = {
  version: SAVE_VERSION,
  turn: 3,
  country: 'FRA',
  wars: [{ sides: ['DEU', 'FRA'], calmSince: 2 }],
  relations: [
    {
      sides: ['DEU', 'FRA'],
      peaceSince: 3,
      grievance: 45,
      sharedEnemy: 0,
      gratitude: 0,
      missions: [0, 0],
    },
  ],
  missions: {},
  offers: [],
  offered: [],
  seed: 42,
  countries: {
    FRA: {
      treasury: 1_234.5,
      shares: { welfare: 12, espionage: 5, culture: 35, training: 0 },
      espionage: 40.5,
      reputation: -40,
      culture: 30.25,
      welfare: 41.5,
      training: 12.5,
    },
    DEU: {
      treasury: 98_765_432.1,
      shares: NO_SHARES,
      espionage: 30,
      reputation: 0,
      culture: 0,
      welfare: 63,
      training: 44.25,
    },
  },
  ownership: { brittany: 'FRA', normandy: 'FRA', bavaria: 'DEU' },
  population: { brittany: 3.5e6, normandy: 3.3e6, bavaria: 1.3e7 },
  army: { brittany: 6_800, normandy: 13_200, bavaria: 52_400 },
  orders: [{ from: 'brittany', to: 'normandy', size: 6_800 }],
  recruits: {},
  forts: { normandy: 2 },
  fortifying: [],
  intel: {
    FRA: { bavaria: { turn: 2, soldiers: 27_500 } },
    DEU: { normandy: { turn: 1, soldiers: 9_000 } },
  },
  seenTraining: {
    FRA: { DEU: { turn: 2, level: 40.5 } },
    DEU: { FRA: { turn: 3, level: 12.5 } },
  },
  taken: {},
  rebelling: {},
  joined: {},
  givenBack: [],
  warned: { DEU: 2 },
  attitudes: {
    brittany: { FRA: 52.5 },
    normandy: { FRA: 52.5, DEU: 1.9 },
    bavaria: { DEU: 51.9, FRA: 5 },
  },
  nations: {
    brittany: { FRA: 1 },
    normandy: { FRA: 0.875, DEU: 0.125 },
    bavaria: { DEU: 0.95, FRA: 0.05 },
  },
};
const order = save.orders[0];
/** The save with the attitudes of Normandy alone changed to `attitudes`. */
const mixed = (attitudes: unknown) => ({
  ...save,
  attitudes: { ...save.attitudes, normandy: attitudes },
});
/** The save with the nations of Normandy alone changed to `nations`. */
const peopled = (nations: unknown) => ({
  ...save,
  nations: { ...save.nations, normandy: nations },
});
/** The save with Bavaria handed over this turn, but for `changes`. */
const handed = (changes: Record<string, unknown>) => ({
  ...save,
  givenBack: [{ region: 'bavaria', to: 'DEU', wars: [], answered: 0, left: [], ...changes }],
});
const war = (sides: unknown, calmSince: unknown) => ({ sides, calmSince });
/** The save with the relations of each of `sides` alone. */
const related = (...sides: unknown[]) => ({
  ...save,
  relations: sides.map((pair) => ({ ...save.relations[0], sides: pair })),
});
/** The save at peace, with the relations of Germany and France changed by `values`. */
const between = (values: Record<string, unknown>) => ({
  ...save,
  wars: [],
  relations: [{ ...save.relations[0], ...values }],
});
/** The same with the two at war, as the save has them. */
const atWar = (values: Record<string, unknown>) => ({ ...between(values), wars: save.wars });
/** The save with one sighting, France's unless another `country` is given. */
const sighting = (region: string, turn: unknown, soldiers: unknown, country = 'FRA') => ({
  ...save,
  intel: { [country]: { [region]: { turn, soldiers } } },
});
/** The save with France holding `treasury` coins and recruiting `recruits`. */
const recruiting = (treasury: number, recruits: unknown) => ({
  ...save,
  countries: { ...save.countries, FRA: { ...save.countries.FRA, treasury } },
  recruits,
});
/** The save with France holding `treasury` coins and ordering the forts of `fortifying` to rise. */
const fortifying = (treasury: number, regions: unknown, recruits: unknown = {}) => ({
  ...recruiting(treasury, recruits),
  fortifying: regions,
});
/**
 * The save at its first turn: no war has started or moved relations, and no battle has given a
 * sighting.
 */
const firstTurn = {
  ...save,
  turn: 1,
  wars: [],
  relations: [],
  intel: {},
  seenTraining: {},
  warned: {},
  countries: { ...save.countries, FRA: { ...save.countries.FRA, reputation: 0 } },
};
/** The save with Germany holding Normandy since `taken`. */
const occupied = (taken: unknown) => ({
  ...save,
  ownership: { ...save.ownership, normandy: 'DEU' },
  intel: { FRA: save.intel.FRA },
  taken: { normandy: taken },
});
/** The save with one sighting of France's, of the training of `country`. */
const seenLevel = (country: string, turn: unknown, level: unknown) => ({
  ...save,
  seenTraining: { FRA: { [country]: { turn, level } } },
});
/** The save with Germany's state changed by `values`. */
const germany = (values: Record<string, unknown>) => ({
  ...save,
  countries: { ...save.countries, DEU: { ...save.countries.DEU, ...values } },
});
/** The save at its first turn, with no spies yet. */
const spylessFirstTurn = {
  ...firstTurn,
  countries: {
    FRA: { ...firstTurn.countries.FRA, culture: 0, welfare: 63, training: 0, espionage: 0 },
    DEU: { ...firstTurn.countries.DEU, training: 0, espionage: 0 },
  },
};

describe('toSave and fromSave', () => {
  it('round-trip a game through JSON', () => {
    // A fort in Normandy keeps half of Bavaria's garrison from outnumbering it.
    const start = { ...newGame(world, 'FRA', 7), forts: { normandy: 1 } };
    const turns = endTurn(endTurn(start, world).state, world).state;
    const state = fortify(
      setRecruitment(
        giveOrder(turns, world, { from: 'normandy', to: 'brittany', size: 200 }),
        'brittany',
        1_000,
      ),
      'normandy',
    );

    const stored: unknown = JSON.parse(JSON.stringify(toSave(state)));

    expect(fromSave(world, stored)).toEqual(state);
  });

  it('round-trip a captured region and an order from it', () => {
    const start = newGame(world, 'FRA', 7);
    const strong = { ...start, army: { ...start.army, normandy: 110_000 } };
    const captured = endTurn(
      giveOrder(strong, world, { from: 'normandy', to: 'bavaria', size: 110_000 }),
      world,
    ).state;
    const state = giveOrder(captured, world, { from: 'bavaria', to: 'normandy', size: 100 });

    const stored: unknown = JSON.parse(JSON.stringify(toSave(state)));

    expect(fromSave(world, stored)).toEqual(state);
  });

  it("load a recruitment up to 1 % of a region's people that the treasury pays", () => {
    const saved = recruiting(35_000_000, { brittany: 34_000, normandy: 1_000 });

    expect(fromSave(world, saved)?.recruits).toEqual(saved.recruits);
  });

  it('load the forts of every region, from the first level to the highest', () => {
    const forts = { brittany: 1, normandy: 2, bavaria: 3 };

    expect(fromSave(world, { ...save, forts })?.forts).toEqual(forts);
  });

  it('cut a recruitment to what the people and the treasury allow, as after a change of the prices', () => {
    const crowded = recruiting(1e9, { brittany: 35_001 });
    const dear = recruiting(35_000_000, { brittany: 34_000, normandy: 1_001 });
    const unpaid = recruiting(34_000_000, { brittany: 34_000, normandy: 1 });
    const beside = fortifying(4_001_000, ['normandy', 'brittany'], { brittany: 2 });

    expect(fromSave(world, crowded)?.recruits).toEqual({ brittany: 35_000 });
    expect(fromSave(world, dear)?.recruits).toEqual({ brittany: 34_000, normandy: 1_000 });
    expect(fromSave(world, unpaid)?.recruits).toEqual({ brittany: 34_000 });
    expect(fromSave(world, beside)?.recruits).toEqual({ brittany: 1 });
  });

  it('load the forts ordered that the treasury pays with the recruitment', () => {
    // Normandy's third level costs 3,000,000 coins, Brittany's first 1,000,000, a recruit 1,000.
    const saved = fortifying(4_001_000, ['normandy', 'brittany'], { brittany: 1 });

    expect(fromSave(world, saved)?.fortifying).toEqual(['normandy', 'brittany']);
  });

  it("load every country's sightings of foreign regions from the turns before", () => {
    expect(fromSave(world, save)?.intel).toEqual(save.intel);
  });

  it("load a sighting of the game's turn of a region its country's spies see, with its garrison", () => {
    // Both have one border, France spies of 40.5 and Germany of 30, and Bavaria holds 52,400.
    const spied = sighting('bavaria', 3, 52_400);
    // With the levels the other way round, Germany's spies see Normandy's 13,200.
    const german = {
      ...sighting('normandy', 3, 13_200, 'DEU'),
      countries: {
        FRA: { ...save.countries.FRA, espionage: 30 },
        DEU: { ...save.countries.DEU, espionage: 40.5 },
      },
    };

    expect(fromSave(world, spied)?.intel).toEqual(spied.intel);
    expect(fromSave(world, german)?.intel).toEqual(german.intel);
  });

  it('load a game of a build that gave no warnings', () => {
    // As stored: JSON has no undefined.
    const older: unknown = JSON.parse(JSON.stringify({ ...save, warned: undefined }));
    const loaded = fromSave(world, older);

    expect(loaded?.warned).toEqual({});
    // Saved again it is as that build left it, by which the last turn's report is told again.
    expect(loaded && toSave(loaded)).toEqual(older);
    expect(loaded && Object.keys(toSave(loaded))).not.toContain('warned');
  });

  it('load a disbanding of the soldiers not ordered out, and a game of a build that had none', () => {
    const saved = { ...save, disbanding: { normandy: 13_200 } };
    const loaded = fromSave(world, saved);
    const older = fromSave(world, save);

    expect(loaded?.disbanding).toEqual({ normandy: 13_200 });
    expect(loaded && toSave(loaded)).toEqual(saved);
    expect(older?.disbanding).toEqual({});
    expect(older && Object.keys(toSave(older))).not.toContain('disbanding');
  });

  it('load the armies abroad, and a game of a build that had none', () => {
    const saved = { ...save, abroad: { normandy: { DEU: 700 } } };
    const loaded = fromSave(world, saved);
    const older = fromSave(world, save);

    expect(loaded?.abroad).toEqual({ normandy: { DEU: 700 } });
    expect(loaded && toSave(loaded)).toEqual(saved);
    expect(older?.abroad).toEqual({});
    expect(older && Object.keys(toSave(older))).not.toContain('abroad');
  });

  it('load an order to withdraw an army abroad, of no more soldiers than it has', () => {
    const withdrawing = (size: number) => ({
      ...save,
      abroad: { bavaria: { FRA: 500 } },
      orders: [{ from: 'bavaria', to: 'normandy', size }],
    });

    expect(fromSave(world, withdrawing(500))?.orders).toHaveLength(1);
    expect(fromSave(world, withdrawing(501))).toBeUndefined();
    expect(fromSave(world, { ...withdrawing(500), abroad: {} })).toBeUndefined();
  });

  it('load the turn each region began to rise in, the one being played included', () => {
    expect(fromSave(world, occupied(1))?.taken).toEqual({ normandy: 1 });
    expect(fromSave(world, occupied(2))?.taken).toEqual({ normandy: 2 });
    expect(fromSave(world, occupied(3))?.taken).toEqual({ normandy: 3 });
    expect(fromSave(world, { ...save, taken: { brittany: 2 } })?.taken).toEqual({ brittany: 2 });
  });

  it('load the nations of every region, and give a game of a build that had none those of its seed', () => {
    const older: unknown = JSON.parse(JSON.stringify({ ...save, nations: undefined }));

    expect(fromSave(world, save)?.nations).toEqual(save.nations);
    expect(fromSave(world, older)?.nations).toEqual(newGame(world, 'DEU', save.seed).nations);
  });

  it('load the attitudes of every region, none too', () => {
    const loaded = fromSave(world, mixed({ DEU: 0.01, FRA: 100 }));

    expect(loaded?.attitudes.normandy).toEqual({ DEU: 0.01, FRA: 100 });
    expect(fromSave(world, mixed({}))?.attitudes.normandy).toEqual({});
  });

  it('load the welfare of each country between its bounds', () => {
    expect(fromSave(world, save)?.countries.FRA?.welfare).toBe(41.5);
    for (const welfare of [1, 100]) {
      expect(fromSave(world, germany({ welfare }))?.countries.DEU?.welfare).toBe(welfare);
    }
  });

  it('load a culture from none to far past a hundred', () => {
    expect(fromSave(world, save)?.countries.FRA?.culture).toBe(30.25);
    for (const culture of [0, 250.5]) {
      expect(fromSave(world, germany({ culture }))?.countries.DEU?.culture).toBe(culture);
    }
  });

  it('load the training of each army, and every sighting of one', () => {
    expect(fromSave(world, save)?.countries.FRA?.training).toBe(12.5);
    expect(fromSave(world, germany({ training: 0 }))?.countries.DEU?.training).toBe(0);
    expect(fromSave(world, save)?.seenTraining).toEqual(save.seenTraining);
  });

  it('load the shares of the budget, more than all of it too', () => {
    expect(fromSave(world, save)?.countries.FRA?.shares).toEqual({
      welfare: 12,
      espionage: 5,
      culture: 35,
      training: 0,
    });
    const shares = { welfare: 50, espionage: 0, culture: 100, training: 0 };
    expect(fromSave(world, germany({ shares }))?.countries.DEU?.shares).toEqual(shares);
  });

  it('load every value of the countries, the level of the spies included', () => {
    expect(fromSave(world, save)?.countries).toEqual(save.countries);
  });

  it('load a game of the first turn, with no spies yet', () => {
    expect(fromSave(world, spylessFirstTurn)?.countries).toEqual(spylessFirstTurn.countries);
  });

  it('load the reputation of each country, down to the worst', () => {
    expect(fromSave(world, save)?.countries.FRA?.reputation).toBe(-40);
    expect(fromSave(world, germany({ reputation: -100 }))?.countries.DEU?.reputation).toBe(-100);
  });

  it('load the relations of a pair, each of their points from none to its limit', () => {
    const none = between({
      peaceSince: 1,
      grievance: 0,
      sharedEnemy: 0,
      gratitude: 0,
      missions: [0, 0],
    });
    const most = between({
      grievance: RELATIONS_LIMIT,
      sharedEnemy: SHARED_ENEMY_LIMIT,
      gratitude: GRATITUDE_LIMIT,
      missions: [MISSION_LIMIT, MISSION_LIMIT],
    });

    expect(fromSave(world, save)?.relations).toEqual(save.relations);
    expect(fromSave(world, none)?.relations).toEqual(none.relations);
    expect(fromSave(world, most)?.relations).toEqual(most.relations);
    expect(fromSave(world, related())?.relations).toEqual([]);
  });

  it('load what stands of a treaty of open borders, and the offers of one', () => {
    for (const borders of [
      { kind: 'open', since: 2 },
      { kind: 'open', since: 3 },
      { kind: 'closed', since: 3 },
      { kind: 'refused', since: 1 },
    ]) {
      const told = between({ borders });
      expect(fromSave(world, told)?.relations).toEqual(told.relations);
    }
    const offers = { ...save, wars: [], relations: [], offers: ['DEU'], offered: ['DEU'] };
    expect(fromSave(world, offers)?.offers).toEqual(['DEU']);
    expect(fromSave(world, offers)?.offered).toEqual(['DEU']);
  });

  it('load what stands of an alliance, and the offers of one', () => {
    for (const extra of [
      { alliance: { kind: 'standing', since: 2 }, bond: ALLIANCE.bond },
      { alliance: { kind: 'ended', since: 3 }, bond: 1 },
      { alliance: { kind: 'refused', since: 1 } },
      { bond: 1 },
    ]) {
      const told = between(extra);
      expect(fromSave(world, told)?.relations).toEqual(told.relations);
    }
    const offers = { ...save, wars: [], relations: [] };
    const told = { ...offers, allianceOffers: ['DEU'], allianceOffered: ['DEU'] };
    const state = fromSave(world, told);
    expect(state).toMatchObject({ allianceOffers: ['DEU'], allianceOffered: ['DEU'] });
    expect(state && toSave(state)).toMatchObject({
      allianceOffers: ['DEU'],
      allianceOffered: ['DEU'],
    });
  });

  it('fit as the builds before the alliances left them', () => {
    const state = fromSave(world, { ...save, wars: [], relations: [] });

    expect(state).toMatchObject({ allianceOffers: [], allianceOffered: [] });
    expect(Object.keys(state ? toSave(state) : {})).not.toContain('allianceOffers');
  });

  it('load the regions up in rebellion and those that have just joined the player', () => {
    const told = {
      ...save,
      rebelling: { bavaria: 'FRA' },
      joined: { normandy: 'DEU' },
      givenBack: ['bavaria'],
    };

    expect(fromSave(world, told)?.rebelling).toEqual(told.rebelling);
    expect(fromSave(world, told)?.joined).toEqual(told.joined);
    // As the builds before the handovers told it: by the region alone.
    expect(fromSave(world, told)?.givenBack).toEqual([
      { region: 'bavaria', to: 'DEU', wars: [], answered: 0, left: [] },
    ]);
    const given = { region: 'bavaria', to: 'DEU', wars: ['DEU'], answered: 2, left: ['DEU'] };
    expect(fromSave(world, { ...save, givenBack: [given] })?.givenBack).toEqual([given]);
  });

  it('load the missions of neighbours at peace', () => {
    const visited = { ...save, wars: [], missions: { FRA: 'DEU', DEU: 'FRA' } };

    expect(fromSave(world, visited)?.missions).toEqual(visited.missions);
  });

  it('load an order from a region the save gives the player', () => {
    const saved = {
      ...save,
      ownership: { ...save.ownership, bavaria: 'FRA' },
      orders: [{ from: 'bavaria', to: 'normandy', size: 1 }],
      intel: {},
    };

    expect(fromSave(world, saved)?.orders).toEqual(saved.orders);
  });

  it.each([
    ['another version', { ...save, version: SAVE_VERSION + 1 }],
    ['a missing region', { ...save, population: { brittany: 3.5e6, normandy: 3.3e6 } }],
    ['an extra region', { ...save, population: { ...save.population, atlantis: 1 } }],
    ['a negative population', { ...save, population: { ...save.population, bavaria: -1 } }],
    [
      'a population that is not a number',
      { ...save, population: { ...save.population, bavaria: null } },
    ],
    ['turn 0', { ...save, turn: 0 }],
    ['a turn past the safe integers', { ...save, turn: Number.MAX_SAFE_INTEGER + 1 }],
    [
      'a population past the safe integers',
      { ...save, population: { ...save.population, bavaria: Number.MAX_VALUE } },
    ],
    ['a fractional turn', { ...save, turn: 1.5 }],
    ['no population', { ...save, population: undefined }],
    ['no armies', { ...save, army: undefined }],
    ['a region without an army', { ...save, army: { brittany: 6_800, normandy: 13_200 } }],
    ['a negative army', { ...save, army: { ...save.army, bavaria: -1 } }],
    ['a fraction of a soldier', { ...save, army: { ...save.army, bavaria: 0.5 } }],
    [
      'more soldiers in all than the safe integers hold',
      { ...save, army: { ...save.army, normandy: Number.MAX_SAFE_INTEGER } },
    ],
    [
      'more soldiers with the recruits than the safe integers hold',
      {
        ...recruiting(1e9, { brittany: 1 }),
        army: { ...save.army, normandy: Number.MAX_SAFE_INTEGER - 6_800 - 52_400 },
      },
    ],
    ['no orders', { ...save, orders: undefined }],
    ['an order of a region not on the map', { ...save, orders: [{ ...order, to: 'atlantis' }] }],
    ['no ownership', { ...save, ownership: undefined }],
    ['a region without an owner', { ...save, ownership: { brittany: 'FRA', normandy: 'FRA' } }],
    ['an owner not in the scenario', { ...save, ownership: { ...save.ownership, bavaria: 'ATL' } }],
    ['an order from a foreign region', { ...save, orders: [{ ...order, from: 'bavaria' }] }],
    [
      'an order from a region the save gives away',
      { ...save, ownership: { ...save.ownership, brittany: 'DEU' } },
    ],
    [
      'an order beyond the neighbours',
      { ...save, orders: [{ ...order, from: 'brittany', to: 'bavaria' }] },
    ],
    ['an order of no soldiers', { ...save, orders: [{ ...order, size: 0 }] }],
    ['orders above their garrison', { ...save, orders: [{ ...order, size: 6_801 }] }],
    ['an order of a fractional size', { ...save, orders: [{ ...order, size: 1.5 }] }],
    [
      'two orders on one route',
      {
        ...save,
        orders: [
          { ...order, size: 1 },
          { ...order, size: 1 },
        ],
      },
    ],
    ['an order that is not an object', { ...save, orders: ['brittany'] }],
    ['no recruitment', { ...save, recruits: undefined }],
    ['a recruitment that is not an object', { ...save, recruits: [] }],
    ['a recruitment in a foreign region', recruiting(1e9, { bavaria: 1 })],
    ['a recruitment in a region not on the map', recruiting(1e9, { atlantis: 1 })],
    ['a recruitment of no soldiers', recruiting(1e9, { brittany: 0 })],
    ['a recruitment of a fraction of a soldier', recruiting(1e9, { brittany: 1.5 })],
    ['a disbanding that is not an object', { ...save, disbanding: [] }],
    ['a disbanding in a foreign region', { ...save, disbanding: { bavaria: 1 } }],
    ['a disbanding of no soldiers', { ...save, disbanding: { normandy: 0 } }],
    ['a disbanding of a fraction of a soldier', { ...save, disbanding: { normandy: 1.5 } }],
    ['a disbanding of more than the garrison', { ...save, disbanding: { normandy: 13_201 } }],
    ['a disbanding of soldiers ordered out', { ...save, disbanding: { brittany: 1 } }],
    [
      'a disbanding where the region recruits',
      { ...recruiting(1e9, { normandy: 1 }), disbanding: { normandy: 1 } },
    ],
    ['armies abroad that are not an object', { ...save, abroad: [] }],
    ['an army abroad in a region not on the map', { ...save, abroad: { atlantis: { DEU: 1 } } }],
    ['a region fought for by nobody', { ...save, abroad: { normandy: {} } }],
    ['an army of a country not on the map', { ...save, abroad: { normandy: { ITA: 1 } } }],
    ['an army abroad of no soldiers', { ...save, abroad: { normandy: { DEU: 0 } } }],
    ['an army abroad of a fraction of a soldier', { ...save, abroad: { normandy: { DEU: 1.5 } } }],
    ['no forts', { ...save, forts: undefined }],
    ['forts that are not an object', { ...save, forts: ['normandy'] }],
    ['a fort of a region not on the map', { ...save, forts: { atlantis: 1 } }],
    ['a fort of level 0', { ...save, forts: { normandy: 0 } }],
    ['a fort above the highest level', { ...save, forts: { normandy: 4 } }],
    ['a fort of a fractional level', { ...save, forts: { normandy: 1.5 } }],
    ['no forts ordered', { ...save, fortifying: undefined }],
    ['forts ordered that are not a list', fortifying(1e9, { brittany: true })],
    ['a fort ordered in a foreign region', fortifying(1e9, ['bavaria'])],
    ['a fort ordered twice', fortifying(1e9, ['brittany', 'brittany'])],
    [
      'a fort ordered at the highest level',
      { ...fortifying(1e9, ['normandy']), forts: { normandy: 3 } },
    ],
    ['forts ordered above what the treasury pays', fortifying(3_999_999, ['normandy', 'brittany'])],
    ['no wars', { ...save, wars: undefined }],
    ['wars that are not a list', { ...save, wars: 'DEU' }],
    ['a war that is not a record', { ...save, wars: ['DEU'] }],
    ['a war with no sides', { ...save, wars: [{ calmSince: 2 }] }],
    ['a war of one side', { ...save, wars: [war(['DEU'], 2)] }],
    ['a war of three sides', { ...save, wars: [war(['DEU', 'FRA', 'ITA'], 2)] }],
    ['a war with a country not in the scenario', { ...save, wars: [war(['ATL', 'FRA'], 2)] }],
    ['a war of a country with itself', { ...save, wars: [war(['FRA', 'FRA'], 2)] }],
    ['a war with its sides out of order', { ...save, wars: [war(['FRA', 'DEU'], 2)] }],
    ['a war listed twice', { ...save, wars: [war(['DEU', 'FRA'], 2), war(['DEU', 'FRA'], 3)] }],
    ...(
      [
        ['of no side', { ITA: { over: 2 } }],
        ['that is no record', { DEU: 'normandy' }],
        ['of nothing', { DEU: {} }],
        ['for a region not on the map', { DEU: { region: 'atlantis', since: 2 } }],
        ['for a region of no turn', { DEU: { region: 'normandy' } }],
        ['from after the turn', { DEU: { region: 'normandy', since: 4 } }],
        ['to help a country not in the scenario', { DEU: { ally: 'ATL' } }],
        ['to help the enemy', { DEU: { ally: 'FRA' } }],
        ['over after the turn', { DEU: { over: 4 } }],
        ['both set and over', { DEU: { region: 'normandy', since: 2, over: 2 } }],
      ] as const
    ).map(([what, goals]): [string, unknown] => [
      `a goal of war ${what}`,
      { ...save, wars: [{ ...war(['DEU', 'FRA'], 2), goals }] },
    ]),
    ['a calm with no start', { ...save, wars: [{ sides: ['DEU', 'FRA'] }] }],
    ['a calm begun before any war could start', { ...save, wars: [war(['DEU', 'FRA'], 1)] }],
    ['a calm begun after the turn', { ...save, wars: [war(['DEU', 'FRA'], 4)] }],
    ['a calm begun within a turn', { ...save, wars: [war(['DEU', 'FRA'], 2.5)] }],
    ['no relations', { ...save, relations: undefined }],
    ['relations that are not a list', { ...save, relations: {} }],
    ['relations of a pair that are not a record', { ...save, relations: [-45] }],
    ['relations with no sides', related(undefined)],
    ['relations of one side', related(['DEU'])],
    ['relations of three sides', related(['DEU', 'FRA', 'ITA'])],
    ['relations with a country not in the scenario', related(['ATL', 'FRA'])],
    ['relations of a country with itself', related(['FRA', 'FRA'])],
    ['relations with their sides out of order', related(['FRA', 'DEU'])],
    ['relations of a pair listed twice', related(['DEU', 'FRA'], ['DEU', 'FRA'])],
    ['a peace of no turn', between({ peaceSince: undefined })],
    ['a peace from before the game', between({ peaceSince: 0 })],
    ['a peace from after the turn', between({ peaceSince: 4 })],
    ['a peace from within a turn', between({ peaceSince: 2.5 })],
    ['no grievance, not even none', between({ grievance: undefined })],
    ['a grievance that is not a number', between({ grievance: '45' })],
    ['a grievance below none', between({ grievance: -1 })],
    ['a grievance above the worst', between({ grievance: RELATIONS_LIMIT + 1 })],
    ['a grievance of a fraction', between({ grievance: 4.5 })],
    ['nothing told of shared enemies', between({ sharedEnemy: undefined })],
    ['less than nothing from a shared enemy', between({ sharedEnemy: -1 })],
    ['more than shared enemies give', between({ sharedEnemy: SHARED_ENEMY_LIMIT + 1 })],
    ['a fraction from a shared enemy', between({ sharedEnemy: 1.5 })],
    ['nothing told of gratitude', between({ gratitude: undefined })],
    ['less than no gratitude', between({ gratitude: -1 })],
    ['more gratitude than there is', between({ gratitude: GRATITUDE_LIMIT + 1 })],
    ['a fraction of gratitude', between({ gratitude: 1.5 })],
    ['nothing told of missions', between({ missions: undefined })],
    ['what one mission gave alone', between({ missions: [4] })],
    ['more than a mission gives', between({ missions: [0, MISSION_LIMIT + 1] })],
    ['less than nothing from a mission', between({ missions: [-1, 0] })],
    ['a fraction from a mission', between({ missions: [0.5, 0] })],
    ['a peace of a pair at war', atWar({ peaceSince: 2 })],
    ['something from a shared enemy to a pair at war', atWar({ sharedEnemy: 6 })],
    ['gratitude to a pair at war', atWar({ gratitude: 6 })],
    ['something from a mission to a pair at war', atWar({ missions: [0, 4] })],
    ['open borders at war', atWar({ borders: { kind: 'open', since: 2 } })],
    ['an alliance at war', atWar({ alliance: { kind: 'standing', since: 2 } })],
    ['what an alliance gave at war', atWar({ bond: 1 })],
    ['an alliance that is not an object', between({ alliance: 'standing' })],
    ['an alliance of no kind there is', between({ alliance: { kind: 'secret', since: 2 } })],
    ['an alliance since the first turn', between({ alliance: { kind: 'standing', since: 1 } })],
    ['an alliance since a turn to come', between({ alliance: { kind: 'standing', since: 4 } })],
    ['an alliance ended in no turn', between({ alliance: { kind: 'ended' } })],
    ['an alliance ended before the first turn', between({ alliance: { kind: 'ended', since: 0 } })],
    [
      'an alliance ended too long ago',
      { ...between({ alliance: { kind: 'ended', since: 1 } }), turn: 9 },
    ],
    ['an alliance that gave nothing told', between({ bond: 0 })],
    ['an alliance that gave too much', between({ bond: ALLIANCE.bond + 1 })],
    [
      'an offer of an alliance to an ally',
      { ...between({ alliance: { kind: 'standing', since: 2 } }), allianceOffers: ['DEU'] },
    ],
    ['an offer of an alliance at war', { ...save, allianceOffered: ['DEU'] }],
    ['borders that are not an object', between({ borders: 'open' })],
    ['borders of no kind there is', between({ borders: { kind: 'ajar', since: 2 } })],
    ['borders open since the first turn', between({ borders: { kind: 'open', since: 1 } })],
    ['borders open since a turn to come', between({ borders: { kind: 'open', since: 4 } })],
    ['borders closed since no turn', between({ borders: { kind: 'closed' } })],
    ['borders closed before the first turn', between({ borders: { kind: 'closed', since: 0 } })],
    [
      'borders refused too long ago',
      { ...between({ borders: { kind: 'refused', since: 1 } }), turn: 9 },
    ],
    ['no list of offers', { ...save, offers: undefined }],
    ['no list of offers to the player', { ...save, offered: undefined }],
    ['an offer to an enemy', { ...save, offers: ['DEU'] }],
    ['an offer to no country', { ...save, wars: [], relations: [], offers: [null] }],
    ['an offer to the player', { ...save, wars: [], relations: [], offered: ['FRA'] }],
    ['an offer made twice', { ...save, wars: [], relations: [], offers: ['DEU', 'DEU'] }],
    [
      'an offer to a partner',
      { ...between({ borders: { kind: 'open', since: 2 } }), offers: ['DEU'] },
    ],
    ['no list of missions', { ...save, missions: undefined }],
    ['missions that are not an object', { ...save, missions: [] }],
    ['a mission with an enemy', { ...save, missions: { FRA: 'DEU' } }],
    ['a mission with no country', { ...save, wars: [], missions: { FRA: null } }],
    ['a mission with the country itself', { ...save, wars: [], missions: { FRA: 'FRA' } }],
    [
      'a mission with a country not in the scenario',
      { ...save, wars: [], missions: { FRA: 'ATL' } },
    ],
    ['a mission of a country not in the scenario', { ...save, wars: [], missions: { ATL: 'FRA' } }],
    ['relations before any turn has ended', { ...spylessFirstTurn, relations: save.relations }],
    ['no sightings', { ...save, intel: undefined }],
    ['sightings that are not an object', { ...save, intel: [] }],
    ['the sightings of a country not in the scenario', sighting('bavaria', 2, 1, 'ATL')],
    ["a country's sightings that are not an object", { ...save, intel: { FRA: [] } }],
    ['a sighting that is not an object', { ...save, intel: { FRA: { bavaria: 27_500 } } }],
    ["a sighting of another country's own region", sighting('bavaria', 2, 1, 'DEU')],
    [
      "another country's sighting from the save's turn of a region its spies do not see",
      sighting('normandy', 3, 13_200, 'DEU'),
    ],
    ['a sighting of a region not on the map', sighting('atlantis', 2, 1)],
    ["a sighting of the player's region", sighting('normandy', 2, 1)],
    ['a sighting from turn 0', sighting('bavaria', 0, 1)],
    [
      "a sighting from the save's turn of other soldiers than the garrison",
      sighting('bavaria', 3, 1),
    ],
    [
      "a sighting from the save's turn of a region whose holder has as many spies",
      { ...sighting('bavaria', 3, 52_400), countries: germany({ espionage: 40.5 }).countries },
    ],
    [
      "a sighting from the save's turn of a region away from the border",
      {
        ...sighting('bavaria', 3, 52_400),
        ownership: { ...save.ownership, normandy: 'DEU' },
        orders: [],
      },
    ],
    ["a sighting from a turn after the save's", sighting('bavaria', 4, 52_400)],
    ['a sighting from within a turn', sighting('bavaria', 1.5, 1)],
    ['a sighting without a turn', sighting('bavaria', undefined, 1)],
    ['a sighting of negative soldiers', sighting('bavaria', 2, -1)],
    ['a sighting of a fraction of a soldier', sighting('bavaria', 2, 0.5)],
    ['a sighting past the safe integers', sighting('bavaria', 2, Number.MAX_SAFE_INTEGER + 1)],
    ['no countries', { ...save, countries: undefined }],
    ['a missing country', { ...save, countries: { FRA: save.countries.FRA } }],
    [
      'the state of a country not in the scenario',
      { ...save, countries: { ...save.countries, ATL: save.countries.DEU } },
    ],
    [
      'a country state that is not an object',
      { ...save, countries: { ...save.countries, DEU: 0 } },
    ],
    ['a missing treasury', germany({ treasury: undefined })],
    ['a treasury that is not a number', germany({ treasury: '0' })],
    ['a treasury below 0', germany({ treasury: -0.1 })],
    ['a treasury of NaN', germany({ treasury: NaN })],
    ['an infinite treasury', germany({ treasury: -Infinity })],
    ['a treasury past the safe integers', germany({ treasury: 2 ** 53 })],
    ['no level of the spies', germany({ espionage: undefined })],
    ['a level of the spies that is not a number', germany({ espionage: '0' })],
    ['a level of the spies below 0', germany({ espionage: -0.1 })],
    ['an infinite level of the spies', germany({ espionage: Infinity })],
    ['spies before any turn has ended', firstTurn],
    ['no reputation', germany({ reputation: undefined })],
    ['a reputation that is not a number', germany({ reputation: '0' })],
    ['a reputation above 0', germany({ reputation: 1 })],
    ['a reputation below the worst', germany({ reputation: -101 })],
    ['a reputation of a fraction', germany({ reputation: -0.5 })],
    [
      'a reputation lost before any turn has ended',
      {
        ...spylessFirstTurn,
        countries: {
          ...spylessFirstTurn.countries,
          DEU: { ...spylessFirstTurn.countries.DEU, reputation: -10 },
        },
      },
    ],
    ['no welfare', germany({ welfare: undefined })],
    ['a welfare below the least', germany({ welfare: 0.9 })],
    ['a welfare above the most', germany({ welfare: 100.1 })],
    ['a welfare that is no number', germany({ welfare: Number.NaN })],
    [
      "a welfare other than the scenario's before any turn has ended",
      {
        ...spylessFirstTurn,
        countries: {
          ...spylessFirstTurn.countries,
          DEU: { ...spylessFirstTurn.countries.DEU, welfare: 62 },
        },
      },
    ],
    ['no training', germany({ training: undefined })],
    ['a training below 0', germany({ training: -0.1 })],
    ['a training above 100', germany({ training: 100.1 })],
    [
      'a training before any turn has ended',
      {
        ...spylessFirstTurn,
        countries: {
          ...spylessFirstTurn.countries,
          DEU: { ...spylessFirstTurn.countries.DEU, training: 1 },
        },
      },
    ],
    ['no sightings of a training', { ...save, seenTraining: undefined }],
    ['a sighting of a training by no country', { ...save, seenTraining: { ATL: {} } }],
    ['a sighting of its own training', seenLevel('FRA', 2, 40)],
    ['a sighting of the training of no country', seenLevel('ATL', 2, 40)],
    ['a sighting of a training above 100', seenLevel('DEU', 2, 100.1)],
    ['a sighting of a training of a turn to come', seenLevel('DEU', 4, 44.25)],
    ['a sighting of a training that is not the one of this turn', seenLevel('DEU', 3, 40)],
    ['no culture', germany({ culture: undefined })],
    ['a culture below 0', germany({ culture: -0.1 })],
    ['an infinite culture', germany({ culture: Infinity })],
    ['a culture that is no number', germany({ culture: Number.NaN })],
    [
      'a culture before any turn has ended',
      {
        ...spylessFirstTurn,
        countries: {
          ...spylessFirstTurn.countries,
          DEU: { ...spylessFirstTurn.countries.DEU, culture: 1 },
        },
      },
    ],
    ['no shares of the budget', germany({ shares: undefined })],
    ['a missing share', germany({ shares: { welfare: 5, culture: 5 } })],
    ['a fractional share', germany({ shares: { ...NO_SHARES, culture: 2.5 } })],
    ['a negative share', germany({ shares: { ...NO_SHARES, espionage: -1 } })],
    ['a share above 100', germany({ shares: { ...NO_SHARES, culture: 101 } })],
    ['no turns taken', { ...save, taken: undefined }],
    ['turns taken that are not an object', { ...save, taken: [] }],
    ['a turn taken of a region not on the map', { ...save, taken: { atlantis: 2 } }],
    ['a turn taken that has not yet begun', occupied(4)],
    ['a turn taken of 0', occupied(0)],
    ['a turn taken within a turn', occupied(1.5)],
    ['a turn taken whose people rise no more', { ...occupied(2), turn: 6 }],
    ['no rebellions told', { ...save, rebelling: undefined }],
    ['rebellions that are not an object', { ...save, rebelling: [] }],
    ['a rebellion of a region not on the map', { ...save, rebelling: { atlantis: 'DEU' } }],
    ['a rebellion for no country of the world', { ...save, rebelling: { normandy: 'ITA' } }],
    ['a rebellion for the holder', { ...save, rebelling: { normandy: 'FRA' } }],
    ['no regions told to have joined', { ...save, joined: undefined }],
    ['a region that joined from the player', { ...save, joined: { normandy: 'FRA' } }],
    ['a region that joined another country', { ...save, joined: { bavaria: 'DEU' } }],
    ['warnings that are not an object', { ...save, warned: [] }],
    ['a warning of a country not in the scenario', { ...save, warned: { ATL: 2 } }],
    ['a warning on turn 0', { ...save, warned: { DEU: 0 } }],
    ["a warning on a turn after the save's", { ...save, warned: { DEU: 4 } }],
    ['no regions told to be given back', { ...save, givenBack: undefined }],
    ['a region given back that is not on the map', { ...save, givenBack: ['atlantis'] }],
    ['a region given back that the player holds', { ...save, givenBack: ['normandy'] }],
    ['a region given back twice', { ...save, givenBack: ['bavaria', 'bavaria'] }],
    ['a region handed over to another than its holder', handed({ to: 'FRA' })],
    ['a region handed over in a war with no country', handed({ wars: ['ATL'] })],
    ['a region handed over after less than no answer', handed({ answered: -1 })],
    ['a region handed over after leaving no country', handed({ left: 'DEU' })],
    ['a region that joined from nowhere', { ...save, joined: { normandy: 7 } }],
    ['nations that are not an object', { ...save, nations: [] }],
    ['a region left out of the nations', { ...save, nations: { brittany: { FRA: 1 } } }],
    ['nations of a region that are not an object', peopled([1])],
    ['a region without a nation', peopled({})],
    ['a nation of no country', peopled({ FRA: 0.5, ATL: 0.5 })],
    ['a nation of nobody', peopled({ FRA: 1, DEU: 0 })],
    ['a nation that is not a number', peopled({ FRA: '1' })],
    ['nations of less than the whole people', peopled({ FRA: 0.5, DEU: 0.4 })],
    ['nations of more than the whole people', peopled({ FRA: 1, DEU: 0.1 })],
    ['no attitudes', { ...save, attitudes: undefined }],
    ['attitudes that are not an object', { ...save, attitudes: [] }],
    [
      'a region left out of the attitudes',
      { ...save, attitudes: { brittany: { FRA: 50 }, bavaria: { DEU: 50 } } },
    ],
    [
      'attitudes of a region not on the map',
      { ...save, attitudes: { ...save.attitudes, atlantis: {} } },
    ],
    ['attitudes of a region that are not an object', mixed([50])],
    ['an attitude of 0', mixed({ FRA: 0 })],
    ['an attitude towards a country not of the world', mixed({ FRA: 40, ATL: 1 })],
    ['a negative attitude', mixed({ FRA: 40, DEU: -1 })],
    ['an attitude that is not a number', mixed({ FRA: '40' })],
    ['an attitude above 100', mixed({ FRA: 100.5 })],
    ['no seed', { ...save, seed: undefined }],
    ['a negative seed', { ...save, seed: -1 }],
    ['a fractional seed', { ...save, seed: 0.5 }],
    ['a seed past 32 bits', { ...save, seed: 2 ** 32 }],
    ['no country', { ...save, country: undefined }],
    ['a country not in the scenario', { ...save, country: 'ATL' }],
    ['a country that is not a string', { ...save, country: 7 }],
    ['not an object', 'turn 3'],
    ['nothing', null],
  ])('reject a save with %s', (_, saved) => {
    expect(fromSave(world, saved)).toBeUndefined();
  });
});
