import { describe, expect, it } from 'vitest';

import { AI_REVIVE_CHANCE, aiHandsOver } from '../src/ai.ts';
import { mixed } from '../src/mixing.ts';
import {
  ALLIANCE,
  endTurn,
  fromSave,
  handOver,
  heirOf,
  heirsOf,
  JOINING_GRIEVANCE,
  newGame,
  relationsReasons,
  RETURN_GRATITUDE,
  staysOnGuard,
  toSave,
  turnChanges,
} from '../src/index.ts';
import type { CountryId, GameState, Nations, Relation, Turn, War } from '../src/index.ts';
import { alps, funds, loaded, rhine, seeing, standing } from './worlds.ts';

const start = newGame(rhine, 'FRA', 7);

/** France holds Baden, which was Germany's, its people of `nations`, beside its own two regions. */
const conquered = (nations: Nations = { DEU: 1 }, changes: Partial<GameState> = {}): GameState => ({
  ...start,
  turn: 9,
  ownership: { ...start.ownership, baden: 'FRA' },
  nations: { ...start.nations, baden: nations },
  ...changes,
});
const through = (state: GameState) => fromSave(rhine, JSON.parse(JSON.stringify(toSave(state))));
const war = (one: CountryId, other: CountryId): War => ({ sides: [one, other], calmSince: 2 });
const allied = (one: CountryId, other: CountryId): Relation => ({
  ...standing(one, other, 40),
  alliance: { kind: 'standing', since: 2 },
});

describe('heirsOf', () => {
  it('gives the first owner, and every country whose nation is 30 % of the people', () => {
    expect(heirsOf(conquered({ FRA: 1 }), rhine, 'baden')).toEqual(['DEU']);
    expect(heirsOf(conquered({ DEU: 0.3, CHE: 0.3, FRA: 0.4 }), rhine, 'baden')).toEqual([
      'DEU',
      'CHE',
    ]);
    expect(heirsOf(conquered({ DEU: 0.3, CHE: 0.29, FRA: 0.41 }), rhine, 'baden')).toEqual(['DEU']);
  });

  it('gives none of a region of their own people, and those of another nation in one', () => {
    expect(heirsOf(start, rhine, 'alsace')).toEqual([]);
    const swiss = { ...start, nations: { ...start.nations, alsace: { CHE: 0.5, FRA: 0.5 } } };
    expect(heirsOf(swiss, rhine, 'alsace')).toEqual(['CHE']);
  });

  it('gives a destroyed country, and who waits for the region first', () => {
    const gone = { ...start.ownership, baden: 'FRA', saarland: 'CHE' };
    expect(heirsOf(conquered({ FRA: 1 }, { ownership: gone }), rhine, 'baden')).toEqual(['DEU']);
    expect(heirsOf(conquered({ FRA: 1 }, { joined: { baden: 'CHE' } }), rhine, 'baden')).toEqual([
      'CHE',
      'DEU',
    ]);
  });

  it('leaves out an enemy, a region of another, the last one and one that is fought for', () => {
    expect(heirsOf(conquered({ DEU: 1 }, { wars: [war('DEU', 'FRA')] }), rhine, 'baden')).toEqual(
      [],
    );
    expect(heirsOf(conquered(), rhine, 'saarland')).toEqual([]);
    const last = { ...start.ownership, alsace: 'DEU', lorraine: 'DEU', baden: 'FRA' };
    expect(heirsOf(conquered({ CHE: 1 }, { ownership: last }), rhine, 'baden')).toEqual([]);
    const fought = { wars: [war('CHE', 'FRA')], abroad: { baden: { CHE: 500 } } };
    expect(heirsOf(conquered({ DEU: 1 }, fought), rhine, 'baden')).toEqual([]);
    // Who waits for it resents that it is kept, fought for or not, and so may get it all the same.
    const waiting = conquered({ DEU: 1 }, { ...fought, joined: { baden: 'DEU' } });
    expect(heirsOf(waiting, rhine, 'baden')).toEqual(['DEU']);
  });
});

