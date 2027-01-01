import { describe, expect, it } from 'vitest';

import { battleOdds, battleTurn, fightOn } from '../src/battles.ts';
import { giveOrder, setRecruitment } from '../src/index.ts';
import type { GameState } from '../src/index.ts';
import { depth, frugalGame, funds, rhine, seeing } from './worlds.ts';

const army = (soldiers: number, strength = 1) => ({ soldiers, strength });

describe('battleTurn', () => {
  it('takes a quarter of the mean worth of the two from both sides', () => {
    expect(battleTurn([army(200)], [army(100)])).toEqual({
      attackersLeft: [162],
      defendersLeft: [62],
      outweighed: undefined,
    });
  });

  it('counts the soldiers by their strength, those lost rounded up', () => {
    // 100 defenders are worth 200, so each side loses a worth of 50.
    expect(battleTurn([army(200)], [army(100, 2)])).toMatchObject({
      attackersLeft: [150],
      defendersLeft: [75],
    });
    expect(battleTurn([army(10)], [army(9)])).toMatchObject({
      attackersLeft: [7],
      defendersLeft: [6],
    });
  });

  it('takes no more than the weaker side has', () => {
    expect(battleTurn([army(1_000)], [army(100)])).toEqual({
      attackersLeft: [900],
      defendersLeft: [0],
      outweighed: 'defenders',
    });
  });

  it('tells the side the other is worth three times', () => {
    expect(battleTurn([army(300)], [army(100)]).outweighed).toBe('defenders');
    expect(battleTurn([army(100)], [army(300)]).outweighed).toBe('attackers');
    expect(battleTurn([army(200)], [army(100)]).outweighed).toBeUndefined();
  });

  it('shares the losses of the attackers by their worth', () => {
    // Together worth 400 against 400: 100 lost, 75 of them by the stronger.
    expect(battleTurn([army(150, 2), army(100)], [army(400)]).attackersLeft).toEqual([112, 75]);
  });

  it('may leave nobody', () => {
    expect(battleTurn([army(1)], [army(1)])).toEqual({
      attackersLeft: [0],
      defendersLeft: [0],
      outweighed: undefined,
    });
  });
});

