import { AI_ODDS_CERTAIN, AI_ODDS_NEVER } from '../src/ai.ts';
import { sidesOf } from '../src/game.ts';
import { AVERAGE_WELFARE, budget, loadWorld, newGame, NO_SHARES } from '../src/index.ts';
import type { CountryId, CountryState, GameState, Relation, World } from '../src/index.ts';
import { between, Dice } from '../src/random.ts';
import type { Seed } from '../src/random.ts';

/**
 * A country holding `treasury` coins that spends no share of its budget, has no spies, a clean
 * reputation, no culture and the average welfare.
 */
export const funds = (treasury: number): CountryState => ({
  treasury,
  shares: NO_SHARES,
  espionage: 0,
  reputation: 0,
  culture: 0,
  welfare: AVERAGE_WELFARE,
  training: 0,
});

/** A new game in which no country spends on welfare yet, its first treasury included. */
export const frugalGame = (world: World, country: CountryId, seed: Seed): GameState => {
  const start = newGame(world, country, seed);
  const frugal = {
    ...start,
    countries: Object.fromEntries(
      Object.entries(start.countries).map(([id, values]) => [id, { ...values, shares: NO_SHARES }]),
    ),
  };
  return {
    ...frugal,
    countries: Object.fromEntries(
      Object.entries(frugal.countries).map(([id, values]) => {
        const treasury = Math.max(0, budget(frugal, world, id).income);
        return [id, { ...values, treasury }];
      }),
    ),
  };
};

/**
 * Two countries at relations of `value` until years of peace add to it: for an enemy they shared,
 * or, below 0, for a grievance.
 */
export const standing = (one: CountryId, other: CountryId, value: number): Relation => ({
  sides: sidesOf(one, other),
  peaceSince: 1,
  grievance: Math.max(0, -value),
  sharedEnemy: Math.max(0, value),
  gratitude: 0,
  missions: [0, 0],
});

/**
 * The state with each of `countries` knowing every foreign garrison as it stands, as if its spies
 * saw them all this turn. Change the armies before, not after.
 */
export const seeing = (state: GameState, ...countries: CountryId[]): GameState => ({
  ...state,
  intel: {
    ...state.intel,
    ...Object.fromEntries(
      countries.map((country) => [
        country,
        Object.fromEntries(
          Object.entries(state.army)
            .filter(([region]) => state.ownership[region] !== country)
            .map(([region, soldiers]) => [region, { turn: state.turn, soldiers }]),
        ),
      ]),
    ),
  },
});

/** Dice loaded to roll `values` in turn, and the last of them from then on. */
export const loaded = (...values: number[]): Dice => {
  const dice = new Dice(0);
  let rolled = 0;
  dice.roll = () => values[Math.min(rolled++, values.length - 1)] ?? 0;
  return dice;
};

/** Dice by which a country the AI plays attacks whatever it outnumbers, and nothing else. */
export const evenOdds = (): Dice => loaded(between(1, AI_ODDS_NEVER, AI_ODDS_CERTAIN));

/** Dice that go against every chance short of a certainty. */
export const against = (): Dice => loaded(1 - 2 ** -32);

/**
 * France and Germany: Brittany and Normandy are neighbours, Corsica an island. A third of the border
 * of Normandy is with Brittany.
 */
