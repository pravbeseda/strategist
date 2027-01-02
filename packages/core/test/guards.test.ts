import { describe, expect, it } from 'vitest';

import { aiOrders, AI_GUARD_CHANCE } from '../src/ai.ts';
import { fightOn, sideBySide } from '../src/battles.ts';
import {
  ALLIANCE,
  armiesAbroad,
  battleOdds,
  endTurn,
  fortify,
  fromSave,
  handOver,
  giveOrder,
  GRIEVANCE_HEALING,
  heirOf,
  isContested,
  isGuarding,
  leaveAlliance,
  makePeace,
  nextFort,
  orderTargets,
  recordTurn,
  relationsReasons,
  replay,
  REPUTATION_WAR_COST,
  RETURN_GRATITUDE,
  startRecord,
  toSave,
  warBetween,
  warsBegunIn,
} from '../src/index.ts';
import type { CountryId, GameState, RegionId, Relation, War } from '../src/index.ts';
import { against, depth, frugalGame, funds, loaded, rhine, seeing, standing } from './worlds.ts';

const TURN = 41;
/** France, the player, holds Alsace and Lorraine; Saarland and Baden are German, Basel Swiss. */
const start: GameState = {
  ...frugalGame(rhine, 'FRA', 7),
  turn: TURN,
  countries: { FRA: funds(9e7), DEU: funds(9e7), CHE: funds(9e7) },
};
const allied = (one: CountryId, other: CountryId, value = 0): Relation => ({
  ...standing(one, other, value),
  peaceSince: TURN,
  alliance: { kind: 'standing', since: 2 },
});
const war = (one: CountryId, other: CountryId): War => ({
  sides: one < other ? [one, other] : [other, one],
  calmSince: TURN,
});
/** France allied with Switzerland, which Germany fights. */
const friends: GameState = {
  ...start,
  relations: [allied('CHE', 'FRA', 50)],
  wars: [war('CHE', 'DEU')],
};
const reasonOf = (state: GameState, kind: string, one = 'FRA', other = 'CHE') =>
  relationsReasons(state, one, other).find((reason) => reason.kind === kind)?.value;
const atWar = (state: GameState, one: CountryId, other: CountryId) =>
  warBetween(state, one, other) !== undefined;
/** The seeds from 1 that play the turn of `state`, for what the order of the queues decides. */
const played = (state: GameState, seeds = 40) =>
  Array.from({ length: seeds }, (_, seed) => endTurn({ ...state, seed: seed + 1 }, rhine));

describe('a route', () => {
  it('leads into the land of an ally, and on from it', () => {
    const guard = { ...friends, abroad: { basel: { FRA: 1_000 } } };

    expect(orderTargets(friends, rhine, 'alsace')).toContain('basel');
    expect(orderTargets(guard, rhine, 'basel')).toEqual(['alsace']);
    const fighting = { ...guard, wars: [war('CHE', 'DEU'), war('DEU', 'FRA')] };
    expect(orderTargets(fighting, rhine, 'basel')).toEqual(['alsace', 'baden']);
  });

  it('leads nowhere an ally would be met as an enemy', () => {
    const guarded: GameState = {
      ...start,
      relations: [allied('CHE', 'DEU'), allied('DEU', 'FRA')],
      abroad: { basel: { DEU: 1_000 } },
    };

    expect(orderTargets(guarded, rhine, 'alsace')).not.toContain('basel');
    expect(() => giveOrder(guarded, rhine, { from: 'alsace', to: 'basel', size: 1 })).toThrow(
      RangeError,
    );
  });

  it('out of a battle leads home or to an ally alone', () => {
    const sieging: GameState = {
      ...friends,
      wars: [war('DEU', 'FRA')],
      abroad: { baden: { FRA: 1_000 } },
    };

    expect(orderTargets(sieging, rhine, 'baden')).toEqual(['alsace', 'basel']);
  });
});

