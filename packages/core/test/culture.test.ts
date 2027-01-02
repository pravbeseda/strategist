import { describe, expect, it } from 'vitest';

import { attitudeShare, attitudesIn, isOwnLand, spreadCulture } from '../src/culture.ts';
import {
  ATTITUDE_START,
  ATTITUDE_WEAR,
  attitudeOf,
  BETTER_LIFE_GAIN,
  borderShare,
  budget,
  captureCulture,
  CULTURE_ABROAD,
  CULTURE_GAIN,
  CULTURE_PACE,
  cultureAfter,
  endTurn,
  favourite,
  giveOrder,
  heldCulture,
  INFLUENCE_FADE,
  INFLUENCE_RINGS,
  loadWorld,
  newGame,
  NO_SHARES,
  setShares,
} from '../src/index.ts';
import type { GameState } from '../src/index.ts';
import { depth, france as world, funds, rhine } from './worlds.ts';

const start = newGame(world, 'FRA', 7);
/** The start with France spending `culture` percent of its budget on culture. */
const cultured = (culture: number): GameState =>
  setShares(start, { ...NO_SHARES, welfare: 6, culture });
/** The state with France at a culture of `culture`. */
const known = (culture: number, state: GameState = start): GameState => ({
  ...state,
  countries: {
    ...state.countries,
    FRA: { ...(state.countries.FRA ?? funds(0)), culture },
  },
});
/** The start with Germany at a culture of `culture`, having spent as many percent on it. */
const spending = (culture: number): GameState => ({
  ...start,
  countries: {
    ...start.countries,
    DEU: { ...funds(0), culture, shares: { ...NO_SHARES, culture } },
  },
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
    expect(start.countries.FRA?.shares.culture).toBe(0);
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
  /** The reach of France in Baden, a third of whose border is with Alsace. */
  const NEXT = Math.sqrt(1 / 3);
  /** France in Alsace at a culture of `culture`, Germany with none, each at a welfare of its own. */
  const cultured = (culture: number, fra = 63, deu = 63) => ({
    ...deep,
    countries: {
      ...deep.countries,
      FRA: { ...funds(0), culture, welfare: fra },
      DEU: { ...funds(0), welfare: deu },
    },
  });
  /** What a culture of 100 adds abroad at full reach, with no better life to show. */
  const ABROAD = 6.25 * 0.5;

  it('raises the attitude at home by the culture, and abroad by half of that times the reach, less in each ring away', () => {
    expect([CULTURE_GAIN, CULTURE_ABROAD, ATTITUDE_WEAR]).toEqual([6.25, 0.5, 0.25]);
    expect([INFLUENCE_FADE, INFLUENCE_RINGS]).toEqual([0.7, 4]);
    const attitudes = spreadCulture(cultured(100), depth);

    expect(attitudes.alsace?.FRA).toBeCloseTo(50 + 6.25 * 0.5 - 0.25, 12);
    expect(attitudes.baden?.FRA).toBeCloseTo(ABROAD * NEXT - 0.25, 12);
    expect(attitudes.palatinate?.FRA).toBeCloseTo(ABROAD * NEXT * 0.7 - 0.25, 12);
    expect(attitudes.swabia?.FRA).toBeCloseTo(ABROAD * NEXT * 0.7 - 0.25, 12);
    expect(attitudes.franconia?.FRA).toBeCloseTo(ABROAD * NEXT * 0.49 - 0.25, 12);
    expect(attitudes.heligoland).toEqual({ DEU: 49.75 });
    expect(attitudes.baden?.DEU).toBe(49.75);
  });

  it('reaches a region a country surrounds as its own, and a further one by the nearest way', () => {
    // France holds all around Swabia, and Palatinate borders its Baden and Franconia.
    const around = {
      ...cultured(100),
      ownership: { ...deep.ownership, baden: 'FRA', franconia: 'FRA' },
      attitudes: {},
    };
    expect(spreadCulture(around, depth).swabia?.FRA).toBeCloseTo(ABROAD - 0.25, 12);

    // Switzerland's Basel has a quarter of the border of Alsace and a third of that of Baden, so
    // its influence reaches Saarland, next to both, through Baden.
    const swiss = { ...newGame(rhine, 'CHE', 7), attitudes: {} };
    const even = { FRA: funds(0), DEU: funds(0), CHE: { ...funds(0), culture: 100 } };
    const reached = spreadCulture({ ...swiss, countries: even }, rhine);
    expect(reached.alsace?.CHE).toBeCloseTo(ABROAD * 0.5 - 0.25, 12);
    expect(reached.baden?.CHE).toBeCloseTo(ABROAD * NEXT - 0.25, 12);
    expect(reached.saarland?.CHE).toBeCloseTo(ABROAD * NEXT * 0.7 - 0.25, 12);
    expect(reached.lorraine?.CHE).toBeCloseTo(ABROAD * 0.5 * 0.7 - 0.25, 12);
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
    const even = { FRA: funds(0), DEU: funds(0), CHE: { ...funds(0), culture: 100 } };
    const reached = spreadCulture({ ...start, attitudes: {}, countries: even }, narrow);

    expect(reached.baden?.CHE).toBeCloseTo(ABROAD * NEXT - 0.25, 12);
    expect(reached.alsace?.CHE).toBeCloseTo(ABROAD * NEXT * 0.7 - 0.25, 12);
    // Behind Alsace and Saarland, as far from Baden by either.
    expect(reached.lorraine?.CHE).toBeCloseTo(ABROAD * NEXT * 0.49 - 0.25, 12);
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
    const countries = { FRA: { ...funds(0), culture: 200 }, DEU: funds(0) };
    const reached = spreadCulture({ ...state, countries }, round);

    // Half the border of the last is with France; from it the influence goes all the way round.
    ['r8', 'r7', 'r6', 'r5', 'r4', 'r3', 'r2', 'r1'].forEach((id, steps) => {
      expect(reached[id]?.FRA).toBeCloseTo(2 * ABROAD * Math.sqrt(1 / 2) * 0.7 ** steps - 0.25, 12);
    });
    expect(reached[beyond]?.FRA).toBeUndefined();
  });

  it('raises an attitude by what it lacks of 100, and never past it', () => {
    const fond = {
      ...cultured(100),
      attitudes: { ...deep.attitudes, baden: { DEU: 50, FRA: 90 } },
    };

    expect(spreadCulture(fond, depth).baden?.FRA).toBeCloseTo(90 + ABROAD * NEXT * 0.1 - 0.25, 12);
    expect(spreadCulture(cultured(100_000), depth).alsace?.FRA).toBe(99.75);
  });

  it('is heard abroad the more the better a country lives than the holder, and no less if worse', () => {
    expect(BETTER_LIFE_GAIN).toBe(3);
    // 20 points better: half and three fifths of the gain at home.
    const attitudes = spreadCulture(cultured(50, 83, 63), depth);

    expect(attitudes.alsace?.FRA).toBeCloseTo(50 + 3.125 * 0.5 - 0.25, 12);
    expect(attitudes.baden?.FRA).toBeCloseTo(3.125 * 1.1 * NEXT - 0.25, 12);
    expect(attitudes.palatinate?.FRA).toBeCloseTo(3.125 * 1.1 * NEXT * 0.7 - 0.25, 12);
    expect(spreadCulture(cultured(50, 43, 63), depth).baden?.FRA).toBeCloseTo(
      3.125 * 0.5 * NEXT - 0.25,
      12,
    );
  });

  it('carries no better life without a culture, and drops an attitude at 0', () => {
    expect(spreadCulture(cultured(0, 100, 1), depth)).toEqual({
      alsace: { FRA: 49.75 },
      baden: { DEU: 49.75 },
      palatinate: { DEU: 49.75 },
      swabia: { DEU: 49.75 },
      franconia: { DEU: 49.75 },
      heligoland: { DEU: 49.75 },
    });
    const faint = {
      ...cultured(0),
      attitudes: { ...deep.attitudes, baden: { DEU: 50, FRA: 0.2 } },
    };
    expect(spreadCulture(faint, depth).baden).toEqual({ DEU: 49.75 });
  });
});

