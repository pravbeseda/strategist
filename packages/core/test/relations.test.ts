import { describe, expect, it } from 'vitest';

import { sidesOf } from '../src/game.ts';
import {
  CAPTURE_GRIEVANCE,
  declarationChance,
  FRIENDLY_RELATIONS,
  RELATIONS_HEALING,
  RELATIONS_LIMIT,
  relationsAfter,
  relationsBetween,
  relationsLevel,
  SHARED_ENEMY_GAIN,
  WAR_GRIEVANCE,
} from '../src/index.ts';
import type { CountryId, Relation, War } from '../src/index.ts';

const pair = (one: CountryId, other: CountryId, value: number): Relation => ({
  sides: sidesOf(one, other),
  value,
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

/** France, the player's, among four countries that each hold a region. */
const held = {
  country: 'FRA',
  ownership: { alsace: 'FRA', baden: 'DEU', basel: 'CHE', tyrol: 'AUT', savoy: 'ITA' },
};
const quiet = { battles: [], declarations: [] };

/** The relations a quiet turn of `wars` leaves `relations`. */
const settled = (relations: Relation[], wars: War[] = []): Relation[] =>
  relationsAfter({ relations, wars }, quiet, { ...held, wars });

describe('relationsBetween', () => {
  it('gives 0 for a pair nothing has moved', () => {
    expect(relationsBetween({ relations: [] }, 'FRA', 'DEU')).toBe(0);
    expect(relationsBetween({ relations: [pair('CHE', 'DEU', 7)] }, 'FRA', 'DEU')).toBe(0);
  });

  it('gives the value of a pair, whichever country is named first', () => {
    const state = { relations: [pair('DEU', 'FRA', -45)] };

    expect(relationsBetween(state, 'FRA', 'DEU')).toBe(-45);
    expect(relationsBetween(state, 'DEU', 'FRA')).toBe(-45);
  });
});

describe('relationsLevel', () => {
  it.each([
    [-RELATIONS_LIMIT, 'hostile'],
    [-FRIENDLY_RELATIONS, 'hostile'],
    [-FRIENDLY_RELATIONS + 1, 'strained'],
    [-10, 'strained'],
    [-9, 'neutral'],
    [0, 'neutral'],
    [9, 'neutral'],
    [10, 'warm'],
    [FRIENDLY_RELATIONS - 1, 'warm'],
    [FRIENDLY_RELATIONS, 'friendly'],
    [RELATIONS_LIMIT, 'friendly'],
  ])('calls %i %s', (value, level) => {
    expect(relationsLevel(value)).toBe(level);
  });
});

describe('declarationChance', () => {
  it('gives the base at relations of 0', () => {
    expect(declarationChance(0.2, 0)).toBe(0.2);
  });

  it.each([
    [-RELATIONS_LIMIT, 2],
    [-60, 1.6],
    [-1, 1.01],
    [1, 0.98],
    [FRIENDLY_RELATIONS / 2, 0.5],
    [FRIENDLY_RELATIONS - 1, 0.02],
  ])('at relations of %i gives %f times the base', (relations, times) => {
    expect(declarationChance(0.2, relations)).toBeCloseTo(0.2 * times, 12);
    expect(declarationChance(0.05, relations)).toBeCloseTo(0.05 * times, 12);
  });

  it.each([FRIENDLY_RELATIONS, FRIENDLY_RELATIONS + 1, RELATIONS_LIMIT])(
    'gives no chance at relations of %i',
    (relations) => {
      expect(declarationChance(0.2, relations)).toBe(0);
    },
  );
});

describe('relationsAfter', () => {
  it('leaves countries that never met without relations', () => {
    expect(settled([])).toEqual([]);
  });

  it('takes WAR_GRIEVANCE for a war a battle started, once however many battles it had', () => {
    const wars = [war('DEU', 'FRA')];

    const relations = relationsAfter(
      { relations: [], wars: [] },
      { battles: [battle('FRA', 'DEU'), battle('FRA', 'DEU')], declarations: [] },
      { ...held, wars },
    );

    expect(relations).toEqual([pair('DEU', 'FRA', -WAR_GRIEVANCE)]);
  });

  it('takes WAR_GRIEVANCE for a war declared', () => {
    const relations = relationsAfter(
      { relations: [pair('CHE', 'DEU', 10)], wars: [] },
      { battles: [], declarations: [{ country: 'DEU', enemy: 'CHE' }] },
      { ...held, wars: [war('CHE', 'DEU')] },
    );

    expect(relations).toEqual([pair('CHE', 'DEU', 10 - WAR_GRIEVANCE)]);
  });

  it('takes CAPTURE_GRIEVANCE for each region taken, whoever of the two took it, and nothing for an attack repelled', () => {
    const wars = [war('DEU', 'FRA')];

    const relations = relationsAfter(
      { relations: [pair('DEU', 'FRA', -40)], wars },
      {
        battles: [battle('FRA', 'DEU', true), battle('DEU', 'FRA', true), battle('DEU', 'FRA')],
        declarations: [],
      },
      { ...held, wars },
    );

    expect(relations).toEqual([pair('DEU', 'FRA', -40 - 2 * CAPTURE_GRIEVANCE)]);
  });

  it('takes both from a war that starts with a region taken', () => {
    const relations = relationsAfter(
      { relations: [], wars: [] },
      { battles: [battle('FRA', 'DEU', true)], declarations: [] },
      { ...held, wars: [war('DEU', 'FRA')] },
    );

    expect(relations).toEqual([pair('DEU', 'FRA', -WAR_GRIEVANCE - CAPTURE_GRIEVANCE)]);
  });

  it('keeps the relations of a pair at war as the turn ends', () => {
    const relations = [pair('CHE', 'ITA', 12), pair('DEU', 'FRA', -40)];

    expect(settled(relations, [war('DEU', 'FRA'), war('CHE', 'ITA')])).toEqual(relations);
  });

  it('adds SHARED_ENEMY_GAIN to two countries at peace that are at war with one same country', () => {
    const wars = [war('DEU', 'FRA'), war('CHE', 'DEU')];

    expect(settled([], wars)).toEqual([pair('CHE', 'FRA', SHARED_ENEMY_GAIN)]);
    expect(settled([pair('CHE', 'FRA', -60)], wars)).toEqual([
      pair('CHE', 'FRA', -60 + SHARED_ENEMY_GAIN),
    ]);
  });

  it('adds it once to a pair with two shared enemies', () => {
    const wars = [war('DEU', 'FRA'), war('CHE', 'DEU'), war('AUT', 'FRA'), war('AUT', 'CHE')];

    expect(relationsBetween({ relations: settled([], wars) }, 'CHE', 'FRA')).toBe(
      SHARED_ENEMY_GAIN,
    );
  });

  it('adds nothing to two countries at war with each other, whatever enemy they share', () => {
    const wars = [war('DEU', 'FRA'), war('CHE', 'DEU'), war('CHE', 'FRA')];

    expect(settled([], wars)).toEqual([]);
  });

  it('moves any other pair at peace RELATIONS_HEALING towards 0, from either side', () => {
    expect(settled([pair('DEU', 'FRA', -40), pair('CHE', 'ITA', 12)])).toEqual([
      pair('CHE', 'ITA', 12 - RELATIONS_HEALING),
      pair('DEU', 'FRA', -40 + RELATIONS_HEALING),
    ]);
  });

  it('drops a pair healed to 0', () => {
    expect(settled([pair('DEU', 'FRA', -RELATIONS_HEALING), pair('CHE', 'ITA', 1)])).toEqual([]);
  });

  it('heals a pair from the turn its war ends', () => {
    const relations = relationsAfter(
      { relations: [pair('CHE', 'DEU', -50)], wars: [war('CHE', 'DEU')] },
      quiet,
      { ...held, wars: [] },
    );

    expect(relations).toEqual([pair('CHE', 'DEU', -50 + RELATIONS_HEALING)]);
  });

  it('keeps a value within RELATIONS_LIMIT either way', () => {
    const wars = [war('DEU', 'FRA'), war('CHE', 'DEU')];
    const worst = relationsAfter(
      { relations: [pair('AUT', 'ITA', -RELATIONS_LIMIT + 1)], wars: [war('AUT', 'ITA')] },
      { battles: [battle('AUT', 'ITA', true)], declarations: [] },
      { ...held, wars: [war('AUT', 'ITA')] },
    );

    expect(worst).toEqual([pair('AUT', 'ITA', -RELATIONS_LIMIT)]);
    expect(settled([pair('CHE', 'FRA', RELATIONS_LIMIT - 1)], wars)).toEqual([
      pair('CHE', 'FRA', RELATIONS_LIMIT),
    ]);
  });

  it("drops the pairs of a country that holds no region, and keeps the player's", () => {
    // France holds no region; each war has its own two countries, so none shares an enemy.
    const relations = [pair('CHE', 'ITA', 20), pair('DEU', 'FRA', -40)];
    const wars = [war('CHE', 'ITA'), war('DEU', 'FRA')];
    const fallen = (country: CountryId) => ({
      country,
      ownership: { alsace: 'DEU', baden: 'DEU', basel: 'CHE', savoy: 'ITA' },
      wars,
    });

    expect(relationsAfter({ relations, wars }, quiet, fallen('ITA'))).toEqual([
      pair('CHE', 'ITA', 20),
    ]);
    expect(relationsAfter({ relations, wars }, quiet, fallen('FRA'))).toEqual(relations);
  });

  it('lists the pairs in their order', () => {
    const wars = [war('ITA', 'FRA'), war('DEU', 'FRA'), war('CHE', 'FRA')];

    expect(settled([], wars).map(({ sides }) => sides.join())).toEqual([
      'CHE,DEU',
      'CHE,ITA',
      'DEU,ITA',
    ]);
  });
});
