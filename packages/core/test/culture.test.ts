import { describe, expect, it } from 'vitest';

import { attitudeShare, isOwnLand, spreadCulture } from '../src/culture.ts';
import {
  ATTITUDE_START,
  ATTITUDE_WEAR,
  attitudeOf,
  attitudesIn,
  BETTER_LIFE_GAIN,
  borderShare,
  budget,
  CULTURE_GAIN,
  cultureSpending,
  endTurn,
  favourite,
  INFLUENCE_FADE,
  INFLUENCE_RINGS,
  loadWorld,
  MAX_CULTURE_SHARE,
  newGame,
  setCulture,
} from '../src/index.ts';
import type { GameState } from '../src/index.ts';
import { depth, france as world, funds, rhine } from './worlds.ts';

const start = newGame(world, 'FRA', 7);
/** The start with Germany having spent `culture` percent of its income on culture the turn before. */
const spending = (culture: number): GameState => ({
  ...start,
  countries: { ...start.countries, DEU: { ...funds(0), culture } },
});

describe('the attitudes of a new game', () => {
  it("hold each region's people at the start towards its first owner alone", () => {
    expect(ATTITUDE_START).toBe(50);
    expect(start.attitudes).toEqual({
      brittany: { FRA: 50 },
      normandy: { FRA: 50 },
      corsica: { FRA: 50 },
      bavaria: { DEU: 50 },
      alsace: { FRA: 50 },
    });
    expect(start.countries.FRA?.culture).toBe(0);
  });
});

describe('attitudeOf, attitudeShare, attitudesIn and favourite', () => {
  const mixed = (attitudes: Record<string, number>) => ({ attitudes: { normandy: attitudes } });

  it('find the attitude towards a country, its share, each country best liked first, and the favourite', () => {
    const state = mixed({ DEU: 20, FRA: 60 });

    expect(attitudeOf(state, 'normandy', 'DEU')).toBe(20);
    expect(attitudeOf(state, 'normandy', 'CHE')).toBe(0);
    expect(attitudeOf(state, 'brittany', 'FRA')).toBe(0);
    expect(attitudeShare(state, 'normandy', 'FRA')).toBe(0.75);
    expect(attitudeShare(state, 'normandy', 'CHE')).toBe(0);
    expect(attitudeShare(state, 'brittany', 'FRA')).toBe(0);
    expect(attitudesIn(state, 'normandy')).toEqual([
      { country: 'FRA', attitude: 60 },
      { country: 'DEU', attitude: 20 },
    ]);
    expect(favourite(state, 'normandy')).toBe('FRA');
  });

  it('take the first by id among equals, and know no favourite of a region without attitudes', () => {
    expect(favourite(mixed({ FRA: 30, DEU: 30 }), 'normandy')).toBe('DEU');
    expect(
      attitudesIn(mixed({ FRA: 30, DEU: 30 }), 'normandy').map(({ country }) => country),
    ).toEqual(['DEU', 'FRA']);
    expect(favourite(mixed({}), 'normandy')).toBeUndefined();
    expect(favourite(mixed({}), 'brittany')).toBeUndefined();
    expect(attitudesIn(mixed({}), 'normandy')).toEqual([]);
  });
});

describe('isOwnLand', () => {
  it('is true of the favourite alone, whoever held the region first', () => {
    const state = { attitudes: { normandy: { DEU: 70, FRA: 40, CHE: 40 } } };

    expect(isOwnLand(start, 'normandy', 'FRA')).toBe(true);
    expect(isOwnLand(start, 'normandy', 'DEU')).toBe(false);
    expect(isOwnLand(state, 'normandy', 'DEU')).toBe(true);
    expect(isOwnLand(state, 'normandy', 'FRA')).toBe(false);
  });

  it('is true of the first country by id among equals, and of none without attitudes', () => {
    const state = { attitudes: { normandy: { FRA: 40, DEU: 40 } } };

    expect(isOwnLand(state, 'normandy', 'DEU')).toBe(true);
    expect(isOwnLand(state, 'normandy', 'FRA')).toBe(false);
    expect(isOwnLand({ attitudes: {} }, 'normandy', 'FRA')).toBe(false);
  });
});

