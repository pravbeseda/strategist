import { describe, expect, it } from 'vitest';

import {
  aiOrders,
  aiRecruits,
  ARMY,
  AVERAGE_WELFARE,
  endTurn,
  heirOf,
  fromSave,
  giveOrder,
  GRIEVANCE_HEALING,
  handOver,
  JOINING_GRIEVANCE,
  joiningCost,
  knownGarrison,
  knownTraining,
  mayRebel,
  MILITIA_RATE,
  NATION_CLAIM,
  newGame,
  NO_SHARES,
  REBELLION_RATE,
  rebelOdds,
  rebelsOf,
  relationsReasons,
  RETURN_GRATITUDE,
  REVIVAL_RATE,
  toSave,
} from '../src/index.ts';
import type { CountryId, CountryState, GameState, Turn, War } from '../src/index.ts';
import { aiGivesBack } from '../src/ai.ts';
import { rebellions } from '../src/rebellions.ts';
import { Dice } from '../src/random.ts';
import {
  against,
  evenOdds,
  france as world,
  funds,
  loaded,
  rhine,
  seeing,
  standing,
} from './worlds.ts';

const reputed = (reputation: number, welfare = AVERAGE_WELFARE): CountryState => ({
  ...funds(0),
  reputation,
  welfare,
});

/**
 * The game of `player` on turn 3 with no coins anywhere, Germany holding Normandy, whose people like
 * France alone and rise no more, with `garrison` soldiers, at a worse reputation than France's.
 */
const held = (garrison = 50_000, player: CountryId = 'DEU'): GameState => {
  const start = newGame(world, player, 7);
  return {
    ...start,
    turn: 3,
    countries: { FRA: reputed(0), DEU: reputed(-10) },
    ownership: { ...start.ownership, normandy: 'DEU' },
    army: { ...start.army, normandy: garrison },
  };
};

/** The state of `held` with Normandy up in rebellion, to be fought for as the turn ends. */
const risen = (garrison = 50_000, player: CountryId = 'DEU'): GameState => ({
  ...held(garrison, player),
  rebelling: { normandy: 'FRA' },
});

/** The state of `held` with all of France in German hands, and `part` of Normandy's people French. */
const destroyed = (part: number, garrison = 50_000): GameState => {
  const state = held(garrison);
  return {
    ...state,
    ownership: Object.fromEntries(Object.keys(state.ownership).map((region) => [region, 'DEU'])),
    nations: { ...state.nations, normandy: { FRA: part, DEU: 1 - part } },
  };
};

const war: War = { sides: ['DEU', 'FRA'], calmSince: 2 };
const seeds = Array.from({ length: 400 }, (_, seed) => seed);

/** The first turn `state` ends in, over the seeds, that `fits`. */
const turnWhere = (state: GameState, fits: (turn: Turn) => boolean, on = world): Turn => {
  for (const seed of seeds) {
    const turn = endTurn({ ...state, seed }, on);
    if (fits(turn)) return turn;
  }
  throw new Error('no seed ends in such a turn');
};
const won = (turn: Turn) => turn.rebelBattles[0]?.captured === true;
const kept = (turn: Turn) => won(turn) && turn.rebelBattles[0]?.returned === false;
const returned = (turn: Turn) => turn.rebelBattles[0]?.returned === true;

