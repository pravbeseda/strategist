import { describe, expect, it } from 'vitest';

import { sidesOf, WAR_CHANCE } from '../src/game.ts';
import {
  CAPTURE_GRIEVANCE,
  declarationChance,
  FRIENDLY_RELATIONS,
  GRATITUDE_LIMIT,
  GRIEVANCE_HEALING,
  HOSTILE_RELATIONS,
  JOINING_GRIEVANCE,
  PEACE_RELATIONS_LIMIT,
  RELATIONS_LIMIT,
  relationsAfter,
  relationsBetween,
  relationsLevel,
  relationsReasons,
  RETURN_GRATITUDE,
  SHARED_ENEMY_GAIN,
  SHARED_ENEMY_LIMIT,
  TRUCE_TURNS,
  truceTurnsLeft,
  TURNS_PER_YEAR,
  WAR_GRIEVANCE,
} from '../src/index.ts';
import type { CountryId, Relation, War } from '../src/index.ts';

/** What stands between two countries: at peace since turn 1 with no reason, changed by `values`. */
const pair = (
  one: CountryId,
  other: CountryId,
  values: Partial<Omit<Relation, 'sides'>> = {},
): Relation => ({
  sides: sidesOf(one, other),
  peaceSince: 1,
  grievance: 0,
  sharedEnemy: 0,
  gratitude: 0,
  missions: [0, 0],
  ...values,
});
const war = (one: CountryId, other: CountryId): War => ({
  sides: sidesOf(one, other),
  calmSince: 2,
});
const battle = (attacker: CountryId, defender: CountryId, captured = false) => ({
  attacker,
  defender,
  captured,
});

/** A turn that begins as another year does not. */
const TURN = 11;
/** France, the player's, among four countries that each hold a region, as `TURN` begins. */
const held = {
  turn: TURN,
  country: 'FRA',
  ownership: { alsace: 'FRA', baden: 'DEU', basel: 'CHE', tyrol: 'AUT', savoy: 'ITA' },
  missions: {},
};
const quiet = { battles: [], declarations: [], rebelBattles: [], comrades: [], freed: [] };

/** The relations a quiet turn of `wars` leaves `relations` as `turn` begins. */
const settled = (relations: Relation[], wars: War[] = [], turn = TURN): Relation[] =>
  relationsAfter({ relations, wars, joined: {}, spoils: {} }, quiet, { ...held, turn, wars });

/** France and Germany as `turn` begins, with `values` between them. */
const standing = (values: Partial<Omit<Relation, 'sides'>> = {}, turn = 1, wars: War[] = []) => ({
  turn,
  wars,
  relations: [pair('DEU', 'FRA', values)],
});

describe('relationsReasons', () => {
  it('gives none for two countries as the game begins', () => {
    expect(relationsReasons({ turn: 1, wars: [], relations: [] }, 'FRA', 'DEU')).toEqual([]);
  });

  it('gives a point for each whole year of peace, to a pair nothing has moved too', () => {
    const peace = (turn: number) =>
      relationsReasons({ turn, wars: [], relations: [] }, 'FRA', 'DEU');

    expect(peace(TURNS_PER_YEAR)).toEqual([]);
    expect(peace(1 + TURNS_PER_YEAR)).toEqual([{ kind: 'peace', value: 1 }]);
    expect(peace(1 + 12 * TURNS_PER_YEAR)).toEqual([{ kind: 'peace', value: 12 }]);
  });

  it('counts the peace from the last war, up to its limit', () => {
    const since = (turn: number) =>
      relationsReasons(standing({ peaceSince: 9 }, turn), 'FRA', 'DEU');

    expect(since(9 + TURNS_PER_YEAR)).toEqual([{ kind: 'peace', value: 1 }]);
    expect(since(9 + 500 * TURNS_PER_YEAR)).toEqual([
      { kind: 'peace', value: PEACE_RELATIONS_LIMIT },
    ]);
  });

  it('gives no peace to a pair at war', () => {
    expect(relationsReasons(standing({}, 81, [war('DEU', 'FRA')]), 'FRA', 'DEU')).toEqual([]);
  });

  it('tells the mission of the country named first from that of the other', () => {
    const state = standing({ missions: [3, 8] });

    expect(relationsReasons(state, 'DEU', 'FRA')).toEqual([
      { kind: 'ownMission', value: 3 },
      { kind: 'theirMission', value: 8 },
    ]);
    expect(relationsReasons(state, 'FRA', 'DEU')).toEqual([
      { kind: 'ownMission', value: 8 },
      { kind: 'theirMission', value: 3 },
    ]);
  });

  it('lists the peace, the shared enemy and the grievance, whichever country is named first', () => {
    const state = standing({ grievance: 37, sharedEnemy: 9 }, 1 + 2 * TURNS_PER_YEAR);
    const reasons = [
      { kind: 'peace', value: 2 },
      { kind: 'sharedEnemy', value: 9 },
      { kind: 'grievance', value: -37 },
    ];

    expect(relationsReasons(state, 'FRA', 'DEU')).toEqual(reasons);
    expect(relationsReasons(state, 'DEU', 'FRA')).toEqual(reasons);
  });
});