describe('warsBegunIn', () => {
  it('tells the holder and its guards, or those who fight an ally, at peace with the player', () => {
    const guarded: GameState = {
      ...start,
      relations: [allied('CHE', 'DEU')],
      abroad: { basel: { DEU: 1_000 } },
    };
    expect(warsBegunIn(guarded, 'basel')).toEqual(['CHE', 'DEU']);
    expect(warsBegunIn({ ...guarded, wars: [war('CHE', 'FRA')] }, 'basel')).toEqual(['DEU']);

    const besieged = { ...friends, abroad: { basel: { DEU: 1_000 } } };
    expect(warsBegunIn(besieged, 'basel')).toEqual(['DEU']);
    expect(warsBegunIn(friends, 'basel')).toEqual([]);
    expect(warsBegunIn(friends, 'lorraine')).toEqual([]);
  });
});

describe('an army on guard', () => {
  /** Nobody attacks: Germany has nobody to send. */
  const calm: GameState = {
    ...friends,
    army: { ...friends.army, saarland: 0, baden: 0, basel: 90_000 },
  };

  it('enters the land of an ally and stays, at peace with its enemies', () => {
    const sent = giveOrder(calm, rhine, { from: 'alsace', to: 'basel', size: 4_000 });
    const first = endTurn(sent, rhine);
    const second = endTurn(first.state, rhine);

    expect(first.warsBegun).toEqual([]);
    for (const { state } of [first, second]) {
      expect(armiesAbroad(state, 'basel')).toEqual({ FRA: 4_000 });
      expect(isGuarding(state, 'basel', 'FRA')).toBe(true);
      expect(isContested(state, 'basel')).toBe(false);
      expect(atWar(state, 'DEU', 'FRA')).toBe(false);
    }
  });

  it('stays without an enemy of both, and goes home once the alliance is over', () => {
    const guard = { ...calm, wars: [], abroad: { basel: { FRA: 4_000 } } };
    expect(armiesAbroad(endTurn(guard, rhine).state, 'basel')).toEqual({ FRA: 4_000 });

    const { state } = endTurn(leaveAlliance(guard, 'CHE'), rhine);
    expect(armiesAbroad(state, 'basel')).toEqual({});
    expect(state.army['alsace']).toBe((guard.army['alsace'] ?? 0) + 4_000);
  });

  it('goes home from a battle its country has made peace in', () => {
    const beside: GameState = {
      ...friends,
      wars: [war('CHE', 'DEU'), { ...war('DEU', 'FRA'), calmSince: 2 }],
      army: { ...friends.army, saarland: 0, baden: 0 },
      // Enough to fight on against the Swiss alone.
      abroad: { basel: { DEU: 60_000, FRA: 4_000 } },
    };
    const turn = endTurn(makePeace(beside, 'DEU'), rhine);

    expect(armiesAbroad(turn.state, 'basel')).toEqual({ DEU: expect.any(Number) as number });
    expect(turn.battles.every(({ guards }) => guards === undefined)).toBe(true);
  });

  it('lets the fort of the region rise, as no other army there does', () => {
    const home: GameState = { ...calm, abroad: { alsace: { CHE: 1_000 } } };

    expect(nextFort(home, 'alsace')?.level).toBe(1);
    expect(fortify(home, 'alsace').fortifying).toEqual(['alsace']);
    expect(nextFort({ ...home, relations: [] }, 'alsace')).toBeUndefined();
  });

  it('takes the fort ordered beside it with it as the alliance ends, which a save and a replay allow', () => {
    const home: GameState = { ...calm, wars: [], abroad: { alsace: { CHE: 1_000 } } };
    const ordered = fortify(fortify(home, 'alsace'), 'lorraine');
    const left = leaveAlliance(ordered, 'CHE');

    expect(left.fortifying).toEqual(['lorraine']);
    expect(fromSave(rhine, JSON.parse(JSON.stringify(toSave(left))))).toEqual(left);
    const { state: after } = endTurn(left, rhine);
    const [part] = recordTurn(startRecord(home, 'abc123'), left, after).parts;
    if (!part) throw new Error('a turn was played');
    expect([...replay(rhine, part)].map(({ turn }) => turn.state)).toEqual([after]);
  });

  it('goes home in the turn an ally leaves', () => {
    const guard: GameState = {
      ...calm,
      wars: [],
      // So bad that Switzerland leaves as often as anyone may.
      relations: [{ ...allied('CHE', 'FRA', -90) }],
      abroad: { basel: { FRA: 4_000 } },
    };
    const turn = played(guard, 200).find(({ departures }) => departures.length > 0);
    if (!turn) throw new Error('Switzerland leaves');

    expect(turn.state.abroad).toEqual({});
    expect(turn.state.army['alsace']).toBe((guard.army['alsace'] ?? 0) + 4_000);
  });

  it('may be told apart from one that leaves by a save, and replays', () => {
    const sent = giveOrder(calm, rhine, { from: 'alsace', to: 'basel', size: 4_000 });
    const first = endTurn(sent, rhine).state;
    const onward = giveOrder({ ...first, wars: [...first.wars, war('DEU', 'FRA')] }, rhine, {
      from: 'basel',
      to: 'baden',
      size: 1_000,
    });
    const through = fromSave(rhine, JSON.parse(JSON.stringify(toSave(onward))));
    expect(through).toEqual(onward);

    const { state: after } = endTurn(sent, rhine);
    const [part] = recordTurn(startRecord(calm, 'abc123'), sent, after).parts;
    if (!part) throw new Error('a turn was played');
    expect([...replay(rhine, part)].map(({ turn }) => turn.state)).toEqual([after]);
  });
});

