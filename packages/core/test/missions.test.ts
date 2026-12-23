import { describe, expect, it } from 'vitest';

import { AI_MISSION_RECALL, AI_MISSION_SEND, aiMissions } from '../src/ai.ts';
import {
  budget,
  endTurn,
  giveOrder,
  mayVisit,
  MISSION_COST,
  MISSION_LIMIT,
  relationsBetween,
  relationsReasons,
  setMission,
  standingMissions,
  tradePartners,
} from '../src/index.ts';
import type { GameState, War } from '../src/index.ts';
import { Dice } from '../src/random.ts';
import { france, frugalGame, loaded, rhine, standing } from './worlds.ts';

const start = frugalGame(france, 'FRA', 7);
const sent = setMission(start, france, 'DEU');
const war: War = { sides: ['DEU', 'FRA'], calmSince: 2 };
/** What the mission of France gave its relations with Germany. */
const given = (state: GameState): number =>
  relationsReasons(state, 'FRA', 'DEU').find(({ kind }) => kind === 'ownMission')?.value ?? 0;
/** France without a border: Corsica, an island, is all it holds. */
const cutOff = { ...start.ownership, alsace: 'DEU', normandy: 'DEU', brittany: 'DEU' };

describe('mayVisit', () => {
  it('lets a country keep a mission with a neighbour it is at peace with, a hostile one too', () => {
    const hostile = { ...start, relations: [standing('DEU', 'FRA', -80)] };

    expect(mayVisit(start, france, 'FRA', 'DEU')).toBe(true);
    expect(mayVisit(hostile, france, 'FRA', 'DEU')).toBe(true);
  });

  it('refuses an enemy, a country without a common border and the country itself', () => {
    expect(mayVisit({ ...start, wars: [war] }, france, 'FRA', 'DEU')).toBe(false);
    expect(mayVisit({ ...start, ownership: cutOff }, france, 'FRA', 'DEU')).toBe(false);
    expect(mayVisit(start, france, 'FRA', 'FRA')).toBe(false);
  });
});

describe('setMission', () => {
  it("sends the player's one mission, moves it and calls it back", () => {
    const onTheRhine = frugalGame(rhine, 'FRA', 7);
    const first = setMission(onTheRhine, rhine, 'DEU');
    const moved = setMission(first, rhine, 'CHE');

    expect(onTheRhine.missions).toEqual({});
    expect(first.missions).toEqual({ FRA: 'DEU' });
    expect(moved.missions).toEqual({ FRA: 'CHE' });
    expect(setMission(moved, rhine, undefined).missions).toEqual({});
  });

  it('leaves the missions of the other countries alone', () => {
    const visited = { ...start, missions: { DEU: 'FRA' } };

    expect(setMission(visited, france, 'DEU').missions).toEqual({ DEU: 'FRA', FRA: 'DEU' });
    expect(setMission(visited, france, undefined).missions).toEqual({ DEU: 'FRA' });
  });

  it('refuses a country the player may not visit', () => {
    expect(() => setMission({ ...start, wars: [war] }, france, 'DEU')).toThrow(RangeError);
    expect(() => setMission(start, france, 'ITA')).toThrow(RangeError);
  });
});

describe('standingMissions', () => {
  it('keeps the missions that may go on, and ends those to an enemy or across no border', () => {
    expect(standingMissions(sent, france)).toEqual({ FRA: 'DEU' });
    expect(standingMissions({ ...sent, wars: [war] }, france)).toEqual({});
    expect(standingMissions({ ...sent, ownership: cutOff }, france)).toEqual({});
  });
});