describe('relationsBetween', () => {
  it('gives 0 for a pair with no reason', () => {
    expect(relationsBetween({ turn: 1, wars: [], relations: [] }, 'FRA', 'DEU')).toBe(0);
    expect(
      relationsBetween(
        { turn: 1, wars: [], relations: [pair('CHE', 'DEU', { sharedEnemy: 7 })] },
        'FRA',
        'DEU',
      ),
    ).toBe(0);
  });

  it('sums the reasons', () => {
    const state = standing({ grievance: 37, sharedEnemy: 9 }, 1 + 2 * TURNS_PER_YEAR);

    expect(relationsBetween(state, 'FRA', 'DEU')).toBe(2 + 9 - 37);
  });
});

describe('relationsLevel', () => {
  it.each([
    [-RELATIONS_LIMIT, 'hostile'],
    [HOSTILE_RELATIONS, 'hostile'],
    [HOSTILE_RELATIONS + 1, 'neutral'],
    [0, 'neutral'],
    [FRIENDLY_RELATIONS - 1, 'neutral'],
    [FRIENDLY_RELATIONS, 'friendly'],
    [SHARED_ENEMY_LIMIT, 'friendly'],
  ])('calls %i %s', (value, level) => {
    const state = standing({ grievance: Math.max(0, -value), sharedEnemy: Math.max(0, value) });

    expect(relationsBetween(state, 'FRA', 'DEU')).toBe(value);
    expect(relationsLevel(state, 'FRA', 'DEU')).toBe(level);
  });

  it('calls a pair at war hostile, whatever stands between them', () => {
    const state = standing({ grievance: WAR_GRIEVANCE }, 3, [war('DEU', 'FRA')]);

    expect(relationsLevel(state, 'FRA', 'DEU')).toBe('hostile');
  });

  it('never calls a pair friendly for its peace alone', () => {
    expect(relationsLevel({ turn: 5_000, wars: [], relations: [] }, 'FRA', 'DEU')).toBe('neutral');
  });
});

describe('truceTurnsLeft', () => {
  const left = (turn: number, ...relations: Relation[]) =>
    truceTurnsLeft({ turn, relations, wars: [] }, 'DEU', 'FRA');

  it('counts down from the peace that ended a war', () => {
    const peace = pair('DEU', 'FRA', { peaceSince: 20 });
    expect(left(20, peace)).toBe(TRUCE_TURNS);
    expect(left(19 + TRUCE_TURNS, peace)).toBe(1);
    expect(left(20 + TRUCE_TURNS, peace)).toBe(0);
    expect(left(40 + TRUCE_TURNS, peace)).toBe(0);
  });

  it('is none at war, and for two that never fought, as the game begins too', () => {
    const fighting = { turn: 20, relations: [pair('DEU', 'FRA', { peaceSince: 20 })] };
    expect(truceTurnsLeft({ ...fighting, wars: [war('DEU', 'FRA')] }, 'DEU', 'FRA')).toBe(0);
    expect(left(1)).toBe(0);
    expect(left(1, pair('DEU', 'FRA'))).toBe(0);
  });
});