describe('who comes first into the region of an ally', () => {
  /** Germany attacks Basel whenever it may, and nothing else. */
  const attacked = seeing(
    { ...friends, army: { ...friends.army, baden: 400_000, saarland: 0, basel: 9_000 } },
    'DEU',
  );
  const sent = giveOrder(attacked, rhine, { from: 'alsace', to: 'basel', size: 4_000 });

  it('keeps the other out, and no war begins', () => {
    const turns = played(sent);
    const guarded = turns.filter(({ state }) => armiesAbroad(state, 'basel')['FRA'] === 4_000);
    const forestalled = turns.filter((turn) => turn.forestalled.length > 0);

    for (const { state, warsBegun, declarations } of turns) {
      // Germany may still declare one as the turn ends.
      const declared = declarations.some(({ enemy }) => enemy === 'FRA');
      expect(atWar(state, 'DEU', 'FRA')).toBe(declared);
      expect(warsBegun).toEqual([]);
    }
    expect(guarded.length).toBeGreaterThan(0);
    expect(guarded.every(({ battles }) => battles.length === 0)).toBe(true);
    expect(forestalled.length).toBeGreaterThan(0);
    expect(forestalled[0]?.forestalled).toEqual([
      { from: 'alsace', to: 'basel', size: 4_000, country: 'DEU' },
    ]);
    expect(guarded.length + forestalled.length).toBe(turns.length);
  });

  it('drops the attack of the player, or the march of the guard, in the same way', () => {
    // Austria holds Saarland, at war with Germany and its ally Switzerland, which so guards Baden,
    // and France attacks Baden at peace with Switzerland.
    const state: GameState = {
      ...start,
      ownership: { ...start.ownership, saarland: 'AUT' },
      relations: [allied('CHE', 'DEU', 50)],
      wars: [war('AUT', 'CHE'), war('AUT', 'DEU'), war('DEU', 'FRA')],
      // Too many in Saarland for anyone to take it, which would leave nobody to guard Baden from.
      army: { alsace: 90_000, lorraine: 0, saarland: 400_000, baden: 30_000, basel: 90_000 },
    };
    const attack = giveOrder(state, rhine, { from: 'alsace', to: 'baden', size: 50_000 });
    const turns = played(attack, 80);
    const dropped = turns.filter((turn) => turn.forestalled.length > 0);

    expect(dropped.length).toBeGreaterThan(0);
    expect(dropped.length).toBeLessThan(turns.length);
    for (const { state: after, warsBegun, declarations } of turns) {
      expect(warsBegun).toEqual([]);
      // Switzerland may still declare a war by itself once the turn is over.
      const declared = declarations.some(({ country, enemy }) => country + enemy === 'CHEFRA');
      expect(atWar(after, 'CHE', 'FRA')).toBe(declared);
    }
    for (const { forestalled, battles, state: after } of dropped) {
      expect(forestalled).toMatchObject([{ to: 'baden', country: 'CHE' }]);
      expect(battles.filter(({ attacker }) => attacker === 'FRA')).toEqual([]);
      expect(isGuarding(after, 'baden', 'CHE')).toBe(true);
    }
  });
});