describe('mayRebel', () => {
  const liking = (attitudes: Record<CountryId, number>) => {
    const state = held();
    return { ...state, attitudes: { ...state.attitudes, normandy: attitudes } };
  };

  it('gives the favourite, next to the region and with a better life, and the chance by the gap', () => {
    expect(REBELLION_RATE).toBe(0.6);
    // A third of the border of Normandy is with France.
    expect(mayRebel(held(), world, 'normandy')?.country).toBe('FRA');
    expect(mayRebel(held(), world, 'normandy')?.chance).toBeCloseTo(0.1);
    expect(mayRebel(liking({ FRA: 60, DEU: 50 }), world, 'normandy')?.chance).toBeCloseTo(0.02);
    expect(mayRebel(liking({ FRA: 100 }), world, 'normandy')?.chance).toBeCloseTo(0.2);
  });

  it('gives a chance by the part of the border with the favourite, the most when surrounded', () => {
    const state = held();
    const surrounded = {
      ...state,
      ownership: { ...state.ownership, bavaria: 'FRA', alsace: 'DEU' },
    };

    expect(mayRebel(surrounded, world, 'normandy')?.chance).toBeCloseTo(0.3);
  });

  it('gives none where the people like the holder best, or no less than the other', () => {
    expect(mayRebel(liking({ FRA: 40, DEU: 50 }), world, 'normandy')).toBeUndefined();
    expect(mayRebel(liking({}), world, 'normandy')).toBeUndefined();
    expect(mayRebel(held(), world, 'bavaria')).toBeUndefined();

    // France comes after Germany among equals, and Alsace is France's.
    const equal = { ...held(), attitudes: { ...held().attitudes, alsace: { DEU: 50, FRA: 50 } } };
    const poorer = { ...equal, countries: { FRA: reputed(-10), DEU: reputed(0) } };
    expect(mayRebel(poorer, world, 'alsace')).toBeUndefined();
  });

  it('gives none where the favourite holds no region next to it', () => {
    const state = held();
    const far = { ...state, ownership: { ...state.ownership, corsica: 'DEU' } };

    expect(mayRebel(far, world, 'corsica')).toBeUndefined();
  });

  it('gives a destroyed country by the part of its nation, from 30 %, whatever the attitudes', () => {
    expect(REVIVAL_RATE).toBe(0.03);
    expect(NATION_CLAIM).toBe(0.3);
    expect(mayRebel(destroyed(0.9), world, 'normandy')?.country).toBe('FRA');
    expect(mayRebel(destroyed(0.9), world, 'normandy')?.chance).toBeCloseTo(0.027);
    expect(mayRebel(destroyed(0.3), world, 'normandy')?.chance).toBeCloseTo(0.009);
    expect(mayRebel(destroyed(0.29), world, 'normandy')).toBeUndefined();

    const content = {
      ...destroyed(0.9),
      attitudes: { ...held().attitudes, normandy: { DEU: 90 } },
    };
    expect(mayRebel(content, world, 'normandy')?.country).toBe('FRA');
    expect(
      mayRebel({ ...content, rebelling: { normandy: 'FRA' } }, world, 'normandy'),
    ).toBeUndefined();
  });

  it('gives a living country nothing for its nation', () => {
    const state = held();
    const french = {
      ...state,
      attitudes: { ...state.attitudes, normandy: { DEU: 90 } },
      nations: { ...state.nations, normandy: { FRA: 0.9, DEU: 0.1 } },
    };

    expect(mayRebel(french, world, 'normandy')).toBeUndefined();
  });

  it('gives the likelier of a living and a destroyed country', () => {
    // Switzerland is no more, and France next to Baden is liked better than Germany there.
    const start = newGame(rhine, 'DEU', 7);
    const torn = (french: number): GameState => ({
      ...start,
      turn: 4,
      ownership: { ...start.ownership, basel: 'DEU' },
      countries: { ...start.countries, FRA: reputed(0), DEU: reputed(-10) },
      attitudes: { ...start.attitudes, baden: { FRA: french, DEU: 10 } },
      nations: { ...start.nations, baden: { CHE: 0.9, DEU: 0.1 } },
    });

    // A third of Baden's border is with France: 0.6 × a third × the gap.
    expect(mayRebel(torn(50), rhine, 'baden')?.country).toBe('FRA');
    expect(mayRebel(torn(50), rhine, 'baden')?.chance).toBeCloseTo(0.08);
    expect(mayRebel(torn(15), rhine, 'baden')?.country).toBe('CHE');
    expect(mayRebel(torn(15), rhine, 'baden')?.chance).toBeCloseTo(0.027);
  });

  it("gives none where the country's welfare and reputation add up to no more than the holder's", () => {
    const between = (fra: CountryState, deu: CountryState) =>
      mayRebel({ ...held(), countries: { FRA: fra, DEU: deu } }, world, 'normandy')?.country;

    // At one welfare the reputation decides, and at one reputation the welfare.
    expect(between(reputed(-10), reputed(-10))).toBeUndefined();
    expect(between(reputed(-11), reputed(-10))).toBeUndefined();
    expect(between(reputed(-9), reputed(-10))).toBe('FRA');
    expect(between(reputed(0, 60.5), reputed(0, 60.5))).toBeUndefined();
    expect(between(reputed(0, 60), reputed(0, 60.5))).toBeUndefined();
    expect(between(reputed(0, 60.5), reputed(0, 60))).toBe('FRA');
    // Each outweighs the other.
    expect(between(reputed(0, 60), reputed(-10, 80))).toBeUndefined();
    expect(between(reputed(-10, 80), reputed(0, 60))).toBe('FRA');
    expect(between(reputed(0, 60), reputed(-30, 80))).toBe('FRA');
  });

  it('gives none while the region is up in rebellion or its partisans rise, or where no one would', () => {
    const state = held();
    const few = { ...state, population: { ...state.population, normandy: 99 } };

    expect(mayRebel(risen(), world, 'normandy')).toBeUndefined();
    expect(mayRebel({ ...state, taken: { normandy: 1 } }, world, 'normandy')).toBeUndefined();
    expect(mayRebel(few, world, 'normandy')).toBeUndefined();
  });
});