describe('handOver', () => {
  it('passes the region on with its garrison, for gratitude and half the love of its people', () => {
    const state = conquered({ DEU: 1 }, { attitudes: { ...start.attitudes, baden: { FRA: 30 } } });
    const given = handOver(state, rhine, 'baden', 'DEU');

    expect(given.ownership['baden']).toBe('DEU');
    expect(given.army).toEqual(state.army);
    expect(given.givenBack).toEqual([
      { region: 'baden', to: 'DEU', wars: [], answered: 0, left: [] },
    ]);
    expect(given.attitudes['baden']).toEqual({ FRA: 15 });
    expect(relationsReasons(given, 'DEU', 'FRA')).toContainEqual({
      kind: 'gratitude',
      value: RETURN_GRATITUDE,
    });
    expect(through(given)).toEqual(given);
  });

  it('brings a destroyed country back, which plays on from there', () => {
    const state = conquered(
      { DEU: 1 },
      { ownership: { ...start.ownership, baden: 'FRA', saarland: 'FRA' } },
    );
    const given = handOver(state, rhine, 'baden', 'DEU');

    expect(through(given)).toEqual(given);
    const turn = endTurn(given, rhine);
    expect(turn.state.ownership['baden']).toBe('DEU');
    // It rose again within the turn, before it ended.
    expect(turn.revived).toEqual([]);
    expect(turn.state.countries['DEU']?.treasury).toBeGreaterThan(0);
    expect(relationsReasons(turn.state, 'DEU', 'FRA')).toContainEqual({
      kind: 'gratitude',
      value: RETURN_GRATITUDE,
    });
  });

  it("leaves the player's army on guard in the land of an ally", () => {
    const state = conquered({ DEU: 1 }, { relations: [allied('DEU', 'FRA')] });
    const given = handOver(state, rhine, 'baden', 'DEU');

    expect(staysOnGuard(state, 'baden', 'DEU')).toBe(true);
    expect(given.army['baden']).toBe(0);
    expect(given.abroad).toEqual({ baden: { FRA: start.army['baden'] } });
    expect(through(given)).toEqual(given);
  });

  it('sours another who waited for the region at once, as keeping it would', () => {
    const joined = conquered({ DEU: 1 }, { joined: { baden: 'CHE' } });
    const given = handOver(joined, rhine, 'baden', 'DEU');

    expect(heirOf(joined, 'baden')).toBe('CHE');
    expect(given.joined).toEqual({});
    expect(relationsReasons(given, 'CHE', 'FRA')).toContainEqual({
      kind: 'grievance',
      value: -JOINING_GRIEVANCE,
    });

    const spoils = conquered(
      { DEU: 1 },
      { spoils: { baden: 'CHE' }, relations: [allied('CHE', 'FRA')] },
    );
    const kept = handOver(spoils, rhine, 'baden', 'DEU');
    expect(kept.spoils).toEqual({});
    expect(relationsReasons(kept, 'CHE', 'FRA')).toContainEqual({
      kind: 'grievance',
      value: -ALLIANCE.keeping,
    });
  });

  it('ends the rising of its people, whoever they like best', () => {
    const state = conquered(
      { DEU: 1 },
      { taken: { baden: 8 }, attitudes: { ...start.attitudes, baden: { CHE: 50 } } },
    );

    expect(endTurn(state, rhine).risings).toMatchObject([{ region: 'baden', attacker: 'CHE' }]);
    const given = handOver(state, rhine, 'baden', 'DEU');
    expect(given.taken).toEqual({});
    expect(endTurn(given, rhine).risings).toEqual([]);
  });

  it('refuses whoever has no claim', () => {
    expect(() => handOver(conquered(), rhine, 'baden', 'CHE')).toThrow(RangeError);
    expect(() => handOver(conquered(), rhine, 'baden', 'FRA')).toThrow(RangeError);
    expect(() => handOver(start, rhine, 'baden', 'DEU')).toThrow(RangeError);
  });
});