describe('an order from the land of an ally', () => {
  it('is told as dropped where its target fell to another first', () => {
    // Switzerland holds an empty Baden too, which Germany takes at peace with France.
    const open: GameState = seeing(
      {
        ...friends,
        countries: { ...friends.countries, CHE: funds(0) },
        ownership: { ...start.ownership, baden: 'CHE' },
        army: { alsace: 10_000, lorraine: 3_000, saarland: 90_000, baden: 0, basel: 24_000 },
        abroad: { basel: { FRA: 4_000 } },
      },
      'DEU',
    );
    const sent = giveOrder(open, rhine, { from: 'basel', to: 'baden', size: 4_000 });
    const lost = played(sent).filter(({ state }) => state.ownership['baden'] === 'DEU');

    expect(lost.length).toBeGreaterThan(0);
    for (const { state, forestalled } of lost) {
      expect(forestalled).toMatchObject([{ from: 'basel', to: 'baden', country: 'DEU' }]);
      expect(armiesAbroad(state, 'basel')).toEqual({ FRA: 4_000 });
    }
  });

  it('begins a war with those who guard the region of an enemy, or besiege an ally', () => {
    const guarded: GameState = {
      ...friends,
      wars: [war('CHE', 'DEU'), war('DEU', 'FRA')],
      relations: [...friends.relations, allied('AUT', 'DEU')],
      ownership: { ...start.ownership, saarland: 'AUT' },
      abroad: { basel: { FRA: 4_000 }, baden: { AUT: 500 } },
    };
    const sent = giveOrder(guarded, rhine, { from: 'basel', to: 'baden', size: 4_000 });

    expect(warsBegunIn(guarded, 'baden')).toEqual(['AUT']);
    const attack = endTurn(sent, rhine);
    expect(attack.warsBegun).toEqual([{ country: 'FRA', enemy: 'AUT' }]);
    expect(warBetween(attack.state, 'AUT', 'FRA')?.attack?.by).toBe('FRA');

    // Out of the siege of Baden into Basel, which Austria besieges.
    const besieged: GameState = {
      ...guarded,
      wars: [war('AUT', 'CHE'), war('DEU', 'FRA')],
      abroad: { baden: { FRA: 4_000 }, basel: { AUT: 60_000 } },
    };
    const relief = giveOrder(besieged, rhine, { from: 'baden', to: 'basel', size: 4_000 });
    const help = endTurn(relief, rhine);
    expect(help.warsBegun).toEqual([{ country: 'FRA', enemy: 'AUT' }]);
    // Which is no attack that would oblige the allies of Austria.
    expect(warBetween(help.state, 'AUT', 'FRA')?.attack).toBeUndefined();
  });
});

describe('an attack on a region guarded since an earlier turn', () => {
  const guarded = seeing(
    {
      ...friends,
      army: { ...friends.army, baden: 60_000, saarland: 0, basel: 9_000 },
      abroad: { basel: { FRA: 4_000 } },
    },
    'DEU',
  );

  it('begins a war with the country on guard, which fights beside the garrison at once', () => {
    const turn = played(guarded).find(({ battles }) => battles.length > 0);
    if (!turn) throw new Error('Germany attacks');

    expect(turn.warsBegun).toEqual([{ country: 'DEU', enemy: 'FRA' }]);
    expect(atWar(turn.state, 'DEU', 'FRA')).toBe(true);
    expect(turn.state.countries['DEU']?.reputation).toBeLessThanOrEqual(-REPUTATION_WAR_COST);
    expect(turn.battles[0]?.guards).toMatchObject([{ country: 'FRA', soldiers: 4_000 }]);
    expect(reasonOf(turn.state, 'sideBySide')).toBe(ALLIANCE.sideBySide.turn);
  });

  it('comes less often than on one guarded by an enemy', () => {
    const attacks = (state: GameState) =>
      played(state, 200).filter(({ battles }) => battles.length > 0).length;
    // Four fifths of what the defence is worth are French.
    const even = {
      ...guarded,
      army: { ...guarded.army, basel: 2_000 },
      intel: { DEU: { ...guarded.intel['DEU'], basel: { turn: TURN, soldiers: 2_000 } } },
      abroad: { basel: { FRA: 10_000 } },
    };
    const enemies = { ...even, wars: [...even.wars, war('DEU', 'FRA')] };

    expect(attacks(even)).toBeLessThan(attacks(enemies) * 0.4);
    expect(attacks(even)).toBeGreaterThan(0);
  });
});

