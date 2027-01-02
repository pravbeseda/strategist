import { loadWorld, newGame, NO_SHARES, startRecord } from '@strategist/core';
import type { GameState, Relation, Shares, Turn } from '@strategist/core';
import { describe, expect, it } from 'vitest';

import { commitWarning, describePart, describeTurn } from '../src/describe.ts';

/** France's Alsace and Lorraine between Germany's Saarland and Switzerland's Basel. */
const world = loadWorld(
  {
    regions: [
      { id: 'alsace', names: { en: 'Alsace', ru: 'Эльзас' } },
      { id: 'lorraine', names: { en: 'Lorraine', ru: 'Лотарингия' } },
      { id: 'saarland', names: { en: 'Saarland', ru: 'Саар' } },
      { id: 'basel', names: { en: 'Basel', ru: 'Базель' } },
    ],
    neighbours: {
      alsace: { lorraine: 100, saarland: 100, basel: 100 },
      lorraine: { alsace: 100, saarland: 100 },
      saarland: { alsace: 100, lorraine: 100 },
      basel: { alsace: 100 },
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
    ownership: { alsace: 'FRA', lorraine: 'FRA', saarland: 'DEU', basel: 'CHE' },
    population: { alsace: 1_900_000, lorraine: 2_300_000, saarland: 1_000_000, basel: 200_000 },
    army: { alsace: 10_000, lorraine: 3_000, saarland: 8_000, basel: 24_000 },
    welfare: { FRA: 63, DEU: 63, CHE: 63 },
  },
);

const start = newGame(world, 'FRA', 7);
const before: GameState = {
  ...start,
  // The player spends nothing on welfare, and so no turn tells of it unless a test sets it.
  countries: Object.fromEntries(
    Object.entries(start.countries).map(([country, values]) => [
      country,
      country === 'FRA' ? { ...values, shares: NO_SHARES } : values,
    ]),
  ),
  turn: 10,
  wars: [
    { sides: ['DEU', 'FRA'], calmSince: 2 },
    { sides: ['CHE', 'FRA'], calmSince: 3 },
  ],
};

describe('describePart', () => {
  it('numbers the part, and names the country, the turn it begins on, its turns and its commit', () => {
    const [part] = startRecord(before, 'abc123').parts;

    expect(part && describePart(part, 1, 3)).toBe(
      '# Part 2 of 3: FRA from turn 10, 0 turns played on commit abc123',
    );
  });
});

describe('describeTurn', () => {
  /** A country that has no spies and has a clean reputation. */
  const plain = {
    shares: NO_SHARES,
    espionage: 0,
    reputation: 0,
    culture: 20,
    welfare: 63,
    training: 30,
  };
  const shares = { welfare: 12, espionage: 5, culture: 25, training: 0 };
  const played: GameState = {
    ...before,
    countries: {
      ...before.countries,
      FRA: { treasury: 4_070_000, ...plain, shares },
    },
    wars: [{ sides: ['CHE', 'FRA'], calmSince: 3 }],
    orders: [{ from: 'alsace', to: 'basel', size: 8_000 }],
    recruits: { lorraine: 500 },
    disbanding: { alsace: 300 },
    fortifying: ['lorraine'],
  };
  const turn: Turn = {
    state: {
      ...played,
      turn: 11,
      wars: [
        { sides: ['CHE', 'FRA'], calmSince: 3 },
        { sides: ['DEU', 'FRA'], calmSince: 11 },
      ],
      countries: {
        FRA: {
          treasury: 5_000.4,
          ...plain,
          shares,
          espionage: 40.4,
          welfare: 62.4,
        },
        DEU: { treasury: 70, ...plain, espionage: 90 },
        CHE: { treasury: 300, ...plain },
      },
      army: { alsace: 2_000, lorraine: 3_500, saarland: 8_000, basel: 18_000 },
      orders: [],
      recruits: {},
      disbanding: {},
    },
    paid: undefined,
    battles: [
      {
        region: 'basel',
        attacker: 'FRA',
        defender: 'CHE',
        attackers: 8_000,
        defenders: 24_000,
        attackersLeft: 0,
        defendersLeft: 18_000,
        captured: false,
        goesOn: false,
        fort: 2,
        attackerStrength: 0.95,
        defenderStrength: 3.125,
        attackerTraining: 0,
        defenderTraining: 0,
      },
    ],
    risings: [],
    rebelBattles: [],
    shifts: [],
    rebellions: [],
    declarations: [{ country: 'DEU', enemy: 'FRA' }],
    warnings: [{ country: 'CHE', chance: 0.0312 }],
    warRolls: [
      { country: 'CHE', enemy: 'DEU', roll: 0.5, chance: 0.05 },
      { country: 'DEU', enemy: 'FRA', roll: 0.1304, chance: 0.2 },
    ],
    peace: [],
    peaceRolls: [],
    answers: [],
    closings: [],
    opened: [],
    allianceAnswers: [],
    helpAnswers: [],
    joined: [],
    pacts: [],
    failures: [],
    unanswered: [],
    deserted: [],
    joinings: [],
    postponed: [],
    growth: {},
    handed: [],
    revived: [],
    warsBegun: [],
    forestalled: [],
    freed: [],
    departures: [],
    allied: [],
    destroyed: [],
    deserters: 1_200,
  };

  it("tells the player's input, what the turn did and where the sides stand after it", () => {
    expect(describeTurn(world, before, { played, turn })).toEqual([
      '## Turn 10',
      'Peace: DEU',
      'Orders: Alsace → Basel 8,000',
      'Recruits: Lorraine 500',
      'Disbanding: Alsace 300',
      'Fortifying: Lorraine',
      'Shares of the budget: welfare 12%; espionage 5%; culture 25%',
      'Battles, in the order fought:',
      '- Basel: FRA 8,000 ×0.95 against CHE 24,000 ×3.125 behind a fort of level 2, held; 18,000 left',
      'War rolls, declaring below the chance the relations, the trade, the reputation, the culture, the hoard and the allies of the enemy give: CHE on DEU 0.500 of 0.050 at +2; DEU on FRA 0.130 of 0.200 at +2 declares',
      'Declarations: DEU on FRA',
      'The spies warn of: CHE at 0.031',
      'Deserters: 1,200',
      'Standing:',
      '- FRA: 2 regions, 5,500 soldiers, 5,000 coins, welfare 62 at 12%, culture 20 at 25%, training 30 at 0%, spies 40 at 5%, 20.2 a border, at war with CHE, DEU',
      '- CHE: 1 region, 18,000 soldiers, 300 coins, 3,690 a turn from trade, welfare 63 at 0%, culture 20 at 0%, training 30 at 0%, spies 0 at 0%, 0.0 a border, at war with FRA',
      '- DEU: 1 region, 8,000 soldiers, 70 coins, 3,690 a turn from trade, welfare 63 at 0%, culture 20 at 0%, training 30 at 0%, spies 90 at 0%, 45.0 a border, at war with FRA',
      'Sees: CHE',
      'Seen by: DEU',
    ]);
  });

  it('leaves out what the turn did not have, and marks a capture and a country destroyed', () => {
    const [repelled] = turn.battles;
    if (!repelled) throw new Error('the turn has a battle');
    const quiet: Turn = {
      state: {
        ...turn.state,
        wars: [{ sides: ['DEU', 'FRA'], calmSince: 11 }],
        countries: {
          FRA: { treasury: 5_000.4, ...plain },
          DEU: { treasury: 70, ...plain },
          CHE: { treasury: 300, ...plain },
        },
        ownership: { ...turn.state.ownership, basel: 'FRA' },
        army: { ...turn.state.army, basel: 28_000 },
      },
      battles: [
        {
          ...repelled,
          attackers: 100_000,
          attackersLeft: 28_000,
          defendersLeft: 0,
          captured: true,
          goesOn: false,
          fort: 0,
          attackerStrength: 1,
          defenderStrength: 1.78125,
          attackerTraining: 0,
          defenderTraining: 0,
        },
      ],
      risings: [],
      rebelBattles: [],
      shifts: [],
      rebellions: [],
      declarations: [],
      warnings: [],
      warRolls: [{ country: 'DEU', enemy: 'FRA', roll: 0.5, chance: 0.2 }],
      peace: [],
      peaceRolls: [],
      answers: [],
      closings: [],
      opened: [],
      allianceAnswers: [],
      helpAnswers: [],
      joined: [],
      pacts: [],
      failures: [],
      unanswered: [],
      deserted: [],
      joinings: [],
      postponed: [],
      growth: {},
      handed: [],
      revived: [],
      warsBegun: [],
      forestalled: [],
      freed: [],
      departures: [],
      allied: [],
      destroyed: ['CHE'],
      deserters: 0,
      paid: undefined,
    };
    const idle = {
      ...played,
      countries: before.countries,
      orders: [],
      recruits: {},
      disbanding: {},
      fortifying: [],
    };

    expect(describeTurn(world, played, { played: idle, turn: quiet })).toEqual([
      '## Turn 10',
      'Battles, in the order fought:',
      '- Basel: FRA 100,000 against CHE 24,000 ×1.781, captured; 28,000 left',
      'War rolls, declaring below the chance the relations, the trade, the reputation, the culture, the hoard and the allies of the enemy give: DEU on FRA 0.500 of 0.200 at +2',
      'Destroyed: CHE',
      'Standing:',
      '- FRA: 3 regions, 33,500 soldiers, 5,000 coins, welfare 63 at 0%, culture 20 at 0%, training 30 at 0%, spies 0 at 0%, 0.0 a border, at war with DEU',
      '- DEU: 1 region, 8,000 soldiers, 70 coins, welfare 63 at 0%, culture 20 at 0%, training 30 at 0%, spies 0 at 0%, 0.0 a border, at war with FRA',
    ]);
  });

  describe('of reputations', () => {
    /** The turn's state with each reputation given, the rest clean. */
    const reputed = (state: GameState, reputations: Record<string, number>): GameState => ({
      ...state,
      countries: Object.fromEntries(
        Object.entries(state.countries).map(([country, values]) => [
          country,
          { ...values, reputation: reputations[country] ?? 0 },
        ]),
      ),
    });
    const peaceful: GameState = { ...before, wars: [] };
    const ending = (state: GameState): Turn => ({
      state: { ...state, turn: 11 },
      battles: [],
      risings: [],
      rebelBattles: [],
      shifts: [],
      rebellions: [],
      declarations: [],
      warnings: [],
      warRolls: [],
      peace: [],
      peaceRolls: [],
      answers: [],
      closings: [],
      opened: [],
      allianceAnswers: [],
      helpAnswers: [],
      joined: [],
      pacts: [],
      failures: [],
      unanswered: [],
      deserted: [],
      joinings: [],
      postponed: [],
      growth: {},
      handed: [],
      revived: [],
      warsBegun: [],
      forestalled: [],
      freed: [],
      departures: [],
      allied: [],
      destroyed: [],
      deserters: 0,
      paid: undefined,
    });

    it('tells those that fell, each country with its new value, and not those that mended', () => {
      // Germany's falls with a war it started, France's mends, Switzerland's stays clean.
      const began = reputed(peaceful, { FRA: -5, DEU: -3 });
      const turn = ending(reputed(began, { FRA: -4, DEU: -13 }));

      expect(describeTurn(world, began, { played: began, turn }).slice(1, 3)).toEqual([
        'Reputations: DEU -13',
        'Standing:',
      ]);
    });

    it('tells the reputation of each country in the standing, where it is not clean', () => {
      const began = reputed({ ...before, wars: [{ sides: ['DEU', 'FRA'], calmSince: 2 }] }, {});
      const turn = ending(reputed(began, { FRA: -12 }));

      expect(describeTurn(world, began, { played: began, turn }).slice(1)).toEqual([
        'Reputations: FRA -12',
        'Standing:',
        '- FRA: 2 regions, 13,000 soldiers, 3,867,620 coins, 15,122 a turn from trade, welfare 63 at 0%, culture 0 at 0%, training 0 at 0%, spies 0 at 0%, 0.0 a border, reputation -12, at war with DEU',
        '- DEU: 1 region, 8,000 soldiers, 896,849 coins, 3,690 a turn from trade, welfare 63 at 6%, culture 0 at 0%, training 0 at 0%, spies 0 at 0%, 0.0 a border, at war with FRA',
      ]);
    });
  });

  describe("of the player's relations", () => {
    /** Two countries at `value`, at peace since the turn played. */
    const standing = (one: string, other: string, value: number): Relation => ({
      sides: [one, other],
      peaceSince: 10,
      grievance: Math.max(0, -value),
      sharedEnemy: Math.max(0, value),
      gratitude: 0,
      missions: [0, 0],
    });
    const strained: GameState = {
      ...before,
      wars: [],
      relations: [standing('CHE', 'DEU', 12), standing('CHE', 'FRA', 1), standing('DEU', 'FRA', 3)],
    };
    const ending = (relations: GameState['relations']): Turn => ({
      state: { ...strained, turn: 11, relations },
      battles: [],
      risings: [],
      rebelBattles: [],
      shifts: [],
      rebellions: [],
      declarations: [],
      warnings: [],
      warRolls: [],
      peace: [],
      peaceRolls: [],
      answers: [],
      closings: [],
      opened: [],
      allianceAnswers: [],
      helpAnswers: [],
      joined: [],
      pacts: [],
      failures: [],
      unanswered: [],
      deserted: [],
      joinings: [],
      postponed: [],
      growth: {},
      handed: [],
      revived: [],
      warsBegun: [],
      forestalled: [],
      freed: [],
      departures: [],
      allied: [],
      destroyed: [],
      deserters: 0,
      paid: undefined,
    });

    it('tells those that moved, each country with its new value, before the standing', () => {
      // With Switzerland they heal to 0 and with Germany they fall with a war; those of the two
      // with each other are not the player's.
      const turn = ending([
        standing('CHE', 'DEU', 11),
        standing('CHE', 'FRA', 0),
        standing('DEU', 'FRA', -37),
      ]);

      expect(describeTurn(world, strained, { played: strained, turn }).slice(1, 3)).toEqual([
        'Relations: CHE 0; DEU -37',
        'Standing:',
      ]);
    });

    it('marks relations above 0 with a plus, and leaves out those that stayed', () => {
      const turn = ending([
        standing('CHE', 'DEU', 12),
        standing('CHE', 'FRA', 4),
        standing('DEU', 'FRA', 3),
      ]);

      expect(describeTurn(world, strained, { played: strained, turn })[1]).toBe(
        'Relations: CHE +4',
      );
    });

    it('leaves out those that a year of peace alone moved', () => {
      const since = (relation: Relation) => ({ ...relation, peaceSince: 7 });
      const relations = strained.relations.map(since);
      const turn = ending(relations);

      expect(describeTurn(world, strained, { played: { ...strained, relations }, turn })[1]).toBe(
        'Standing:',
      );
    });

    it('tells beside a war roll the relations of its pair and the reputation of its country as the turn began, its culture, its hoard and its chance', () => {
      const turn: Turn = {
        ...ending(strained.relations),
        warRolls: [
          { country: 'CHE', enemy: 'DEU', roll: 0.04, chance: 0.038 },
          { country: 'DEU', enemy: 'FRA', roll: 0.25, chance: 0.188 },
        ],
      };
      const hostile: GameState = {
        ...strained,
        relations: [standing('CHE', 'DEU', 12), standing('DEU', 'FRA', -60)],
        countries: {
          ...strained.countries,
          DEU: { treasury: 0, ...plain, reputation: -30 },
        },
      };

      expect(describeTurn(world, strained, { played: strained, turn })[1]).toBe(
        'War rolls, declaring below the chance the relations, the trade, the reputation, the culture, the hoard and the allies of the enemy give: CHE on DEU 0.040 of 0.038 at +12; DEU on FRA 0.250 of 0.188 at +3',
      );
      expect(describeTurn(world, hostile, { played: hostile, turn })[1]).toContain(
        'CHE on DEU 0.040 of 0.038 at +12; DEU on FRA 0.250 of 0.188 at -60, reputation -30',
      );
      const cultured: Turn = {
        ...turn,
        warRolls: [{ country: 'CHE', enemy: 'DEU', roll: 0.04, chance: 0.038, culture: 35 }],
      };
      expect(describeTurn(world, strained, { played: strained, turn: cultured })[1]).toContain(
        'CHE on DEU 0.040 of 0.038 at +12, culture 35%',
      );
      const rich: Turn = {
        ...turn,
        warRolls: [{ country: 'DEU', enemy: 'FRA', roll: 0.25, chance: 0.188, hoard: 45.2 }],
      };
      expect(describeTurn(world, strained, { played: strained, turn: rich })[1]).toContain(
        'DEU on FRA 0.250 of 0.188 at +3, hoard 45 turns',
      );
    });

    it("tells the player's mission and that of each country in the standing", () => {
      const visited = { ...strained, missions: { FRA: 'CHE' } };
      const turn = {
        ...ending(strained.relations),
        state: { ...strained, turn: 11, missions: { FRA: 'CHE' } },
      };
      const told = describeTurn(world, visited, { played: visited, turn });

      expect(told[1]).toBe('Mission: CHE');
      expect(told.find((line) => line.startsWith('- FRA'))).toMatch(/, mission to CHE$/);
      expect(describeTurn(world, strained, { played: strained, turn })[1]).toBe('Standing:');
    });

    it('tells nothing when none moved, or of a country that holds no region', () => {
      const still = ending(strained.relations);
      const fallen = ending([standing('CHE', 'DEU', 12)]);
      const taken: Turn = {
        ...fallen,
        state: {
          ...fallen.state,
          ownership: { ...fallen.state.ownership, saarland: 'FRA', basel: 'FRA' },
        },
      };

      expect(describeTurn(world, strained, { played: strained, turn: still })[1]).toBe('Standing:');
      expect(describeTurn(world, strained, { played: strained, turn: taken })[1]).toBe('Standing:');
    });
  });

  describe('between two other countries', () => {
    const idle: GameState = { ...before, wars: [] };
    const quiet = (changes: Partial<Turn>): Turn => ({
      state: { ...idle, turn: 11 },
      battles: [],
      risings: [],
      rebelBattles: [],
      shifts: [],
      rebellions: [],
      declarations: [],
      warnings: [],
      warRolls: [],
      peace: [],
      peaceRolls: [],
      answers: [],
      closings: [],
      opened: [],
      allianceAnswers: [],
      helpAnswers: [],
      joined: [],
      pacts: [],
      failures: [],
      unanswered: [],
      deserted: [],
      joinings: [],
      postponed: [],
      growth: {},
      handed: [],
      revived: [],
      warsBegun: [],
      forestalled: [],
      freed: [],
      departures: [],
      allied: [],
      destroyed: [],
      deserters: 0,
      paid: undefined,
      ...changes,
    });

    it('tells the shares of the budget the treasury could not pay for', () => {
      const spending = (shares: Shares): GameState => ({
        ...idle,
        countries: { ...idle.countries, FRA: { treasury: 0, ...plain, shares } },
      });
      const over = { welfare: 20, espionage: 30, culture: 60, training: 10 };
      const state = { ...spending({ ...over, espionage: 10 }), turn: 11 };

      const told = describeTurn(world, idle, { played: spending(over), turn: quiet({ state }) });

      expect(told).toContain('Shares the treasury could not pay for: espionage 30% to 10%');
    });

    it('tells a declaration of war, and every country at war in the standing', () => {
      const turn = quiet({
        state: { ...idle, turn: 11, wars: [{ sides: ['CHE', 'DEU'], calmSince: 11 }] },
        declarations: [{ country: 'DEU', enemy: 'CHE' }],
        warRolls: [{ country: 'DEU', enemy: 'CHE', roll: 0.0123, chance: 0.05 }],
      });

      expect(describeTurn(world, idle, { played: idle, turn })).toEqual([
        '## Turn 10',
        'War rolls, declaring below the chance the relations, the trade, the reputation, the culture, the hoard and the allies of the enemy give: DEU on CHE 0.012 of 0.050 at +2 declares',
        'Declarations: DEU on CHE',
        'Standing:',
        '- FRA: 2 regions, 13,000 soldiers, 3,867,620 coins, 48,937 a turn from trade, welfare 63 at 0%, culture 0 at 0%, training 0 at 0%, spies 0 at 0%, 0.0 a border',
        '- CHE: 1 region, 24,000 soldiers, 0 coins, 15,122 a turn from trade, welfare 63 at 5%, culture 0 at 0%, training 0 at 0%, spies 0 at 0%, 0.0 a border, at war with DEU',
        '- DEU: 1 region, 8,000 soldiers, 896,849 coins, 33,815 a turn from trade, welfare 63 at 6%, culture 0 at 0%, training 0 at 0%, spies 0 at 0%, 0.0 a border, at war with CHE',
      ]);
    });

    it('tells what an attacker expected where it met another garrison', () => {
      // Germany saw 1,000 in Lorraine at turn 2, and its spies see Basel and Alsace this turn.
      const planning: GameState = {
        ...idle,
        intel: {
          DEU: {
            lorraine: { turn: 2, soldiers: 1_000 },
            basel: { turn: 10, soldiers: 24_000 },
            alsace: { turn: 10, soldiers: 10_000 },
          },
        },
      };
      const battle = {
        attacker: 'DEU',
        attackers: 4_000,
        attackersLeft: 0,
        captured: false,
        goesOn: false,
        fort: 0,
        attackerStrength: 1,
        defenderStrength: 1,
        attackerTraining: 0,
        defenderTraining: 0,
      };
      const turn = quiet({
        battles: [
          {
            ...battle,
            region: 'lorraine',
            defender: 'FRA',
            defenders: 3_000,
            defendersLeft: 1_000,
          },
          // Basel's 24,000 and the 500 recruits who joined them before the battle.
          { ...battle, region: 'basel', defender: 'CHE', defenders: 24_500, defendersLeft: 22_500 },
          { ...battle, region: 'alsace', defender: 'FRA', defenders: 10_000, defendersLeft: 8_000 },
        ],
      });

      expect(describeTurn(world, planning, { played: planning, turn }).slice(1, 5)).toEqual([
        'Battles, in the order fought:',
        '- Lorraine: DEU 4,000 against FRA 3,000 (expected 1,000), held; 1,000 left',
        '- Basel: DEU 4,000 against CHE 24,500 (expected 24,000), held; 22,500 left',
        '- Alsace: DEU 4,000 against FRA 10,000, held; 8,000 left',
      ]);
    });

    it('tells both sides of a battle that goes on, and where it is fought', () => {
      const state: GameState = {
        ...idle,
        wars: [{ sides: ['DEU', 'FRA'], calmSince: 9 }],
        army: { ...idle.army, lorraine: 2_000 },
        abroad: { lorraine: { DEU: 3_000 } },
      };
      const turn = quiet({
        state,
        battles: [
          {
            region: 'lorraine',
            attacker: 'DEU',
            defender: 'FRA',
            attackers: 4_000,
            defenders: 3_000,
            attackersLeft: 3_000,
            defendersLeft: 2_000,
            captured: false,
            goesOn: true,
            fort: 0,
            attackerStrength: 1,
            defenderStrength: 1,
            attackerTraining: 0,
            defenderTraining: 0,
          },
        ],
      });
      const lines = describeTurn(world, idle, { played: idle, turn });

      expect(lines).toContainEqual(
        expect.stringMatching(/^- Lorraine: DEU 4,000 .*, goes on; 3,000 against 2,000 left$/),
      );
      expect(lines).toContain('Armies abroad: Lorraine FRA 2,000 against DEU 3,000');
    });

    it('tells no expectation for soldiers sent to a region of their own that fell before they came', () => {
      // Germany held Saarland with 8,000 as the turn began; France took it before they arrived.
      const turn = quiet({
        battles: [
          {
            region: 'saarland',
            attacker: 'DEU',
            defender: 'FRA',
            attackers: 2_000,
            defenders: 12_000,
            attackersLeft: 0,
            defendersLeft: 11_000,
            captured: false,
            goesOn: false,
            fort: 0,
            attackerStrength: 1,
            defenderStrength: 1,
            attackerTraining: 0,
            defenderTraining: 0,
          },
        ],
      });

      expect(describeTurn(world, idle, { played: idle, turn })[2]).toBe(
        '- Saarland: DEU 2,000 against FRA 12,000, held; 11,000 left',
      );
    });

    it('tells the risings of partisans after the battles', () => {
      const turn = quiet({
        risings: [
          {
            region: 'saarland',
            attacker: 'DEU',
            defender: 'FRA',
            attackers: 1_000,
            defenders: 2_000,
            attackersLeft: 0,
            defendersLeft: 1_334,
            captured: false,
            goesOn: false,
            fort: 0,
            attackerStrength: 1,
            defenderStrength: 1.5,
            attackerTraining: 0,
            defenderTraining: 0,
          },
        ],
      });

      expect(describeTurn(world, idle, { played: idle, turn }).slice(1, 3)).toEqual([
        'Risings, in the order of the map:',
        '- Saarland: DEU partisans 1,000 against FRA 2,000 ×1.5, held; 1,334 left',
      ]);
    });

    it('tells the battles of the rebels, with the soldiers gone over and the regions given back', () => {
      const battle = {
        region: 'saarland',
        attacker: 'DEU',
        defender: 'FRA',
        attackers: 11_000,
        defenders: 1_000,
        attackersLeft: 9_500,
        defendersLeft: 0,
        captured: true,
        goesOn: false,
        fort: 0,
        attackerStrength: 1,
        defenderStrength: 1.5,
        attackerTraining: 0,
        defenderTraining: 0,
        wentOver: 1_000,
        returned: true,
      };
      const turn = quiet({
        rebelBattles: [battle, { ...battle, region: 'basel', wentOver: 0, returned: false }],
      });

      expect(describeTurn(world, idle, { played: idle, turn }).slice(1, 4)).toEqual([
        'Rebels, in the order of the map:',
        '- Saarland: DEU rebels 11,000 against FRA 1,000 ×1.5 (1,000 gone over), captured; 9,500 left, given back',
        '- Basel: DEU rebels 11,000 against FRA 1,000 ×1.5, captured; 9,500 left',
      ]);
    });

    it('tells the regions the player gave back', () => {
      const joined = { ...idle, joined: { alsace: 'DEU', lorraine: 'DEU' } };
      const played = {
        ...joined,
        joined: { lorraine: 'DEU' },
        givenBack: ['alsace'],
        ownership: { ...joined.ownership, alsace: 'DEU' },
      };

      expect(describeTurn(world, joined, { played, turn: quiet({}) })[1]).toBe(
        'Handed over: Alsace to DEU',
      );
    });

    it("tells the player's offers and the borders they closed, and what the turn did to the treaties", () => {
      const relation = { peaceSince: 1, grievance: 0, sharedEnemy: 0, gratitude: 0 };
      const borders = { kind: 'closed', since: idle.turn } as const;
      const played: GameState = {
        ...idle,
        offers: ['CHE'],
        relations: [{ ...relation, sides: ['DEU', 'FRA'], missions: [0, 0], borders }],
      };
      const turn = quiet({
        answers: [
          { country: 'CHE', agreed: true },
          { country: 'DEU', agreed: false },
        ],
        opened: [['CHE', 'FRA']],
        closings: [{ country: 'DEU', partner: 'CHE' }],
      });
      const offering = { ...turn, state: { ...turn.state, offered: ['DEU'] } };

      expect(describeTurn(world, idle, { played, turn: offering }).slice(1, 7)).toEqual([
        'Borders closed: DEU',
        'Offers: CHE',
        'Answers: CHE agrees; DEU refuses',
        'Borders opened: CHE–FRA',
        'Borders closed by: DEU to CHE',
        'Offers to the player: DEU',
      ]);
    });

    it('tells the alliances offered, left, signed and refused, and who stands with whom', () => {
      const relation = { peaceSince: 1, grievance: 0, sharedEnemy: 0, gratitude: 0 };
      const allied = { ...relation, missions: [0, 0] as const };
      const played: GameState = {
        ...idle,
        allianceOffers: ['CHE'],
        relations: [
          { ...allied, sides: ['DEU', 'FRA'], alliance: { kind: 'ended', since: idle.turn } },
        ],
      };
      const turn = quiet({
        allianceAnswers: [
          { country: 'CHE', agreed: true },
          { country: 'DEU', agreed: false },
        ],
        allied: [['CHE', 'FRA']],
        departures: [{ country: 'DEU', partner: 'CHE' }],
        warRolls: [{ country: 'DEU', enemy: 'FRA', roll: 0.5, chance: 0.02, allies: 0.4 }],
      });
      const after: GameState = {
        ...turn.state,
        allianceOffered: ['DEU'],
        relations: [
          {
            ...allied,
            sides: ['CHE', 'FRA'],
            alliance: { kind: 'standing', since: idle.turn + 1 },
          },
        ],
      };
      const lines = describeTurn(world, idle, { played, turn: { ...turn, state: after } });

      expect(lines).toEqual(
        expect.arrayContaining([
          'Alliances left: DEU',
          'Alliances offered: CHE',
          'Answers on an alliance: CHE agrees; DEU refuses',
          'Allied: CHE–FRA',
          'Alliances left by: DEU with CHE',
          'Alliances offered to the player: DEU',
          expect.stringMatching(/^War rolls.* DEU on FRA 0\.500 of 0\.020 at \S+, allies ×0\.40$/),
          expect.stringMatching(/^- FRA: .*, allied with CHE/),
        ]),
      );
    });

    it('tells the calls for help of either side, and what came of them', () => {
      const help = { country: 'CHE', enemy: 'DEU' };
      const played: GameState = {
        ...idle,
        asked: [help],
        answered: [{ country: 'DEU', agreed: false, allied: false }],
      };
      const told = quiet({
        helpAnswers: [{ ...help, agreed: true }],
        joined: [help],
        pacts: [['CHE', 'FRA']],
        failures: [{ country: 'CHE', ally: 'FRA', reason: 'broken' }],
        deserted: [{ country: 'CHE', ally: 'FRA', enemy: 'DEU' }],
        unanswered: ['CHE'],
      });
      const after: GameState = {
        ...told.state,
        calls: [{ ...help, since: 10, obliged: true }],
        pledges: [{ ...help, until: 13 }],
      };

      expect(describeTurn(world, idle, { played, turn: { ...told, state: after } })).toEqual(
        expect.arrayContaining([
          'Calls and petitions answered: DEU refused',
          'Called for help: CHE against DEU',
          'Answers to the calls of the player: CHE against DEU comes',
          'Came to the help of another: CHE against DEU',
          'Allied for it: CHE–FRA',
          'Alliances ended without help: FRA by CHE, broken',
          'Left at war by an ally: FRA by CHE against DEU',
          'Calls and petitions passed over by the player: CHE',
          'Calls to the player: CHE against DEU since 10, as an ally',
          'Help pledged by the player: CHE against DEU until 13',
        ]),
      );
    });

    it('tells the petitions to join the player, and who joined whom', () => {
      const petition = { country: 'CHE', since: 9, agreed: true };
      const played: GameState = { ...idle, petitions: [petition] };
      const dowry = { people: 1, soldiers: 2, coins: 3 };
      const told = quiet({
        joinings: [
          { country: 'CHE', to: 'FRA', regions: ['basel'], enemies: ['DEU'], ...dowry },
          { country: 'DEU', to: 'FRA', regions: ['baden', 'saarland'], enemies: [], ...dowry },
        ],
        postponed: [{ country: 'CHE', enemies: ['DEU'] }],
      });
      const after: GameState = { ...told.state, petitions: [{ ...petition, agreed: false }] };

      expect(describeTurn(world, idle, { played, turn: { ...told, state: after } })).toEqual(
        expect.arrayContaining([
          'Agreed to take in: CHE',
          'Joined another country: CHE to FRA, 1 regions, at war with DEU by it; DEU to FRA, 2 regions',
          'Asks the player anew, with a war more: CHE against DEU',
          'Petitions to join the player: CHE since 9',
        ]),
      );
    });

    it('tells who stood by a garrison, and what the armies with allies did', () => {
      const [fought] = turn.battles;
      if (!fought) throw new Error('the turn has a battle');
      const told = quiet({
        battles: [
          { ...fought, guards: [{ country: 'DEU', soldiers: 2_000, left: 1_500, strength: 1.5 }] },
        ],
        warsBegun: [{ country: 'FRA', enemy: 'DEU' }],
        forestalled: [{ from: 'alsace', to: 'basel', size: 5, country: 'DEU' }],
        freed: [{ region: 'saarland', country: 'CHE', ally: 'DEU', given: true }],
      });
      const lines = describeTurn(world, idle, { played: idle, turn: told });

      expect(lines).toEqual(
        expect.arrayContaining([
          expect.stringMatching(/^- Basel: FRA .* and DEU 2,000 ×1\.5.*1,500 left$/),
          'Wars begun by orders: FRA on DEU',
          'Orders dropped for an army that came first: Alsace → Basel, DEU',
          'Won where an ally is liked best: Saarland by CHE, given to DEU',
        ]),
      );
    });

    it('tells each region whose favourite changed, after the risings', () => {
      const turn = quiet({
        shifts: [
          { region: 'saarland', country: 'FRA', previous: 'DEU' },
          { region: 'basel', country: 'DEU', previous: 'CHE' },
        ],
      });

      expect(describeTurn(world, idle, { played: idle, turn }).slice(1, 2)).toEqual([
        'Favourites: Saarland DEU → FRA; Basel CHE → DEU',
      ]);
    });

    it('tells each region that rebelled, with the country it rebels for and its holder', () => {
      const turn = quiet({
        rebellions: [
          { region: 'saarland', country: 'FRA', holder: 'DEU' },
          { region: 'basel', country: 'CHE', holder: 'FRA' },
        ],
      });

      expect(describeTurn(world, idle, { played: idle, turn }).slice(1, 2)).toEqual([
        'Rebellions: Saarland for FRA against DEU; Basel for CHE against FRA',
      ]);
    });

    it('tells the goals of war set or over as the turn ended', () => {
      const turn = quiet({
        state: {
          ...idle,
          turn: 11,
          wars: [
            {
              ...{ sides: ['CHE', 'DEU'], calmSince: 11 },
              goals: { CHE: { over: 11 }, DEU: { region: 'basel', since: 11 } },
            },
            {
              ...{ sides: ['DEU', 'FRA'], calmSince: 2 },
              goals: { DEU: { region: 'alsace', since: 9 } },
            },
          ],
        },
      });

      expect(describeTurn(world, idle, { played: idle, turn })).toContain(
        'Goals of war: CHE on DEU over; DEU on CHE for Basel',
      );
    });

    it('tells the rolls for peace, and the wars ended', () => {
      const turn = quiet({
        peace: [['CHE', 'DEU']],
        peaceRolls: [{ sides: ['CHE', 'DEU'], roll: 0.15 }],
      });

      expect(describeTurn(world, idle, { played: idle, turn }).slice(1, 3)).toEqual([
        'Peace rolls, ending below 0.5: CHE–DEU 0.150 ends',
        'Wars ended: CHE–DEU',
      ]);
    });
  });
});

describe('commitWarning', () => {
  it('says nothing when the checkout is the commit the part was played on', () => {
    expect(commitWarning('abc123', 'abc123')).toBeUndefined();
  });

  it('leaves a part of another commit to a worktree at that commit', () => {
    expect(commitWarning('abc123', 'def456')).toEqual({
      text: 'Played on commit abc123, the checkout is def456: replay this part in a worktree at abc123.',
      skip: true,
    });
  });

  it('replays a part of a development build, with a warning', () => {
    expect(commitWarning('dev', 'def456')).toEqual({
      text: 'Played on a development build, whose rules may differ from any commit.',
      skip: false,
    });
  });
});