describe('the AI that takes a region of a third country', () => {
  /** Germany, beside an empty Lorraine the Swiss hold, goes to war with them over it. */
  const open = (
    ownership: GameState['ownership'],
    relations: readonly Relation[] = [],
  ): GameState =>
    seeing(
      {
        ...start,
        turn: 9,
        country: 'CHE',
        countries: { FRA: funds(0), DEU: funds(0), CHE: funds(0) },
        ownership: { ...start.ownership, ...ownership },
        army: { alsace: 50_000, lorraine: 0, saarland: 60_000, baden: 60_000, basel: 50_000 },
        wars: [war('CHE', 'DEU')],
        relations,
      },
      'DEU',
    );
  const turns = (state: GameState): Turn[] =>
    Array.from({ length: 80 }, (_, seed) => endTurn({ ...state, seed }, rhine));
  const handedIn = (all: Turn[]) => all.filter(({ handed }) => handed.length > 0);

  it('hands it over to its first owner by their relations, with the garrison', () => {
    const friendly = turns(open({ lorraine: 'CHE' }, [standing('DEU', 'FRA', 40)]));
    const [turn] = handedIn(friendly);
    if (!turn) throw new Error('no seed hands Lorraine over');
    const [handed] = turn.handed;

    expect(handed).toMatchObject({ region: 'lorraine', country: 'DEU', to: 'FRA' });
    expect(handed?.soldiers).toBeGreaterThan(0);
    expect(turn.state.ownership['lorraine']).toBe('FRA');
    expect(turn.state.army['lorraine']).toBe(handed?.soldiers);
    expect(turn.revived).toEqual([]);
    expect(relationsReasons(turn.state, 'DEU', 'FRA')).toContainEqual({
      kind: 'gratitude',
      value: RETURN_GRATITUDE,
    });

    const cold = turns(open({ lorraine: 'CHE' }));
    expect(handedIn(cold).length).toBeLessThan(handedIn(friendly).length);
  });

  it('leaves its army on guard for an ally, whose region no partisans take in the same turn', () => {
    const allies = open({ lorraine: 'CHE' }, [allied('DEU', 'FRA')]);
    const swiss = { ...allies, attitudes: { ...start.attitudes, lorraine: { CHE: 50 } } };
    const given = handedIn(turns(swiss));

    expect(given.length).toBeGreaterThan(0);
    for (const { state, risings } of given) {
      expect(state.ownership['lorraine']).toBe('FRA');
      expect(risings).toEqual([]);
    }
  });

  it('sours an ally its people like best whom it passed over', () => {
    const begun = newGame(alps, 'FRA', 7);
    const state = seeing(
      {
        ...begun,
        turn: 9,
        countries: { FRA: funds(0), DEU: funds(0), CHE: funds(0), ITA: funds(0) },
        ownership: { ...begun.ownership, lorraine: 'ITA' },
        army: { ...begun.army, lorraine: 0, saarland: 60_000 },
        wars: [war('DEU', 'ITA')],
        relations: [allied('CHE', 'DEU'), standing('DEU', 'FRA', 40)],
        attitudes: { ...begun.attitudes, lorraine: { CHE: 50 } },
      },
      'DEU',
    );
    const passedOver = Array.from({ length: 200 }, (_, seed) =>
      endTurn({ ...state, seed }, alps),
    ).filter(({ handed }) => handed.some(({ to }) => to === 'FRA'));

    expect(passedOver.length).toBeGreaterThan(0);
    for (const turn of passedOver) {
      expect(relationsReasons(turn.state, 'CHE', 'DEU')).toContainEqual({
        kind: 'grievance',
        value: -ALLIANCE.keeping,
      });
    }
  });

  it('brings a destroyed first owner back', () => {
    const [turn] = handedIn(turns(open({ lorraine: 'CHE', alsace: 'CHE' })));
    if (!turn) throw new Error('no seed brings France back');

    expect(turn.handed[0]?.to).toBe('FRA');
    expect(turn.revived).toEqual(['FRA']);
    expect(Object.values(turn.state.ownership)).toContain('FRA');
    expect(through(turn.state)).toEqual(turn.state);
  });

  it('decides by `aiGivesBack` for one that lives, and by a quarter for one destroyed', () => {
    const state = open({ lorraine: 'DEU' });
    const gone = open({ lorraine: 'DEU', alsace: 'DEU' });
    const gives = (from: GameState, roll: number) => aiHandsOver(from, 'DEU', 'FRA', loaded(roll));

    expect(AI_REVIVE_CHANCE).toBe(0.25);
    expect([0.04, 0.06].map((roll) => gives(state, roll))).toEqual([true, false]);
    expect([0.24, 0.26].map((roll) => gives(gone, roll))).toEqual([true, false]);
    // One that has lost its last region this very turn is still at war.
    for (const from of [state, gone]) {
      expect(gives({ ...from, wars: [war('DEU', 'FRA')] }, 0)).toBe(false);
    }
  });

  it("tells the player's garrison of a region they are handed among those who joined", () => {
    const state = { ...open({ lorraine: 'CHE' }, [standing('DEU', 'FRA', 40)]), country: 'FRA' };
    const mine = { ...state, intel: {} };
    const turn = Array.from({ length: 200 }, (_, seed) => endTurn({ ...mine, seed }, rhine)).find(
      ({ handed }) => handed.some(({ to }) => to === 'FRA'),
    );
    if (!turn) throw new Error('no seed hands Lorraine over');
    const { army } = turnChanges(mine, turn);
    const told = Object.values(army.causes).reduce((sum, cause) => sum + cause, army.before);

    expect(army.causes.joined).toBe(turn.handed[0]?.soldiers);
    expect(told).toBe(army.after);
  });
});