describe('rebellions', () => {
  it('rolls for each region that may rebel, in the order of the map, and gives the seed after', () => {
    const start = newGame(rhine, 'DEU', 7);
    // Germany holds French Alsace and Swiss Basel; France holds Lorraine, Switzerland Baden.
    const state: GameState = {
      ...start,
      turn: 3,
      countries: { FRA: reputed(0), DEU: reputed(-10), CHE: reputed(0) },
      ownership: { ...start.ownership, alsace: 'DEU', basel: 'DEU', baden: 'CHE' },
      attitudes: { ...start.attitudes, baden: { CHE: 40 }, basel: { CHE: 100 } },
    };

    // A quarter of the border of Alsace is with France, a half of that of Basel with Switzerland:
    // the chances are 0.075 and 0.3.
    expect(rebellions(state, rhine, loaded(0.07, 0.3))).toEqual([
      { region: 'alsace', country: 'FRA', holder: 'DEU' },
    ]);
    expect(rebellions(state, rhine, loaded(0.08, 0.29))).toEqual([
      { region: 'basel', country: 'CHE', holder: 'DEU' },
    ]);
    const [dice, two] = [new Dice(7), new Dice(7)];
    rebellions(state, rhine, dice);
    two.roll();
    two.roll();
    expect(dice.seed).toBe(two.seed);
  });

  it('rolls nothing where no region may rebel', () => {
    const dice = new Dice(7);

    expect(rebellions(newGame(world, 'DEU', 7), world, dice)).toEqual([]);
    expect(dice.seed).toBe(7);
  });

  it('puts the region up in rebellion as the turn ends, to be fought for as the next one does', () => {
    const turn = turnWhere(held(), ({ rebellions: begun }) => begun.length > 0);

    expect(turn.rebellions).toEqual([{ region: 'normandy', country: 'FRA', holder: 'DEU' }]);
    expect(turn.rebelBattles).toEqual([]);
    expect(turn.state.rebelling).toEqual({ normandy: 'FRA' });
    expect(turn.state.taken).toEqual({});

    const next = endTurn(turn.state, world);
    expect(next.rebelBattles).toHaveLength(1);
    expect(next.risings).toEqual([]);
  });
});