describe('fightOn', () => {
  const start = frugalGame(rhine, 'FRA', 7);
  /** Germany in Alsace: no fort, on the land of its people, so that a defender is worth 1.875. */
  const battle = (
    garrison: number,
    abroad: Record<string, number>,
    changes: Partial<GameState> = {},
  ): GameState => ({
    ...start,
    wars: [
      { sides: ['CHE', 'FRA'], calmSince: 1 },
      { sides: ['DEU', 'FRA'], calmSince: 1 },
    ],
    army: { ...start.army, alsace: garrison },
    abroad: { alsace: abroad },
    ...changes,
  });

  it('goes on while neither side is outweighed', () => {
    const { battles, armies, captor, assault } = fightOn(
      battle(8_000, { DEU: 20_000 }),
      rhine,
      'alsace',
    );

    // Worth 20,000 and 15,000: a quarter of the mean is 4,375, or 2,334 defenders.
    expect(armies.abroad).toEqual({ alsace: { DEU: 15_625 } });
    expect(armies.army['alsace']).toBe(5_666);
    expect(captor).toBeUndefined();
    expect(assault).toBe(true);
    expect(battles).toEqual([
      expect.objectContaining({
        region: 'alsace',
        attacker: 'DEU',
        defender: 'FRA',
        attackers: 20_000,
        defenders: 8_000,
        attackersLeft: 15_625,
        defendersLeft: 5_666,
        captured: false,
        goesOn: true,
      }),
    ]);
  });

  it('is no assault once the attackers are worth no more than the garrison', () => {
    expect(fightOn(battle(10_000, { DEU: 15_000 }), rhine, 'alsace').assault).toBe(false);
  });

  it('hands the region over as an outweighed garrison leaves for a region next to it', () => {
    const { battles, armies, captor } = fightOn(battle(8_000, { DEU: 60_000 }), rhine, 'alsace');

    expect(captor).toBe('DEU');
    // Worth 60,000 and 15,000: each side loses 9,375, which are 5,000 defenders.
    expect(armies.army).toMatchObject({ alsace: 50_625, lorraine: 6_000 });
    expect(armies.abroad).toEqual({});
    expect(battles[0]).toMatchObject({ defendersLeft: 3_000, captured: true, goesOn: false });
  });

  it('is fought to the end by a garrison with nowhere to go', () => {
    const ownership = { ...start.ownership, lorraine: 'DEU' };
    const cut = battle(8_000, { DEU: 60_000 }, { ownership });

    expect(fightOn(cut, rhine, 'alsace')).toMatchObject({ captor: undefined, assault: true });
    expect(fightOn(cut, rhine, 'alsace').armies.army['alsace']).toBe(3_000);
  });

  it('sends outweighed attackers home', () => {
    const { battles, armies, captor, assault } = fightOn(
      battle(20_000, { DEU: 12_000 }),
      rhine,
      'alsace',
    );

    // Worth 12,000 and 37,500: each side loses 6,188.
    expect(battles[0]).toMatchObject({ attackersLeft: 5_812, captured: false, goesOn: false });
    expect(armies.army['baden']).toBe(35_812);
    expect(armies.abroad).toEqual({});
    expect([captor, assault]).toEqual([undefined, false]);
  });

  it('is fought to the end by attackers with nowhere to go', () => {
    const far: GameState = {
      ...frugalGame(depth, 'FRA', 7),
      wars: [{ sides: ['DEU', 'FRA'], calmSince: 1 }],
      abroad: { franconia: { FRA: 1_000 } },
    };
    const { battles, armies } = fightOn(
      { ...far, army: { ...far.army, franconia: 2_000 } },
      depth,
      'franconia',
    );

    expect(battles[0]).toMatchObject({ attackersLeft: 406, goesOn: true });
    expect(armies.abroad).toEqual({ franconia: { FRA: 406 } });
  });

  it('gives the region to the strongest of several attackers, and leaves the others there', () => {
    const { battles, armies, captor } = fightOn(
      battle(5_000, { CHE: 20_000, DEU: 40_000 }),
      rhine,
      'alsace',
    );

    expect(captor).toBe('DEU');
    expect(battles.map(({ attacker, captured }) => [attacker, captured])).toEqual([
      ['CHE', false],
      ['DEU', true],
    ]);
    expect(Object.keys(armies.abroad['alsace'] ?? {})).toEqual(['CHE']);
  });

  it('takes a region its garrison has left', () => {
    const { battles, captor, armies } = fightOn(battle(0, { DEU: 100 }), rhine, 'alsace');

    expect(captor).toBe('DEU');
    expect(armies.army['alsace']).toBe(100);
    expect(battles[0]).toMatchObject({ defenders: 0, attackersLeft: 100, captured: true });
  });
});

describe('battleOdds', () => {
  const start = frugalGame(rhine, 'FRA', 7);
  const war: GameState = {
    ...start,
    wars: [
      { sides: ['CHE', 'DEU'], calmSince: 1 },
      { sides: ['DEU', 'FRA'], calmSince: 1 },
    ],
  };

  it('counts the garrison of a region of the player against those who fight for it, and their orders', () => {
    // Alsace's 10,000 are worth 18,750.
    const besieged: GameState = {
      ...war,
      abroad: { alsace: { DEU: 12_500 } },
      countries: { ...war.countries, FRA: funds(2_000_000) },
    };
    const marching = giveOrder(besieged, rhine, { from: 'lorraine', to: 'alsace', size: 2_000 });

    expect(battleOdds(besieged, 'alsace')).toBe(1.5);
    expect(battleOdds(besieged, 'alsace', 2_000)).toBe(1.8);
    expect(battleOdds(marching, 'alsace')).toBe(1.8);
    expect(battleOdds(setRecruitment(besieged, 'alsace', 2_000), 'alsace')).toBe(1.8);
  });

  it('counts the army of the player and those beside it against a garrison they see', () => {
    // Baden's 30,000 are worth 56,250.
    const fighting: GameState = { ...war, abroad: { baden: { FRA: 28_125, CHE: 28_125 } } };

    expect(battleOdds(fighting, 'baden')).toBe(1);
    expect(battleOdds(seeing(war, 'FRA'), 'baden', 112_500)).toBe(2);
    expect(battleOdds(war, 'baden', 112_500)).toBeUndefined();
  });

  it('has none where one side has nobody', () => {
    expect(battleOdds(war, 'alsace')).toBeUndefined();
    expect(battleOdds(seeing(war, 'FRA'), 'baden')).toBeUndefined();
  });
});