describe('a mission as a turn ends', () => {
  const treasury = (state: GameState): number => state.countries.FRA?.treasury ?? 0;

  it('costs its part of the taxes and the trade', () => {
    const { income, mission } = budget(sent, france, 'FRA');
    const { state } = endTurn(sent, france);

    expect(mission).toBe(Math.round(MISSION_COST * (8_940_000 + 162_329)));
    expect(treasury(state)).toBe(treasury(sent) + income);
    expect(income).toBe(budget(start, france, 'FRA').income - mission);
  });

  it('gives the relations a point a turn up to MISSION_LIMIT, and fades by one once called back', () => {
    const near = (points: number, mission: GameState) =>
      given(
        endTurn(
          { ...mission, relations: [{ ...standing('DEU', 'FRA', 0), missions: [0, points] }] },
          france,
        ).state,
      );

    expect(given(endTurn(sent, france).state)).toBe(1);
    expect(near(MISSION_LIMIT - 1, sent)).toBe(MISSION_LIMIT);
    expect(near(MISSION_LIMIT, sent)).toBe(MISSION_LIMIT);
    expect(near(5, start)).toBe(4);
    expect(near(0, start)).toBe(0);
  });

  it('ends without its cost or its points once a battle starts a war with the country', () => {
    const attack = giveOrder(
      { ...sent, relations: [{ ...standing('DEU', 'FRA', 0), missions: [7, 12] }] },
      france,
      { from: 'alsace', to: 'bavaria', size: 1 },
    );
    const { state } = endTurn(attack, france);

    expect(state.missions).toEqual({});
    expect(state.relations.map(({ missions }) => missions)).toEqual([[0, 0]]);
    expect(treasury(state)).toBe(treasury(attack) + 8_940_000 - 449_990);
  });

  it('holds the sum of the reasons to the best relations there are', () => {
    const friends = {
      ...start,
      turn: 400,
      relations: [{ ...standing('DEU', 'FRA', 50), missions: [20, 20] as const }],
    };

    expect(relationsReasons(friends, 'FRA', 'DEU').map(({ value }) => value)).toEqual([
      30, 50, 20, 20,
    ]);
    expect(relationsBetween(friends, 'FRA', 'DEU')).toBe(100);
  });
});

describe('aiMissions', () => {
  const onTheRhine = frugalGame(rhine, 'FRA', 7);
  const just = 1e-9;

  it('sends a mission when the roll falls below AI_MISSION_SEND, to a neighbour drawn by its trade', () => {
    // Germany rolls first: its partners are France, the larger, and Switzerland.
    const drawn = (...rolls: number[]) => aiMissions(onTheRhine, rhine, loaded(...rolls));

    expect(drawn(1)).toEqual({});
    expect(drawn(AI_MISSION_SEND)).toEqual({});
    expect(drawn(AI_MISSION_SEND - just, 0, 1)).toEqual({ DEU: 'FRA' });
    expect(drawn(AI_MISSION_SEND - just, 1 - just, 1)).toEqual({ DEU: 'CHE' });
  });

  it('sends none to a country it trades with across another', () => {
    // Without Alsace, France lies behind Germany for Switzerland.
    const apart = { ...onTheRhine, ownership: { ...onTheRhine.ownership, alsace: 'DEU' } };
    const drawn = (roll: number) =>
      aiMissions(apart, rhine, loaded(1, AI_MISSION_SEND - just, roll, 1));

    expect(tradePartners(apart, rhine, 'CHE').map(({ country }) => country)).toContain('FRA');
    expect(drawn(0)).toEqual({ CHE: 'DEU' });
    expect(drawn(1 - just)).toEqual({ CHE: 'DEU' });
  });

  it('recalls one when the roll falls below AI_MISSION_RECALL, and keeps it otherwise', () => {
    const visiting = { ...onTheRhine, missions: { DEU: 'FRA' } };

    expect(aiMissions(visiting, rhine, loaded(AI_MISSION_RECALL, 1))).toEqual({ DEU: 'FRA' });
    expect(aiMissions(visiting, rhine, loaded(AI_MISSION_RECALL - just, 1))).toEqual({});
  });

  it("leaves the player's mission alone, and rolls nothing for a country without a region", () => {
    const visiting = { ...onTheRhine, missions: { FRA: 'CHE' } };
    const alone = {
      ...start,
      ownership: Object.fromEntries(Object.keys(start.ownership).map((id) => [id, 'FRA'])),
    };
    const dice = loaded(1, 2);

    expect(aiMissions(visiting, rhine, loaded(1))).toEqual({ FRA: 'CHE' });
    expect(aiMissions(alone, france, dice)).toEqual({});
    // Still the first number of the dice.
    expect(dice.roll()).toBe(1);
  });

  it('sends none to an enemy or a hostile neighbour, which no trade draws', () => {
    const fighting = { ...start, wars: [war] };
    const hostile = { ...start, relations: [standing('DEU', 'FRA', -80)] };

    expect(aiMissions(fighting, france, loaded(0))).toEqual({});
    expect(aiMissions(hostile, france, loaded(0))).toEqual({});
  });

  it('keeps a mission a quarter of the time where nothing cuts it short', () => {
    const dice = new Dice(7);
    const turns = 20_000;
    let state = onTheRhine;
    let kept = 0;
    for (let turn = 0; turn < turns; turn++) {
      state = { ...state, missions: aiMissions(state, rhine, dice) };
      kept += Object.keys(state.missions).length;
    }

    // Of two countries, Germany and Switzerland.
    expect(kept / (2 * turns)).toBeGreaterThan(0.22);
    expect(kept / (2 * turns)).toBeLessThan(0.28);
  });
});