describe('rebelsOf', () => {
  it("raises MILITIA_RATE of the people times the favourite's share of their attitudes", () => {
    const state = risen();
    const mixed = {
      ...state,
      attitudes: { ...state.attitudes, normandy: { FRA: 60, DEU: 20 } },
    };

    expect(MILITIA_RATE).toBe(0.01);
    expect(rebelsOf(state, 'normandy')).toEqual({ country: 'FRA', militia: 33_000 });
    expect(rebelsOf(mixed, 'normandy')).toEqual({ country: 'FRA', militia: 24_750 });
    expect(rebelsOf(held(), 'normandy')).toBeUndefined();
  });

  it('raises none once the people like another country best, or theirs is destroyed, but for its nation', () => {
    const rebelling = { normandy: 'FRA' };
    const gone = (part: number) => rebelsOf({ ...destroyed(part), rebelling }, 'normandy');
    const swayed = {
      ...risen(),
      attitudes: { ...risen().attitudes, normandy: { FRA: 40, DEU: 50 } },
      nations: destroyed(0.2).nations,
    };

    expect(rebelsOf(swayed, 'normandy')).toBeUndefined();
    expect(gone(0.2)).toBeUndefined();
    // Half of 3,300,000, at a hundredth.
    const militia = { country: 'FRA', militia: 16_500 };
    expect(gone(0.5)).toEqual(militia);
    expect(rebelsOf({ ...swayed, nations: destroyed(0.5).nations }, 'normandy')).toEqual(militia);
    expect(endTurn(swayed, world)).toMatchObject({ rebelBattles: [], state: { rebelling: {} } });
  });
});

describe('rebelOdds', () => {
  it('gives the examples of the plan', () => {
    expect(rebelOdds(10_000, 8_000, 1.5)).toBeCloseTo(0.9);
    expect(rebelOdds(10_000, 16_000, 1.5)).toBeCloseTo(0.65);
    expect(rebelOdds(10_000, 60_000, 1.5)).toBeCloseTo(0.467, 3);
  });

  it('is a certainty against nobody or fewer than the militia is worth, and never nothing', () => {
    expect(rebelOdds(10_000, 0, 1.5)).toBe(1);
    expect(rebelOdds(10_000, 6_000, 1.5)).toBe(1);
    expect(rebelOdds(1, 1e9, 3)).toBeCloseTo(0.25);
  });

  it('counts every soldier that may go over, down to a garrison of one', () => {
    // The parts over a garrison of `garrison` rolls, each half a soldier less likely at the ends.
    const counted = (militia: number, garrison: number, defence: number) => {
      const rolls = Array.from({ length: 10_000 }, (_, roll) => (roll + 0.5) / 10_000);
      const wins = rolls.filter((roll) => {
        const over = Math.round(garrison * roll);
        return militia + over > (garrison - over) * defence;
      });
      return wins.length / rolls.length;
    };

    expect(rebelOdds(1, 1, 1)).toBe(0.5);
    for (const [militia, garrison, defence] of [
      [1, 1, 1],
      [1, 2, 1.5],
      [3, 10, 1.5],
      [5, 7, 3],
      [2, 100, 1.25],
    ] as const) {
      expect(rebelOdds(militia, garrison, defence)).toBeCloseTo(
        counted(militia, garrison, defence),
        3,
      );
    }
  });

  it('tells how often the rebels win', () => {
    const state = risen(80_000);
    const wins = seeds.filter((seed) => won(endTurn({ ...state, seed }, world))).length;

    expect(wins / seeds.length).toBeCloseTo(rebelOdds(33_000, 80_000, 1.425), 1);
  });
});