export const france = loadWorld(
  {
    regions: [
      { id: 'brittany', names: { en: 'Brittany', ru: 'Бретань' } },
      { id: 'normandy', names: { en: 'Normandy', ru: 'Нормандия' } },
      { id: 'corsica', names: { en: 'Corsica', ru: 'Корсика' } },
      { id: 'bavaria', names: { en: 'Bavaria', ru: 'Бавария' } },
      { id: 'alsace', names: { en: 'Alsace', ru: 'Эльзас' } },
    ],
    neighbours: {
      brittany: { normandy: 100 },
      normandy: { brittany: 100, bavaria: 200 },
      corsica: {},
      bavaria: { normandy: 200, alsace: 100 },
      alsace: { bavaria: 100 },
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
  },
);

/**
 * France, Germany and Switzerland around the Rhine, every region touching Alsace: Saarland and
 * Baden are German, Basel Swiss.
 */
export const rhine = loadWorld(
  {
    regions: [
      { id: 'alsace', names: { en: 'Alsace', ru: 'Эльзас' } },
      { id: 'lorraine', names: { en: 'Lorraine', ru: 'Лотарингия' } },
      { id: 'saarland', names: { en: 'Saarland', ru: 'Саар' } },
      { id: 'baden', names: { en: 'Baden', ru: 'Баден' } },
      { id: 'basel', names: { en: 'Basel', ru: 'Базель' } },
    ],
    neighbours: {
      alsace: { lorraine: 100, saarland: 100, baden: 100, basel: 100 },
      lorraine: { alsace: 100, saarland: 100 },
      saarland: { lorraine: 100, alsace: 100, baden: 100 },
      baden: { alsace: 100, saarland: 100, basel: 100 },
      basel: { alsace: 100, baden: 100 },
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
      {
        id: 'CHE',
        names: { en: 'Switzerland', ru: 'Швейцария' },
        nation: { en: 'Swiss', ru: 'швейцарцы' },
        color: '#b3474b',
      },
    ],
    welfare: { FRA: 63, DEU: 63, CHE: 63 },
    ownership: { alsace: 'FRA', lorraine: 'FRA', saarland: 'DEU', baden: 'DEU', basel: 'CHE' },
    population: {
      alsace: 1_900_000,
      lorraine: 2_300_000,
      saarland: 1_000_000,
      baden: 2_800_000,
      basel: 200_000,
    },
    army: { alsace: 10_000, lorraine: 3_000, saarland: 8_000, baden: 30_000, basel: 24_000 },
  },
);

const same = (text: string) => ({ en: text, ru: text });

/** The `rhine` with Italy in Piedmont, a neighbour of Alsace and of Basel, for four countries. */
export const alps = loadWorld(
  {
    regions: ['alsace', 'lorraine', 'saarland', 'baden', 'basel', 'piedmont'].map((id) => ({
      id,
      names: same(id),
    })),
    neighbours: {
      alsace: { lorraine: 100, saarland: 100, baden: 100, basel: 100, piedmont: 100 },
      lorraine: { alsace: 100, saarland: 100 },
      saarland: { lorraine: 100, alsace: 100, baden: 100 },
      baden: { alsace: 100, saarland: 100, basel: 100 },
      basel: { alsace: 100, baden: 100, piedmont: 100 },
      piedmont: { alsace: 100, basel: 100 },
    },
  },
  {
    countries: ['FRA', 'DEU', 'CHE', 'ITA'].map((id) => ({
      id,
      names: same(id),
      nation: same(id),
      color: '#3a6ea5',
    })),
    welfare: { FRA: 63, DEU: 63, CHE: 63, ITA: 63 },
    ownership: {
      ...{ alsace: 'FRA', lorraine: 'FRA', saarland: 'DEU', baden: 'DEU', basel: 'CHE' },
      piedmont: 'ITA',
    },
    population: {
      ...{ alsace: 1_900_000, lorraine: 2_300_000, saarland: 1_000_000, baden: 2_800_000 },
      ...{ basel: 2_000_000, piedmont: 2_000_000 },
    },
    army: {
      ...{ alsace: 5_000, lorraine: 5_000, saarland: 5_000, baden: 5_000, basel: 5_000 },
      piedmont: 5_000,
    },
  },
);

/**
 * Germany in depth behind Alsace, France's one region: Baden is the front, Palatinate and Swabia a
 * step behind it, Franconia two steps behind either, and Heligoland cut off from them all.
 */
export const depth = loadWorld(
  {
    regions: [
      { id: 'alsace', names: { en: 'Alsace', ru: 'Эльзас' } },
      { id: 'baden', names: { en: 'Baden', ru: 'Баден' } },
      { id: 'palatinate', names: { en: 'Palatinate', ru: 'Пфальц' } },
      { id: 'swabia', names: { en: 'Swabia', ru: 'Швабия' } },
      { id: 'franconia', names: { en: 'Franconia', ru: 'Франкония' } },
      { id: 'heligoland', names: { en: 'Heligoland', ru: 'Гельголанд' } },
    ],
    neighbours: {
      alsace: { baden: 100 },
      baden: { alsace: 100, palatinate: 100, swabia: 100 },
      palatinate: { baden: 100, franconia: 100 },
      swabia: { baden: 100, franconia: 100 },
      // Swabia first, so that the map's order, not this list's, picks between equals.
      franconia: { swabia: 100, palatinate: 100 },
      heligoland: {},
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
    ownership: {
      alsace: 'FRA',
      baden: 'DEU',
      palatinate: 'DEU',
      swabia: 'DEU',
      franconia: 'DEU',
      heligoland: 'DEU',
    },
    population: {
      alsace: 1_900_000,
      baden: 2_800_000,
      palatinate: 1_000_000,
      swabia: 1_500_000,
      franconia: 1_700_000,
      heligoland: 1_000,
    },
    army: {
      alsace: 10_000,
      baden: 30_000,
      palatinate: 1_000,
      swabia: 3,
      franconia: 7,
      heligoland: 100,
    },
  },
);