describe('a destroyed country', () => {
  /** Germany holds every region of France, Alsace just taken and without a garrison. */
  const fallen: GameState = {
    ...start,
    country: 'CHE',
    turn: 9,
    countries: { FRA: funds(77), DEU: funds(0), CHE: funds(0) },
    ownership: { ...start.ownership, alsace: 'DEU', lorraine: 'DEU' },
    army: { ...start.army, alsace: 0 },
    nations: { ...start.nations, alsace: { FRA: 0.9, DEU: 0.1 } },
  };

  it('is brought back by its partisans', () => {
    const turn = endTurn({ ...fallen, taken: { alsace: 8 } }, rhine);

    expect(turn.risings).toMatchObject([{ region: 'alsace', attacker: 'FRA', captured: true }]);
    expect(turn.revived).toEqual(['FRA']);
    expect(turn.state.ownership['alsace']).toBe('FRA');
    expect(turn.state.countries['FRA']?.treasury).toBeGreaterThan(77);
    expect(through(turn.state)).toEqual(turn.state);
  });

  it('has the levels it fell with, whoever brings it back', () => {
    const levels = (welfare: number, culture: number, espionage: number) => ({
      ...funds(0),
      welfare,
      culture,
      espionage,
    });
    const state: GameState = {
      ...fallen,
      countries: {
        FRA: levels(30, 40, 20),
        DEU: levels(80, 5, 60),
        CHE: levels(50, 50, 50),
      },
    };
    const given = handOver(
      { ...state, country: 'DEU', taken: {}, army: { ...state.army, alsace: 9_000 } },
      rhine,
      'alsace',
      'FRA',
    );
    const ways = [
      endTurn({ ...state, taken: { alsace: 8 } }, rhine),
      endTurn({ ...state, rebelling: { alsace: 'FRA' } }, rhine),
      endTurn(given, rhine),
    ];

    for (const { state: ended } of ways) {
      const { welfare = 0, culture = 0, espionage = 0 } = ended.countries['FRA'] ?? {};
      // A turn wears each a little, and the AI spends next to nothing on them.
      expect(Math.abs(welfare - 30)).toBeLessThan(1);
      expect(Math.abs(culture - 38)).toBeLessThan(0.1);
      expect(Math.abs(espionage - 19)).toBeLessThan(0.1);
    }
  });

  it('keeps its levels when it is given another region in the turn it loses its last one', () => {
    const before = { ownership: { alsace: 'FRA', lorraine: 'CHE', basel: 'CHE' } };
    const after = {
      ownership: { alsace: 'CHE', lorraine: 'FRA', basel: 'CHE' },
      population: { alsace: 100, lorraine: 100, basel: 100 },
    };

    expect(mixed(before, after, (country) => (country === 'FRA' ? 30 : 60))).toEqual(
      // Half of the people the Swiss hold came at 30.
      new Map([
        ['CHE', -15],
        ['FRA', 0],
      ]),
    );
  });

  it('is brought back by its rebels, who never give the region back', () => {
    for (let seed = 0; seed < 60; seed++) {
      const turn = endTurn({ ...fallen, rebelling: { alsace: 'FRA' }, seed }, rhine);

      expect(turn.rebelBattles).toMatchObject([
        { region: 'alsace', attacker: 'FRA', attackers: 17_100, captured: true, returned: false },
      ]);
      expect(turn.revived).toEqual(['FRA']);
    }
  });
});