describe('borderShare', () => {
  it('gives the part of the border of a region that lies with the regions of a country', () => {
    const { ownership } = start;
    const surrounding = { ...ownership, brittany: 'DEU' };

    expect(borderShare({ ownership }, world, 'normandy', 'DEU')).toBeCloseTo(2 / 3, 12);
    expect(borderShare({ ownership }, world, 'normandy', 'FRA')).toBeCloseTo(1 / 3, 12);
    expect(borderShare({ ownership }, world, 'bavaria', 'FRA')).toBeCloseTo(1, 12);
    expect(borderShare({ ownership: surrounding }, world, 'normandy', 'DEU')).toBeCloseTo(1, 12);
  });

  it('is 0 without a common border, and for an island', () => {
    expect(borderShare(start, world, 'brittany', 'DEU')).toBe(0);
    expect(borderShare(start, world, 'corsica', 'FRA')).toBe(0);
  });
});

describe('spreadCulture', () => {
  const deep = newGame(depth, 'FRA', 7);
  /** France spends a coin a person of its 1 900 000 in Alsace; Germany nothing. */
  const coin = new Map([['FRA', 1_900_000]]);
  /** The reach of France in Baden, a third of whose border is with Alsace. */
  const NEXT = Math.sqrt(1 / 3);
  const welfare = (fra: number, deu: number) => ({
    ...deep,
    countries: {
      ...deep.countries,
      FRA: { ...funds(0), welfare: fra },
      DEU: { ...funds(0), welfare: deu },
    },
  });

  it('raises the attitude next to a spender by the root of the common border, and less in each ring away', () => {
    expect([CULTURE_GAIN, ATTITUDE_WEAR, INFLUENCE_FADE, INFLUENCE_RINGS]).toEqual([
      6.25, 0.25, 0.7, 4,
    ]);
    const attitudes = spreadCulture(welfare(63, 63), depth, coin);

    expect(attitudes.alsace?.FRA).toBeCloseTo(50 + 6.25 * 0.5 - 0.25, 12);
    expect(attitudes.baden?.FRA).toBeCloseTo(6.25 * NEXT - 0.25, 12);
    expect(attitudes.palatinate?.FRA).toBeCloseTo(6.25 * NEXT * 0.7 - 0.25, 12);
    expect(attitudes.swabia?.FRA).toBeCloseTo(6.25 * NEXT * 0.7 - 0.25, 12);
    expect(attitudes.franconia?.FRA).toBeCloseTo(6.25 * NEXT * 0.49 - 0.25, 12);
    expect(attitudes.heligoland).toEqual({ DEU: 49.75 });
    expect(attitudes.baden?.DEU).toBe(49.75);
  });

  it('reaches a region a country surrounds as its own, and a further one by the nearest way', () => {
    // France holds all around Swabia, and Palatinate borders its Baden and Franconia.
    const around = {
      ...welfare(63, 63),
      ownership: { ...deep.ownership, baden: 'FRA', franconia: 'FRA' },
      attitudes: {},
    };
    const people = 1_900_000 + 2_800_000 + 1_700_000;
    expect(spreadCulture(around, depth, new Map([['FRA', people]])).swabia?.FRA).toBeCloseTo(
      6.25 - 0.25,
      12,
    );

    // Switzerland's Basel has a quarter of the border of Alsace and a third of that of Baden, so
    // its influence reaches Saarland, next to both, through Baden.
    const swiss = { ...newGame(rhine, 'CHE', 7), attitudes: {} };
    const even = { FRA: funds(0), DEU: funds(0), CHE: funds(0) };
    const reached = spreadCulture(
      { ...swiss, countries: even },
      rhine,
      new Map([['CHE', 200_000]]),
    );
    expect(reached.alsace?.CHE).toBeCloseTo(6.25 * 0.5 - 0.25, 12);
    expect(reached.baden?.CHE).toBeCloseTo(6.25 * NEXT - 0.25, 12);
    expect(reached.saarland?.CHE).toBeCloseTo(6.25 * NEXT * 0.7 - 0.25, 12);
    expect(reached.lorraine?.CHE).toBeCloseTo(6.25 * 0.5 * 0.7 - 0.25, 12);
  });

  it('reaches a region that barely touches a country as if it did not, through its neighbours', () => {
    // A hundredth of the border of Alsace is with Switzerland's Basel, a third of that of Baden.
    const narrow = {
      ...rhine,
      borderShares: new Map([
        ...rhine.borderShares,
        [
          'alsace',
          new Map([
            ['basel', 0.01],
            ['baden', 0.99],
          ]),
        ],
      ]),
    };
    const start = newGame(rhine, 'CHE', 7);
    const even = { FRA: funds(0), DEU: funds(0), CHE: funds(0) };
    const reached = spreadCulture(
      { ...start, attitudes: {}, countries: even },
      narrow,
      new Map([['CHE', 200_000]]),
    );

    expect(reached.baden?.CHE).toBeCloseTo(6.25 * NEXT - 0.25, 12);
    expect(reached.alsace?.CHE).toBeCloseTo(6.25 * NEXT * 0.7 - 0.25, 12);
    // Behind Alsace and Saarland, as far from Baden by either.
    expect(reached.lorraine?.CHE).toBeCloseTo(6.25 * NEXT * 0.49 - 0.25, 12);
  });

  it('reaches every region up to four away by the best way there, however long, and none further', () => {
    // Nine regions in a circle and France's the first, which its next one barely touches; one more
    // lies behind the fifth, five away.
    const circle = Array.from({ length: 9 }, (_, place) => `r${String(place)}`);
    const beyond = 'beyond';
    const ids = [...circle, beyond];
    const neighbours: Record<string, Record<string, number>> = Object.fromEntries(
      ids.map((id) => [id, {}]),
    );
    const link = (one: string, other: string, length: number) => {
      neighbours[one] = { ...neighbours[one], [other]: length };
      neighbours[other] = { ...neighbours[other], [one]: length };
    };
    circle.forEach((id, place) => {
      link(id, circle[(place + 1) % circle.length] ?? '', place === 0 ? 0.01 : 100);
    });
    link('r4', beyond, 100);
    const every = <T>(value: T) => Object.fromEntries(ids.map((id) => [id, value]));
    const round = loadWorld(
      { regions: ids.map((id) => ({ id, names: { en: id, ru: id } })), neighbours },
      {
        countries: [...world.countries.values()],
        welfare: { FRA: 63, DEU: 63 },
        ownership: { ...every('DEU'), r0: 'FRA' },
        population: every(1_000_000),
        army: every(0),
      },
    );
    const state = { ...newGame(round, 'FRA', 7), attitudes: {} };
    const reached = spreadCulture(
      { ...state, countries: { FRA: funds(0), DEU: funds(0) } },
      round,
      new Map([['FRA', 1_000_000]]),
    );

    // Half the border of the last is with France; from it the influence goes all the way round.
    ['r8', 'r7', 'r6', 'r5', 'r4', 'r3', 'r2', 'r1'].forEach((id, steps) => {
      expect(reached[id]?.FRA).toBeCloseTo(6.25 * Math.sqrt(1 / 2) * 0.7 ** steps - 0.25, 12);
    });
    expect(reached[beyond]?.FRA).toBeUndefined();
  });

  it('raises an attitude by what it lacks of 100, and never past it', () => {
    const fond = { ...deep, attitudes: { ...deep.attitudes, baden: { DEU: 50, FRA: 90 } } };

    expect(spreadCulture(fond, depth, coin).baden?.FRA).toBeCloseTo(
      90 + 6.25 * NEXT * 0.1 - 0.25,
      12,
    );
    expect(spreadCulture(deep, depth, new Map([['FRA', 1_900_000_000]])).alsace?.FRA).toBe(99.75);
  });

  it('draws the people of a poorer holder to a country by the gap in welfare, and drops an attitude at 0', () => {
    expect(BETTER_LIFE_GAIN).toBe(3.5);
    const attitudes = spreadCulture(welfare(83, 63), depth, new Map());

    expect(attitudes.alsace).toEqual({ FRA: 49.75 });
    expect(attitudes.baden?.FRA).toBeCloseTo(3.5 * NEXT * 0.2 - 0.25, 12);
    expect(attitudes.palatinate?.FRA).toBeCloseTo(3.5 * NEXT * 0.7 * 0.2 - 0.25, 12);
    expect(attitudes.franconia).toEqual({ DEU: 49.75 });
    expect(spreadCulture(welfare(43, 63), depth, new Map()).baden).toEqual({ DEU: 49.75 });
  });
});