describe('the level of culture', () => {
  it('goes a twentieth of the way a turn to a hundred for each coin a person', () => {
    expect(CULTURE_PACE).toBe(0.05);
    expect(heldCulture(300_000, 1_000_000)).toBe(30);
    expect(heldCulture(300_000, 0)).toBe(0);
    expect(cultureAfter(10, 300_000, 1_000_000)).toBeCloseTo(11, 12);
    expect(cultureAfter(30, 300_000, 1_000_000)).toBe(30);
    expect(cultureAfter(200, 2_000_000, 1_000_000)).toBe(200);
  });

  it('halves in 14 turns without a coin', () => {
    const left = Array.from({ length: 14 }).reduce<number>(
      (level) => cultureAfter(level, 0, 1),
      60,
    );

    expect(left).toBeCloseTo(29.3, 1);
  });

  it('mixes a captured region in by its people, up or down, and nothing for a region held', () => {
    const state = {
      ...start,
      countries: { FRA: { ...funds(0), culture: 60 }, DEU: { ...funds(0), culture: 10 } },
    };
    const mixed = (60 * 8_940_000 + 10 * 13_100_000) / 22_040_000;

    expect(captureCulture(state, 'bavaria', 'FRA')).toBeCloseTo(mixed - 60, 12);
    expect(captureCulture(state, 'alsace', 'DEU')).toBeGreaterThan(0);
    expect(captureCulture(state, 'normandy', 'FRA')).toBe(0);
  });
});