describe('an order into the battle of an ally', () => {
  const besieged: GameState = {
    ...friends,
    army: { ...friends.army, saarland: 0, baden: 0, basel: 9_000 },
    abroad: { basel: { DEU: 30_000 } },
  };

  it('begins a war with those who fight it there', () => {
    const sent = giveOrder(besieged, rhine, { from: 'alsace', to: 'basel', size: 4_000 });
    const turn = endTurn(sent, rhine);

    expect(turn.warsBegun).toEqual([{ country: 'FRA', enemy: 'DEU' }]);
    expect(atWar(turn.state, 'DEU', 'FRA')).toBe(true);
    expect(turn.battles[0]).toMatchObject({ defender: 'CHE', guards: [{ country: 'FRA' }] });
    expect(turn.state.countries['FRA']?.reputation).toBe(-REPUTATION_WAR_COST);
  });

  it('is dropped by a peace with them, and by the end of the alliance', () => {
    const fighting = {
      ...besieged,
      wars: [...besieged.wars, { ...war('DEU', 'FRA'), calmSince: 2 }],
    };
    const sent = giveOrder(fighting, rhine, { from: 'alsace', to: 'basel', size: 4_000 });

    expect(makePeace(sent, 'DEU').orders).toEqual([]);
    // Nothing in its own region would begin the war again.
    const invaded = { ...fighting, abroad: { alsace: { DEU: 9_000 } } };
    const relief = giveOrder(invaded, rhine, { from: 'lorraine', to: 'alsace', size: 1_000 });
    expect(makePeace(relief, 'DEU').orders).toEqual(relief.orders);
    expect(leaveAlliance(sent, 'CHE').orders).toEqual([]);
    const home = giveOrder({ ...fighting, abroad: { basel: { DEU: 9_000, FRA: 500 } } }, rhine, {
      from: 'basel',
      to: 'alsace',
      size: 500,
    });
    expect(leaveAlliance(home, 'CHE').orders).toHaveLength(1);
  });

  it('tells the odds of the whole defence', () => {
    const sent = { ...besieged, abroad: { basel: { DEU: 9_000, FRA: 3_000 } } };
    const own = battleOdds(sent, 'basel');
    // Switzerland on its people's land is worth 1.875 a soldier, a guard 1.5.
    expect(own).toBeCloseTo((9_000 * 1.875 + 3_000 * 1.5) / 9_000);
    expect(battleOdds(sent, 'basel', 3_000)).toBeCloseTo((9_000 * 1.875 + 6_000 * 1.5) / 9_000);

    const attacker = { ...start, wars: [war('CHE', 'FRA')], relations: [allied('CHE', 'DEU')] };
    const defended = { ...attacker, abroad: { basel: { DEU: 2_000, FRA: 30_000 } } };
    expect(battleOdds(defended, 'basel')).toBeCloseTo(30_000 / (24_000 * 1.875 + 2_000 * 1.5));
  });
});