describe('setCulture', () => {
  it("sets the whole percent of the player's income spent on culture", () => {
    expect(MAX_CULTURE_SHARE).toBe(100);
    expect(setCulture(start, 35).countries.FRA?.culture).toBe(35);
    expect(setCulture(start, 100).countries.FRA?.culture).toBe(100);
    expect(setCulture(start, 0)).toBe(start);
  });

  it('refuses a share that is not a whole percent from 0 to 100', () => {
    for (const share of [-1, 101, 2.5, Number.NaN]) {
      expect(() => setCulture(start, share)).toThrow(RangeError);
    }
  });
});

describe('cultureSpending', () => {
  it('takes the share of an income above 0, and nothing from one of 0 or below', () => {
    expect(cultureSpending(8_490_000, 50)).toBe(4_245_000);
    expect(cultureSpending(8_490_000, 0)).toBe(0);
    expect(cultureSpending(-450_000, 50)).toBe(0);
  });
});

describe('culture as a turn ends', () => {
  it('raises the attitude towards the country in its regions and further, less with distance', () => {
    const income = budget(start, world, 'FRA').income;
    const turn = endTurn(setCulture(start, 50), world);
    const flow = (CULTURE_GAIN * cultureSpending(income, 50)) / 8_940_000;

    expect(turn.state.countries.FRA?.treasury).toBe(income + income - cultureSpending(income, 50));
    expect(turn.state.countries.FRA?.culture).toBe(50);
    expect(turn.state.attitudes.brittany?.FRA).toBeCloseTo(50 + flow / 2 - ATTITUDE_WEAR, 12);
    expect(turn.state.attitudes.corsica?.FRA).toBeCloseTo(50 + flow / 2 - ATTITUDE_WEAR, 12);
    // France holds all the regions around Bavaria.
    expect(turn.state.attitudes.bavaria?.FRA).toBeCloseTo(flow - ATTITUDE_WEAR, 12);
  });

  it('lets the AI spend on its regions and further, as far as they reach', () => {
    const { attitudes, countries } = endTurn(spending(60), world).state;
    const german = attitudes.normandy?.DEU ?? 0;

    expect(countries.DEU?.culture).toBeGreaterThanOrEqual(40);
    expect(german).toBeGreaterThan(1);
    // Bavaria is two thirds of the border of Normandy and all that of Alsace.
    expect(attitudes.alsace?.DEU).toBeCloseTo(
      (german + ATTITUDE_WEAR) / Math.sqrt(2 / 3) - ATTITUDE_WEAR,
      12,
    );
    expect(attitudes.brittany?.DEU).toBeCloseTo(
      (german + ATTITUDE_WEAR) * INFLUENCE_FADE - ATTITUDE_WEAR,
      12,
    );
    expect(attitudes.corsica).toEqual({ FRA: 50 - ATTITUDE_WEAR });
  });

  it('adds nothing from a share of 0, or an income of 0 or below', () => {
    const broke = {
      ...setCulture(start, 50),
      army: { ...start.army, corsica: 1_000_000 },
    };
    const french = (state: GameState) =>
      Object.values(endTurn(state, world).state.attitudes).map((attitudes) => attitudes.FRA ?? 0);

    expect(french(broke)).toEqual(
      [50, 50, 50, 0, 50].map((value) => value && value - ATTITUDE_WEAR),
    );
    expect(french(start)).toEqual(french(broke));
  });

  it("lists each region whose favourite the turn's culture changed", () => {
    const close = { ...start, attitudes: { ...start.attitudes, normandy: { FRA: 50, DEU: 49.9 } } };
    const turn = endTurn({ ...close, countries: spending(60).countries }, world);

    expect(favourite(turn.state, 'normandy')).toBe('DEU');
    expect(turn.shifts).toEqual([{ region: 'normandy', country: 'DEU', previous: 'FRA' }]);
    expect(endTurn(start, world).shifts).toEqual([]);
  });
});