describe('culture as a turn ends', () => {
  it('moves the culture by what was spent, and the attitudes by the culture the turn began with', () => {
    const state = known(40, cultured(50));
    const { disposable, culture, income } = budget(state, world, 'FRA');
    const turn = endTurn(state, world);
    const flow = CULTURE_GAIN * 0.4;

    expect(culture).toBe(disposable / 2);
    expect(turn.state.countries.FRA?.treasury).toBe((start.countries.FRA?.treasury ?? 0) + income);
    expect(turn.state.countries.FRA?.shares.culture).toBe(50);
    expect(turn.state.countries.FRA?.culture).toBeCloseTo(
      40 + 0.05 * ((100 * culture) / 8_940_000 - 40),
      12,
    );
    expect(turn.state.attitudes.brittany?.FRA).toBeCloseTo(50 + flow / 2 - ATTITUDE_WEAR, 12);
    expect(turn.state.attitudes.corsica?.FRA).toBeCloseTo(50 + flow / 2 - ATTITUDE_WEAR, 12);
    // France holds all the regions around Bavaria.
    expect(turn.state.attitudes.bavaria?.FRA).toBeCloseTo(
      flow * CULTURE_ABROAD - ATTITUDE_WEAR,
      12,
    );
  });

  it('takes a region in at the culture of the country it was taken from', () => {
    const open = {
      ...start,
      countries: { FRA: { ...funds(0), culture: 60 }, DEU: { ...funds(0), culture: 10 } },
      army: { ...start.army, bavaria: 0 },
    };
    const { state } = endTurn(
      giveOrder(open, world, { from: 'alsace', to: 'bavaria', size: 30_000 }),
      world,
    );

    expect(state.ownership.bavaria).toBe('FRA');
    // Bavaria's people, less the 13,100 who rose for Germany in vain.
    const mixed = (60 * 8_940_000 + 10 * 13_086_900) / 22_026_900;
    expect(state.countries.FRA?.culture).toBeCloseTo(mixed * 0.95, 9);
    // Germany lost its last region, and its culture moves no more.
    expect(state.countries.DEU?.culture).toBe(10);
  });

  it('lets the AI spend on its regions and further, as far as they reach', () => {
    const { attitudes, countries } = endTurn(spending(60), world).state;
    const german = attitudes.normandy?.DEU ?? 0;

    expect(countries.DEU?.shares.culture).toBeGreaterThanOrEqual(40);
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
    expect(Object.keys(attitudes.corsica ?? {})).toEqual(['FRA']);
  });

  it('wears where nothing is spent, or the army leaves nothing to spend', () => {
    const broke = { ...cultured(50), army: { ...start.army, corsica: 1_000_000 } };

    expect(endTurn(known(40), world).state.countries.FRA?.culture).toBeCloseTo(38, 12);
    expect(endTurn(known(40, broke), world).state.countries.FRA?.culture).toBeCloseTo(38, 12);
  });

  it("lists each region whose favourite the turn's culture changed", () => {
    const close = { ...start, attitudes: { ...start.attitudes, normandy: { FRA: 50, DEU: 49.9 } } };
    const turn = endTurn({ ...close, countries: spending(60).countries }, world);

    expect(favourite(turn.state, 'normandy')).toBe('DEU');
    expect(turn.shifts).toEqual([{ region: 'normandy', country: 'DEU', previous: 'FRA' }]);
    expect(endTurn(start, world).shifts).toEqual([]);
  });
});