describe('fightOn with guards', () => {
  const field = (garrison: number, guards: number, attackers: number): GameState => ({
    ...friends,
    wars: [war('CHE', 'DEU'), war('DEU', 'FRA')],
    attitudes: {},
    army: { ...friends.army, basel: garrison },
    abroad: { basel: { DEU: attackers, FRA: guards } },
  });

  it('shares the losses of the defence by what each army is worth', () => {
    // 6,000 and 2,000 at 1.5 are worth 12,000 against 12,000: 3,000 lost, a quarter by the guard.
    const { battles, armies } = fightOn(field(6_000, 2_000, 12_000), rhine, 'basel');

    expect(armies.army['basel']).toBe(4_500);
    expect(armies.abroad['basel']).toEqual({ DEU: 9_000, FRA: 1_500 });
    expect(battles).toMatchObject([
      {
        attackers: 12_000,
        attackersLeft: 9_000,
        defenders: 6_000,
        defendersLeft: 4_500,
        goesOn: true,
        guards: [{ country: 'FRA', soldiers: 2_000, left: 1_500, strength: 1.5 }],
      },
    ]);
  });

  it('holds the region while a guard stands in it, with no garrison', () => {
    const { captor, armies } = fightOn(field(0, 6_000, 9_000), rhine, 'basel');

    expect(captor).toBeUndefined();
    expect(armies.army['basel']).toBe(0);
    expect(armies.abroad['basel']?.['FRA']).toBeGreaterThan(0);
  });

  it('has the whole side leave, the guards to their own country', () => {
    const state = field(0, 10_000, 90_000);
    const { captor, armies } = fightOn(state, rhine, 'basel');

    expect(captor).toBe('DEU');
    expect(armies.abroad['basel']).toBeUndefined();
    expect(armies.army['alsace']).toBeGreaterThan(state.army['alsace'] ?? 0);
  });

  it('names those who fought on one side', () => {
    const { battles } = fightOn(field(6_000, 2_000, 12_000), rhine, 'basel');
    expect(sideBySide(battles)).toEqual([['CHE', 'FRA']]);

    const two: GameState = {
      ...start,
      wars: [war('CHE', 'FRA'), war('DEU', 'FRA')],
      abroad: { alsace: { CHE: 5_000, DEU: 5_000 } },
    };
    expect(sideBySide(fightOn(two, rhine, 'alsace').battles)).toEqual([['CHE', 'DEU']]);
  });

  it('gives a region two allies have won to the one its people like best', () => {
    const won = (attitudes: GameState['attitudes'], relations = friends.relations): GameState => ({
      ...friends,
      wars: [war('CHE', 'DEU'), war('DEU', 'FRA')],
      relations,
      attitudes,
      army: { ...friends.army, baden: 1_000 },
      abroad: { baden: { CHE: 2_000, FRA: 20_000 } },
    });
    const swiss = { baden: { CHE: 60, DEU: 20 } };

    expect(fightOn(won({}), rhine, 'baden').captor).toBe('FRA');
    expect(fightOn(won(swiss), rhine, 'baden').captor).toBe('CHE');
    expect(fightOn(won(swiss, []), rhine, 'baden').captor).toBe('FRA');
  });
});