describe('the battle of a rebellion', () => {
  it('sets the militia and the part of the garrison that went over against the rest', () => {
    const parts = seeds.slice(0, 50).map((seed) => {
      const turn = endTurn({ ...risen(), seed }, world);
      const [battle] = turn.rebelBattles;
      if (!battle) throw new Error('a rebellion is fought');
      const { wentOver, attackers, defenders, captured } = battle;
      expect(battle).toMatchObject({
        region: 'normandy',
        attacker: 'FRA',
        defender: 'DEU',
        attackerStrength: 1,
        fort: 0,
      });
      expect(battle.defenderStrength).toBeCloseTo(1.425);
      expect(attackers).toBe(33_000 + wentOver);
      expect(defenders).toBe(50_000 - wentOver);
      expect(captured).toBe(attackers > defenders * 1.425);
      expect(turn.state.army['normandy']).toBe(battle.attackersLeft + battle.defendersLeft);
      expect(turn.state.population['normandy']).toBeCloseTo(
        3_300_000 - 33_000 + (turn.growth['normandy'] ?? 0),
      );
      // The rebellion is over, but its people may roll for another at once.
      const again = turn.rebellions.find(({ region }) => region === 'normandy')?.country;
      expect(turn.state.rebelling['normandy']).toBe(again);
      return wentOver / 50_000;
    });

    expect(Math.min(...parts)).toBeLessThan(0.1);
    expect(Math.max(...parts)).toBeGreaterThan(0.9);
  });

  it('is fought once: a rebellion put down is over', () => {
    const lost = turnWhere(risen(), (turn) => !won(turn) && turn.rebellions.length === 0);

    expect(lost.state.ownership['normandy']).toBe('DEU');
    expect(endTurn(lost.state, world).rebelBattles).toEqual([]);
  });

  it('gives a region won to its favourite, without a war or a cost to the reputation', () => {
    const turn = turnWhere(risen(1_000), kept);

    expect(turn.state.ownership['normandy']).toBe('FRA');
    expect(turn.state.taken).toEqual({});
    expect(turn.battles).toEqual([]);
    expect(turn.state.wars).toEqual([]);
    expect(turn.state.countries['FRA']?.reputation).toBe(0);
    expect(turn.state.countries['DEU']?.reputation).toBe(-9);
    expect(turn.state.relations).toEqual([
      expect.objectContaining({ sides: ['DEU', 'FRA'], grievance: JOINING_GRIEVANCE }),
    ]);
  });

  it('pulls down the fort of a garrison it beats, and takes that of an empty region whole', () => {
    const forted = (garrison: number) =>
      turnWhere({ ...risen(garrison), forts: { normandy: 1 } }, kept).state.forts;

    expect(forted(1_000)).toEqual({});
    expect(forted(0)).toEqual({ normandy: 1 });
  });

  it('comes to nothing once the region is taken during the turn', () => {
    const state = { ...risen(1_000, 'FRA'), wars: [war] };
    const turn = endTurn(
      giveOrder(state, world, { from: 'brittany', to: 'normandy', size: 10_000 }),
      world,
    );

    expect(turn.battles.some(({ region, captured }) => region === 'normandy' && captured)).toBe(
      true,
    );
    expect(turn.rebelBattles).toEqual([]);
    expect(turn.state.rebelling).toEqual({});
  });

  it('goes on when the reputations have changed', () => {
    const mended = { ...risen(), countries: { FRA: reputed(-50), DEU: reputed(0) } };

    expect(endTurn(mended, world).rebelBattles).toHaveLength(1);
  });

  it('gives each side a sighting of the garrison it left', () => {
    const lost = turnWhere(risen(1_000), kept).state;
    const put = turnWhere(risen(50_000, 'FRA'), (turn) => !won(turn)).state;

    expect(lost.intel['DEU']?.['normandy']).toEqual({ turn: 3, soldiers: lost.army['normandy'] });
    expect(put.intel['FRA']?.['normandy']).toEqual({ turn: 3, soldiers: put.army['normandy'] });
  });

  describe('and the AI', () => {
    /**
     * Germany with `coins` holding Normandy in rebellion with `garrison` soldiers. Its militia of
     * 33,000 is worth 22,000 of them at a strength of 1.5, and it recruits 33,000 a turn at most.
     */
    const rebelling = (garrison: number, coins = 1e9): GameState => {
      const start = newGame(world, 'FRA', 7);
      return {
        ...start,
        turn: 3,
        countries: { FRA: funds(0), DEU: funds(coins) },
        ownership: { ...start.ownership, normandy: 'DEU' },
        army: { ...start.army, brittany: 0, normandy: garrison },
        rebelling: { normandy: 'FRA' },
      };
    };
    const recruits = (state: GameState, dice = against()) => aiRecruits(state, world, 'DEU', dice);

    it('meets three times the soldiers its militia is worth, or as many as there can be', () => {
      expect(recruits(rebelling(40_000))).toEqual({ normandy: 26_000 });
      expect(recruits(rebelling(1_000))).toEqual({ normandy: 33_000 });
      expect(recruits({ ...rebelling(1_000), rebelling: {} })).toEqual({});
    });

    it('meets no recruits where all of them would still leave it to fall', () => {
      const army = ARMY.recruitPrice;

      expect(recruits(rebelling(1_000, 21_001 * army))).toEqual({ normandy: 21_001 });
      expect(recruits(rebelling(1_000, 21_000 * army))).toEqual({});
      // Nor for its border, which any roll for recruits would man.
      expect(recruits(rebelling(1_000, 21_000 * army), loaded(0))).not.toHaveProperty('normandy');
      // Nor at war, when the front takes the rest of the coins.
      const atWar = { ...rebelling(1_000, 21_000 * army), wars: [war] };
      expect(Object.keys(recruits(atWar))).toEqual(['bavaria']);
    });

    it('marches no one out below that', () => {
      const atWar = { ...rebelling(66_500), wars: [war] };

      expect(aiOrders(seeing(atWar, 'DEU'), world, 'DEU', evenOdds())).toContainEqual({
        from: 'normandy',
        to: 'brittany',
        size: 500,
      });
    });
  });
});