describe('declarationChance', () => {
  it('gives WAR_CHANCE at relations of 0', () => {
    expect(declarationChance(0)).toBe(WAR_CHANCE);
  });

  it.each([
    [-RELATIONS_LIMIT, 2],
    [-60, 1.6],
    [-1, 1.01],
    [1, 0.975],
    [FRIENDLY_RELATIONS / 2, 0.5],
    [FRIENDLY_RELATIONS - 1, 0.025],
  ])('at relations of %i gives %f times WAR_CHANCE', (relations, times) => {
    expect(declarationChance(relations)).toBeCloseTo(WAR_CHANCE * times, 12);
  });

  it.each([FRIENDLY_RELATIONS, FRIENDLY_RELATIONS + 1, RELATIONS_LIMIT])(
    'gives no chance at relations of %i',
    (relations) => {
      expect(declarationChance(relations)).toBe(0);
    },
  );
});

describe('relationsAfter', () => {
  it('leaves countries that never met without relations', () => {
    expect(settled([])).toEqual([]);
  });

  it('takes WAR_GRIEVANCE for a war a battle started, once however many battles it had', () => {
    const relations = relationsAfter(
      { relations: [], wars: [], joined: {}, spoils: {} },
      { ...quiet, battles: [battle('FRA', 'DEU'), battle('FRA', 'DEU')] },
      { ...held, wars: [war('DEU', 'FRA')] },
    );

    expect(relations).toEqual([pair('DEU', 'FRA', { peaceSince: TURN, grievance: WAR_GRIEVANCE })]);
  });

  it('takes WAR_GRIEVANCE for a war declared, and all a shared enemy gave', () => {
    const relations = relationsAfter(
      {
        relations: [pair('CHE', 'DEU', { grievance: 10, sharedEnemy: 30 })],
        wars: [],
        joined: {},
        spoils: {},
      },
      { ...quiet, declarations: [{ country: 'DEU', enemy: 'CHE' }] },
      { ...held, wars: [war('CHE', 'DEU')] },
    );

    expect(relations).toEqual([
      pair('CHE', 'DEU', { peaceSince: TURN, grievance: 10 + WAR_GRIEVANCE }),
    ]);
  });

  it('takes CAPTURE_GRIEVANCE for each region taken, whoever of the two took it, and nothing for an attack repelled', () => {
    const wars = [war('DEU', 'FRA')];

    const relations = relationsAfter(
      { relations: [pair('DEU', 'FRA', { grievance: 40 })], wars, joined: {}, spoils: {} },
      {
        ...quiet,
        battles: [battle('FRA', 'DEU', true), battle('DEU', 'FRA', true), battle('DEU', 'FRA')],
        declarations: [],
      },
      { ...held, wars },
    );

    expect(relations[0]?.grievance).toBe(40 + 2 * CAPTURE_GRIEVANCE);
  });

  it('takes both from a war that starts with a region taken', () => {
    const relations = relationsAfter(
      { relations: [], wars: [], joined: {}, spoils: {} },
      { ...quiet, battles: [battle('FRA', 'DEU', true)] },
      { ...held, wars: [war('DEU', 'FRA')] },
    );

    expect(relations[0]?.grievance).toBe(WAR_GRIEVANCE + CAPTURE_GRIEVANCE);
  });

  it('holds a grievance to RELATIONS_LIMIT', () => {
    const wars = [war('AUT', 'ITA')];

    const relations = relationsAfter(
      {
        relations: [pair('AUT', 'ITA', { grievance: RELATIONS_LIMIT - 1 })],
        wars,
        joined: {},
        spoils: {},
      },
      { ...quiet, battles: [battle('AUT', 'ITA', true)] },
      { ...held, wars },
    );

    expect(relations[0]?.grievance).toBe(RELATIONS_LIMIT);
  });

  it('keeps the grievance of a pair at war, and moves the start of its peace to the turn that begins', () => {
    const before = [pair('DEU', 'FRA', { peaceSince: 5, grievance: 40 })];

    expect(settled(before, [war('DEU', 'FRA')])).toEqual([
      pair('DEU', 'FRA', { peaceSince: TURN, grievance: 40 }),
    ]);
  });

  it('heals a pair by GRIEVANCE_HEALING as its war ends, and counts its peace from the turn that begins', () => {
    const relations = relationsAfter(
      {
        relations: [pair('CHE', 'DEU', { peaceSince: TURN - 1, grievance: 50 })],
        wars: [war('CHE', 'DEU')],
        joined: {},
        spoils: {},
      },
      quiet,
      { ...held, wars: [] },
    );
    const peace = (turn: number) =>
      relationsReasons({ turn, wars: [], relations }, 'CHE', 'DEU')[0];

    expect(relations).toEqual([
      pair('CHE', 'DEU', { peaceSince: TURN, grievance: 50 - GRIEVANCE_HEALING }),
    ]);
    expect(peace(TURN + TURNS_PER_YEAR - 1)?.kind).toBe('grievance');
    expect(peace(TURN + TURNS_PER_YEAR)).toEqual({ kind: 'peace', value: 1 });
  });

  it('keeps a pair healed whole for the turn its peace began, and drops one left with no reason', () => {
    const fought = pair('DEU', 'FRA', { peaceSince: 5, grievance: GRIEVANCE_HEALING });
    const never = pair('CHE', 'ITA', { grievance: GRIEVANCE_HEALING });

    expect(settled([never, fought])).toEqual([pair('DEU', 'FRA', { peaceSince: 5 })]);
  });

  it('adds SHARED_ENEMY_GAIN to two countries at peace that are at war with one same country', () => {
    const wars = [war('DEU', 'FRA'), war('CHE', 'DEU')];
    const gained = (relations: Relation[]) =>
      settled(relations, wars).find(({ sides }) => sides.join() === 'CHE,FRA');

    expect(gained([])).toEqual(pair('CHE', 'FRA', { sharedEnemy: SHARED_ENEMY_GAIN }));
    expect(gained([pair('CHE', 'FRA', { sharedEnemy: SHARED_ENEMY_LIMIT - 1 })])).toEqual(
      pair('CHE', 'FRA', { sharedEnemy: SHARED_ENEMY_LIMIT }),
    );
  });

  it('adds it once to a pair with two shared enemies', () => {
    const wars = [war('DEU', 'FRA'), war('CHE', 'DEU'), war('AUT', 'FRA'), war('AUT', 'CHE')];

    expect(settled([], wars)).toContainEqual(
      pair('CHE', 'FRA', { sharedEnemy: SHARED_ENEMY_GAIN }),
    );
  });

  it('adds nothing to two countries at war with each other, whatever enemy they share', () => {
    const wars = [war('DEU', 'FRA'), war('CHE', 'DEU'), war('CHE', 'FRA')];

    expect(settled([], wars).map(({ sharedEnemy }) => sharedEnemy)).toEqual([0, 0, 0]);
  });

  it('takes a point of what a shared enemy gave as each year without one ends', () => {
    const allies = [pair('CHE', 'FRA', { sharedEnemy: 9 })];
    const left = (turn: number) => settled(allies, [], turn)[0]?.sharedEnemy;

    expect([9, 10, 11, 12, 13].map(left)).toEqual([8, 9, 9, 9, 8]);
  });

  it('takes JOINING_GRIEVANCE for a region that left one country for the other, whole at first', () => {
    const left = { ...battle('CHE', 'DEU', true), returned: false };
    const relations = (rebelBattles: (typeof left)[], wars: War[] = []) =>
      relationsAfter(
        { relations: [], wars, joined: {}, spoils: {} },
        { ...quiet, rebelBattles },
        { ...held, wars },
      );

    expect(relations([left])).toEqual([pair('CHE', 'DEU', { grievance: JOINING_GRIEVANCE })]);
    expect(relations([left, left])[0]?.grievance).toBe(2 * JOINING_GRIEVANCE);
    expect(relations([left], [war('CHE', 'DEU')])[0]?.grievance).toBe(JOINING_GRIEVANCE);
    expect(relations([{ ...left, captured: false }])).toEqual([]);
  });

  it('takes it for a region that joined the player only once they have kept it for a turn', () => {
    const left = { ...battle('FRA', 'DEU', true), returned: false };
    const relations = (joined: Record<string, string>, rebelBattles: (typeof left)[]) =>
      relationsAfter(
        { relations: [], wars: [], joined, spoils: {} },
        { ...quiet, rebelBattles },
        {
          ...held,
          wars: [],
        },
      );

    expect(relations({}, [left])).toEqual([]);
    expect(relations({ baden: 'DEU' }, [])).toEqual([
      pair('DEU', 'FRA', { grievance: JOINING_GRIEVANCE }),
    ]);
  });

  it('adds RETURN_GRATITUDE for one given back, up to GRATITUDE_LIMIT, and nothing at war', () => {
    const back = { ...battle('FRA', 'DEU', true), returned: true };
    const relations = (gratitude: number, wars: War[] = []) =>
      relationsAfter(
        { relations: [pair('DEU', 'FRA', { gratitude })], wars: [], joined: {}, spoils: {} },
        { ...quiet, rebelBattles: [back] },
        { ...held, wars },
      )[0]?.gratitude;

    expect(relations(0)).toBe(RETURN_GRATITUDE);
    expect(relations(GRATITUDE_LIMIT - 1)).toBe(GRATITUDE_LIMIT);
    expect(relations(0, [war('DEU', 'FRA')])).toBe(0);
  });

  it('takes a point of the gratitude as each year ends, and all of it by a war', () => {
    const thankful = [pair('CHE', 'DEU', { gratitude: 9 })];
    const left = (turn: number) => settled(thankful, [], turn)[0]?.gratitude;
    const declared = relationsAfter(
      { relations: thankful, wars: [], joined: {}, spoils: {} },
      { ...quiet, declarations: [{ country: 'DEU', enemy: 'CHE' }] },
      { ...held, wars: [war('CHE', 'DEU')] },
    );

    expect([9, 10, 11, 12, 13].map(left)).toEqual([8, 9, 9, 9, 8]);
    expect(declared[0]?.gratitude).toBe(0);
  });

  it('adds to a pair what each of its missions gives, lets the rest fade, and ends both at war', () => {
    const before = [
      pair('CHE', 'ITA', { missions: [5, 1] }),
      pair('DEU', 'FRA', { missions: [5, 9] }),
    ];
    const wars = [war('DEU', 'FRA')];
    const missions = { FRA: 'ITA', ITA: 'CHE' };

    expect(
      relationsAfter({ relations: before, wars, joined: {}, spoils: {} }, quiet, {
        ...held,
        wars,
        missions,
      }),
    ).toEqual([
      pair('CHE', 'ITA', { missions: [4, 2] }),
      pair('DEU', 'FRA', { peaceSince: TURN }),
      pair('FRA', 'ITA', { missions: [1, 0] }),
    ]);
  });

  it("drops the pairs of a country that holds no region, and keeps the player's", () => {
    // France holds no region; each war has its own two countries, so none shares an enemy.
    const relations = [
      pair('CHE', 'ITA', { peaceSince: TURN, grievance: 20 }),
      pair('DEU', 'FRA', { peaceSince: TURN, grievance: 40 }),
    ];
    const wars = [war('CHE', 'ITA'), war('DEU', 'FRA')];
    const fallen = (country: CountryId) => ({
      turn: TURN,
      country,
      ownership: { alsace: 'DEU', baden: 'DEU', basel: 'CHE', savoy: 'ITA' },
      missions: {},
      wars,
    });

    expect(
      relationsAfter({ relations, wars, joined: {}, spoils: {} }, quiet, fallen('ITA')),
    ).toEqual([relations[0]]);
    expect(
      relationsAfter({ relations, wars, joined: {}, spoils: {} }, quiet, fallen('FRA')),
    ).toEqual(relations);
  });

  it('lists the pairs in their order', () => {
    const wars = [war('ITA', 'FRA'), war('DEU', 'FRA'), war('CHE', 'FRA')];

    expect(settled([], wars).map(({ sides }) => sides.join())).toEqual([
      'CHE,DEU',
      'CHE,FRA',
      'CHE,ITA',
      'DEU,FRA',
      'DEU,ITA',
      'FRA,ITA',
    ]);
  });
});