describe('a region won whose people like an ally best', () => {
  /** France takes an empty Baden, whose people like Switzerland best. */
  const open: GameState = {
    ...friends,
    countries: { ...friends.countries, DEU: funds(0) },
    wars: [war('DEU', 'FRA')],
    army: { ...friends.army, baden: 0, saarland: 0 },
    attitudes: { ...friends.attitudes, baden: { CHE: 60, DEU: 20 } },
  };
  const taken = endTurn(
    giveOrder(open, rhine, { from: 'alsace', to: 'baden', size: 3_000 }),
    rhine,
  );

  it('waits for the player to give it, and leaves their army there on guard', () => {
    expect(taken.state.spoils).toEqual({ baden: 'CHE' });
    expect(heirOf(taken.state, 'baden')).toBe('CHE');

    const given = handOver(taken.state, rhine, 'baden', 'CHE');
    expect(given.ownership['baden']).toBe('CHE');
    expect(given.army['baden']).toBe(0);
    // Less those the partisans of its people killed.
    expect(given.abroad).toEqual({ baden: { FRA: taken.state.army['baden'] } });
    expect(isGuarding(given, 'baden', 'FRA')).toBe(true);
    expect(reasonOf(given, 'gratitude')).toBe(RETURN_GRATITUDE);
    expect(given.attitudes['baden']).toEqual(taken.state.attitudes['baden']);
    expect(given.spoils).toEqual({});
    expect(given.givenBack).toMatchObject([{ region: 'baden', to: 'CHE' }]);
    expect(fromSave(rhine, JSON.parse(JSON.stringify(toSave(given))))).toEqual(given);
  });

  it('sours the relations a little once it is kept through a turn, while the alliance stands', () => {
    const kept = endTurn(taken.state, rhine).state;
    expect(reasonOf(kept, 'grievance')).toBe(-ALLIANCE.keeping);
    expect(kept.spoils).toEqual({});

    const left = leaveAlliance(taken.state, 'CHE');
    expect(heirOf(left, 'baden')).toBeUndefined();
    expect(reasonOf(endTurn(left, rhine).state, 'grievance')).toBe(
      GRIEVANCE_HEALING - ALLIANCE.leaving,
    );
  });

  it("is nobody else's to ask for once two allies have won it together", () => {
    // France and Switzerland take Baden, whose people like Austria best, an ally of France.
    const together: GameState = {
      ...open,
      ownership: { ...start.ownership, saarland: 'AUT' },
      relations: [allied('AUT', 'FRA'), ...friends.relations],
      wars: [war('CHE', 'DEU'), war('DEU', 'FRA')],
      attitudes: { ...friends.attitudes, baden: { AUT: 60, DEU: 20 } },
      army: { ...friends.army, baden: 1_000 },
      abroad: { baden: { CHE: 5_000, FRA: 50_000 } },
    };
    const { state } = endTurn(together, rhine);

    expect(state.ownership['baden']).toBe('FRA');
    expect(state.spoils).toEqual({});
  });

  it('is given or kept by the AI, by a chance that grows with the friendship', () => {
    // Switzerland takes an empty Alsace from France, whose people like its ally Germany best.
    const state = (value: number): GameState =>
      seeing(
        {
          ...start,
          countries: { ...start.countries, FRA: funds(0), DEU: funds(0) },
          relations: [allied('CHE', 'DEU', value)],
          wars: [war('CHE', 'FRA'), war('DEU', 'FRA')],
          army: { alsace: 0, lorraine: 0, saarland: 0, baden: 0, basel: 90_000 },
          attitudes: { ...start.attitudes, alsace: { DEU: 60, FRA: 20 } },
        },
        'CHE',
      );
    const turns = played(state(50), 60).flatMap((turn) =>
      turn.freed.map((freed) => ({ turn, freed })),
    );
    const given = turns.filter(({ freed }) => freed.given);

    expect(turns[0]?.freed).toMatchObject({ region: 'alsace', country: 'CHE', ally: 'DEU' });
    expect(given.length).toBeGreaterThan(turns.length / 3);
    expect(given.length).toBeLessThan(turns.length);
    for (const { turn, freed } of turns) {
      const { state: after } = turn;
      expect(after.ownership['alsace']).toBe(freed.given ? 'DEU' : 'CHE');
      expect(reasonOf(after, freed.given ? 'gratitude' : 'grievance', 'CHE', 'DEU')).toBe(
        freed.given ? RETURN_GRATITUDE : -ALLIANCE.keeping,
      );
      if (freed.given) expect(armiesAbroad(after, 'alsace')['CHE']).toBeGreaterThan(0);
    }
    expect(
      played(state(0), 60)
        .flatMap(({ freed }) => freed)
        .filter((one) => one.given).length,
    ).toBeLessThan(given.length / 2);
  });
});

describe('a region the AI keeps from an ally', () => {
  it('sours nothing once its people have won it for that ally in the same turn', () => {
    // Switzerland takes an empty Alsace with too few to hold it against the Germans there.
    const state: GameState = seeing(
      {
        ...start,
        countries: { FRA: funds(0), DEU: funds(0), CHE: funds(0) },
        relations: [allied('CHE', 'DEU', 50)],
        wars: [war('CHE', 'FRA')],
        army: { alsace: 0, lorraine: 0, saarland: 0, baden: 0, basel: 500 },
        attitudes: { ...start.attitudes, alsace: { DEU: 60, FRA: 20 } },
      },
      'CHE',
    );
    const risen = played(state, 100).filter(
      ({ state: after, risings, freed }) =>
        after.ownership['alsace'] === 'DEU' && risings.length > 0 && freed.length === 0,
    );

    expect(risen.length).toBeGreaterThan(0);
    for (const { state: after } of risen) {
      expect(reasonOf(after, 'grievance', 'CHE', 'DEU')).toBeUndefined();
    }
  });
});