describe('a region the AI wins', () => {
  const relations = (value: number) => ({
    turn: 1,
    wars: [],
    relations: [standing('DEU', 'FRA', value)],
  });

  it.each([
    [-50, 0.05],
    [0, 0.05],
    [20, 0.3],
    [40, 0.6],
    [50, 0.6],
  ])('goes back at relations of %i with a chance of %f', (value, chance) => {
    const gives = (roll: number) => aiGivesBack(relations(value), 'FRA', 'DEU', loaded(roll));

    expect(gives(chance - 0.001)).toBe(true);
    expect(gives(chance + 0.001)).toBe(false);
  });

  it('never goes back to an enemy, without a roll', () => {
    const dice = new Dice(7);

    expect(aiGivesBack({ ...relations(0), wars: [war] }, 'FRA', 'DEU', dice)).toBe(false);
    expect(dice.seed).toBe(7);
  });

  it('stays with its holder once given back, thankful, and likes the giver half as well', () => {
    const turn = turnWhere(risen(1_000), returned);
    const [battle] = turn.rebelBattles;

    expect(battle?.captured).toBe(true);
    expect(turn.state.ownership['normandy']).toBe('DEU');
    expect(turn.state.army['normandy']).toBe(battle?.attackersLeft);
    expect(turn.state.attitudes['normandy']?.['FRA']).toBeCloseTo((50 - 0.25) / 2);
    expect(turn.state.joined).toEqual({});
    expect(relationsReasons(turn.state, 'DEU', 'FRA')).toEqual([
      { kind: 'gratitude', value: RETURN_GRATITUDE },
    ]);
  });
});