describe('the AI beside its allies', () => {
  /** Germany and Switzerland fight France together, and are allied. */
  const league: GameState = seeing(
    {
      ...start,
      relations: [allied('CHE', 'DEU', 50)],
      wars: [war('CHE', 'FRA'), war('DEU', 'FRA')],
      army: { alsace: 400_000, lorraine: 400_000, saarland: 9_000, baden: 9_000, basel: 20_000 },
    },
    'CHE',
    'DEU',
  );
  const swiss = (state: GameState, ...rolls: number[]) =>
    aiOrders(state, rhine, 'CHE', rolls.length > 0 ? loaded(...rolls) : against());

  it('marches into a battle for the region of one that it may save', () => {
    const besieged = { ...league, abroad: { baden: { FRA: 20_000 } } };

    expect(swiss(besieged, 0)).toContainEqual({ from: 'basel', to: 'baden', size: 10_000 });
    expect(swiss({ ...besieged, relations: [] }, 0)).not.toContainEqual(
      expect.objectContaining({ to: 'baden' }),
    );
    // Hopeless even with its help.
    expect(swiss({ ...league, abroad: { baden: { FRA: 4_000_000 } } }, 0)).not.toContainEqual(
      expect.objectContaining({ to: 'baden' }),
    );
  });

  it('guards the region of one next to an enemy, where it has none next to itself', () => {
    const apart: GameState = {
      ...frugalGame(depth, 'FRA', 7),
      turn: TURN,
      ownership: { ...frugalGame(depth, 'FRA', 7).ownership, swabia: 'CHE', franconia: 'CHE' },
      relations: [allied('CHE', 'DEU', 50)],
      wars: [war('CHE', 'FRA'), war('DEU', 'FRA')],
      army: { alsace: 10, baden: 1_000, palatinate: 1, swabia: 1_000, franconia: 0, heligoland: 1 },
    };
    const orders = (roll: number) => aiOrders(apart, depth, 'CHE', loaded(roll));

    expect(orders(AI_GUARD_CHANCE - 1e-9)).toEqual([{ from: 'swabia', to: 'baden', size: 500 }]);
    expect(orders(AI_GUARD_CHANCE)).toEqual([]);
    // And goes on from there at the enemy.
    const guarding = seeing({ ...apart, abroad: { baden: { CHE: 500 } } }, 'CHE');
    expect(aiOrders(guarding, depth, 'CHE', loaded(0))).toContainEqual({
      from: 'baden',
      to: 'alsace',
      size: 500,
    });
  });

  it('goes home once it shares no enemy with the holder', () => {
    const over: GameState = {
      ...league,
      wars: [war('DEU', 'FRA')],
      army: { ...league.army, alsace: 10, lorraine: 10 },
      abroad: { baden: { CHE: 500 } },
    };

    expect(armiesAbroad(endTurn(over, rhine).state, 'baden')).toEqual({});
  });

  it('never attacks a region its ally guards', () => {
    const shielded: GameState = seeing(
      {
        ...start,
        relations: [allied('CHE', 'FRA', 50), allied('CHE', 'DEU', 50)],
        wars: [war('DEU', 'FRA')],
        army: { ...start.army, alsace: 10, lorraine: 400_000, baden: 90_000, saarland: 90_000 },
        abroad: { alsace: { CHE: 10 } },
      },
      'DEU',
    );
    const attacks = (region: RegionId) =>
      aiOrders(shielded, rhine, 'DEU', loaded(0)).filter(({ to }) => to === region);

    expect(attacks('alsace')).toEqual([]);
  });
});