describe('a region that joins the player', () => {
  /** France's game on turn 4, Normandy just come over from Germany. */
  const joined = (): GameState => turnWhere(risen(1_000, 'FRA'), won).state;

  it('is theirs, never given back for them, and may be given back for a turn', () => {
    const state = joined();

    expect(state.ownership['normandy']).toBe('FRA');
    expect(state.joined).toEqual({ normandy: 'DEU' });
    expect(heirOf(state, 'normandy')).toBe('DEU');
    expect(seeds.some((seed) => returned(endTurn({ ...risen(1_000, 'FRA'), seed }, world)))).toBe(
      false,
    );

    const later = endTurn(state, world).state;
    expect(later.joined).toEqual({});
    expect(heirOf(later, 'normandy')).toBeUndefined();
    expect(() => handOver(later, world, 'normandy', 'DEU')).toThrow(RangeError);
  });

  it('goes back with its garrison, which leaves gratitude in place of a grievance', () => {
    const state = joined();
    const back = handOver(state, world, 'normandy', 'DEU');

    expect(relationsReasons(state, 'FRA', 'DEU')).toEqual([]);
    expect(relationsReasons(back, 'FRA', 'DEU')).toEqual([
      { kind: 'gratitude', value: RETURN_GRATITUDE },
    ]);
    // A point of the gratitude has faded with the year, and no grievance has come of the region.
    expect(relationsReasons(endTurn(back, world).state, 'FRA', 'DEU')).toEqual([
      { kind: 'peace', value: 1 },
      { kind: 'gratitude', value: RETURN_GRATITUDE - 1 },
    ]);
    expect(back.givenBack).toMatchObject([{ region: 'normandy', to: 'DEU' }]);
    expect(back.ownership['normandy']).toBe('DEU');
    expect(back.army).toEqual(state.army);
    expect(back.joined).toEqual({});
    expect(back.attitudes['normandy']?.['FRA']).toBeCloseTo(
      (state.attitudes['normandy']?.['FRA'] ?? 0) / 2,
    );
    expect(heirOf(back, 'normandy')).toBeUndefined();
  });

  it('aggrieves its former holder once the player has kept it through the turn', () => {
    const kept = endTurn(joined(), world).state;

    expect(relationsReasons(kept, 'FRA', 'DEU')).toContainEqual({
      kind: 'grievance',
      value: -JOINING_GRIEVANCE,
    });
    expect(kept.givenBack).toEqual([]);
  });

  it.each([
    [0, JOINING_GRIEVANCE],
    [81, 20],
    [85, 16],
    [94, 7],
    [100, 1],
  ])('costs, kept at a grievance of %i, the %i points `joiningCost` tells', (grievance, cost) => {
    const state = { ...joined(), relations: [standing('DEU', 'FRA', -grievance)] };
    const before = Math.max(0, grievance - GRIEVANCE_HEALING);
    const after = relationsReasons(endTurn(state, world).state, 'FRA', 'DEU').find(
      ({ kind }) => kind === 'grievance',
    );

    expect(joiningCost(state, 'FRA', 'DEU')).toBe(cost);
    expect(after?.value).toBe(-before - cost);
  });

  it('leaves an old grievance near its limit as it was once given back', () => {
    const state = { ...joined(), relations: [standing('DEU', 'FRA', -94)] };
    const back = handOver(state, world, 'normandy', 'DEU');

    expect(relationsReasons(back, 'FRA', 'DEU')).toContainEqual({ kind: 'grievance', value: -94 });
  });

  it('is calm once given back to the country it has rebelled to rejoin, and no other', () => {
    const rejoining = { ...joined(), rebelling: { normandy: 'DEU' } };
    const back = handOver(rejoining, world, 'normandy', 'DEU');

    expect(back.rebelling).toEqual({});
    expect(fromSave(world, toSave(back))).toEqual(back);
    expect(endTurn(back, world).rebelBattles).toEqual([]);

    const elsewhere: GameState = {
      ...newGame(rhine, 'FRA', 7),
      turn: 4,
      ownership: { alsace: 'FRA', lorraine: 'FRA', saarland: 'DEU', baden: 'FRA', basel: 'CHE' },
      joined: { baden: 'DEU' },
      rebelling: { baden: 'CHE' },
    };
    expect(handOver(elsewhere, rhine, 'baden', 'DEU').rebelling).toEqual({ baden: 'CHE' });
  });

  it('drops what the player ordered there, and remembers the garrison', () => {
    const state = joined();
    const soldiers = state.army['normandy'] ?? 0;
    const ordered = {
      ...giveOrder(giveOrder(state, world, { from: 'normandy', to: 'brittany', size: 1 }), world, {
        from: 'brittany',
        to: 'normandy',
        size: 1,
      }),
      recruits: { normandy: 5, brittany: 6 },
      disbanding: { normandy: 7, corsica: 8 },
      fortifying: ['normandy', 'brittany'],
    };
    const back = handOver(ordered, world, 'normandy', 'DEU');

    expect(back.orders).toEqual([]);
    expect(back.recruits).toEqual({ brittany: 6 });
    expect(back.disbanding).toEqual({ corsica: 8 });
    expect(back.fortifying).toEqual(['brittany']);
    expect(knownGarrison(back, 'normandy')).toEqual({ soldiers, turn: 3 });
    expect(back.intel['DEU']?.['normandy']).toBeUndefined();
  });

  it('leaves a game that loads, whatever the spies saw and the missions were', () => {
    const state = risen(1_000, 'FRA');
    const spying = {
      ...state,
      // All that the army leaves, against the little Germany's spies get.
      countries: {
        ...state.countries,
        FRA: { ...reputed(0), shares: { ...NO_SHARES, espionage: 100 } },
      },
      // With Normandy France borders Bavaria, and without it Bavaria is next to Alsace alone.
      ownership: { ...state.ownership, alsace: 'DEU' },
    };
    const { state: seen } = turnWhere(spying, won);
    const visiting = { ...seen, missions: { FRA: 'DEU' } };
    const back = handOver(visiting, world, 'normandy', 'DEU');

    expect(seen.intel['FRA']?.['bavaria']?.turn).toBe(4);
    expect(back.intel['FRA']?.['bavaria']?.turn).toBe(3);
    expect(fromSave(world, toSave(back))).toEqual(back);
  });

  it('shows at once what the spies see across the borders that are left', () => {
    const start = newGame(rhine, 'FRA', 7);
    const spies = { FRA: 10, DEU: 12, CHE: 0 };
    const state: GameState = {
      ...start,
      turn: 4,
      joined: { baden: 'CHE' },
      ownership: { ...start.ownership, alsace: 'DEU', baden: 'FRA' },
      countries: Object.fromEntries(
        Object.entries(spies).map(([country, espionage]) => [
          country,
          { ...funds(0), espionage, training: 30 },
        ]),
      ),
      intel: { DEU: { lorraine: { turn: 4, soldiers: start.army['lorraine'] ?? 0 } } },
    };
    // France has two borders without Baden in place of three, and Germany three either way.
    const back = handOver(state, rhine, 'baden', 'CHE');

    expect(knownGarrison(state, 'alsace')).toBeUndefined();
    expect(knownGarrison(back, 'alsace')).toEqual({ soldiers: start.army['alsace'] });
    expect(knownTraining(back, 'DEU')).toEqual({ level: 30 });
    expect(back.intel['DEU']?.['lorraine']?.turn).toBe(3);
    expect(fromSave(rhine, toSave(back))).toEqual(back);
  });

  it('stays while the two are at war, once its former holder is gone, or as the last region', () => {
    const state = joined();
    const gone = {
      ...state,
      ownership: { ...state.ownership, bavaria: 'FRA' },
    };
    const last = {
      ...state,
      ownership: {
        ...Object.fromEntries(Object.keys(state.ownership).map((region) => [region, 'DEU'])),
        normandy: 'FRA',
      },
    };

    for (const kept of [{ ...state, wars: [war] }, gone, last]) {
      expect(heirOf(kept, 'normandy')).toBeUndefined();
      expect(() => handOver(kept, world, 'normandy', 'DEU')).toThrow(RangeError);
    }
  });
});
