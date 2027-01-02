import { describe, expect, it } from 'vitest';

import { sidesOf } from '../src/game.ts';
import {
  conquestCost,
  newGame,
  REPUTATION_CONQUEST_COST,
  REPUTATION_HEALING,
  REPUTATION_LIMIT,
  REPUTATION_WAR_COST,
  withReputations,
} from '../src/index.ts';
import type { CountryId, CountryState, GameState, RegionId, War } from '../src/index.ts';
import { funds, rhine as world } from './worlds.ts';

const start = newGame(world, 'FRA', 7);

/** The countries of the Rhine, each with the reputation given, or 0. */
const reputed = (
  reputations: Readonly<Record<CountryId, number>> = {},
): Record<CountryId, CountryState> =>
  Object.fromEntries(
    ['FRA', 'DEU', 'CHE'].map((country) => [
      country,
      { ...funds(1_000), reputation: reputations[country] ?? 0 },
    ]),
  );
const war = (one: CountryId, other: CountryId): War => ({
  sides: sidesOf(one, other),
  calmSince: 2,
});
const battle = (region: RegionId, attacker: CountryId, defender: CountryId, captured = false) => ({
  region,
  attacker,
  defender,
  captured,
});
const quiet = { battles: [], declarations: [] };

/** The reputations a turn leaves, by country; each region of its first owner's nation unless given. */
const after = (
  countries: Record<CountryId, CountryState>,
  wars: War[],
  turn: Parameters<typeof withReputations>[2],
  attitudes: GameState['attitudes'] = start.attitudes,
): Record<CountryId, number> =>
  Object.fromEntries(
    Object.entries(withReputations(countries, { ...start, wars, attitudes }, turn, world)).map(
      ([country, { reputation }]) => [country, reputation],
    ),
  );

describe('conquestCost', () => {
  it('is REPUTATION_CONQUEST_COST, and nothing where the people like the captor best or it held first', () => {
    const state = { attitudes: { ...start.attitudes, baden: { DEU: 40, FRA: 50 } } };

    expect(conquestCost(start, world, 'baden', 'FRA')).toBe(REPUTATION_CONQUEST_COST);
    expect(conquestCost(start, world, 'alsace', 'FRA')).toBe(0);
    expect(conquestCost(state, world, 'baden', 'FRA')).toBe(0);
    expect(conquestCost(state, world, 'baden', 'DEU')).toBe(0);
    expect(conquestCost(state, world, 'baden', 'CHE')).toBe(REPUTATION_CONQUEST_COST);
  });
});

describe('withReputations', () => {
  it('leaves a clean reputation clean through a quiet turn, and every other value as it was', () => {
    const countries = reputed();

    expect(withReputations(countries, { ...start, wars: [] }, quiet, world)).toEqual(countries);
  });

  it('takes REPUTATION_WAR_COST from a country that declares war, and nothing from its target', () => {
    const turn = { battles: [], declarations: [{ country: 'DEU', enemy: 'CHE' }] };

    expect(after(reputed(), [], turn)).toEqual({ FRA: 0, DEU: -REPUTATION_WAR_COST, CHE: 0 });
  });

  it('takes it from whoever attacks a country at peace with it, once however many battles follow', () => {
    // Germany answers within the turn: the war is France's all the same.
    const turn = {
      battles: [
        battle('baden', 'FRA', 'DEU'),
        battle('saarland', 'FRA', 'DEU'),
        battle('alsace', 'DEU', 'FRA'),
      ],
      declarations: [],
    };

    expect(after(reputed(), [], turn)).toEqual({ FRA: -REPUTATION_WAR_COST, DEU: 0, CHE: 0 });
  });

  it('takes nothing for a battle of a war that stood as the turn began', () => {
    const turn = { battles: [battle('baden', 'FRA', 'DEU')], declarations: [] };

    expect(after(reputed(), [war('DEU', 'FRA')], turn)).toEqual({ FRA: 0, DEU: 0, CHE: 0 });
  });

  it('takes REPUTATION_CONQUEST_COST from the captor of each region of another nation', () => {
    const turn = {
      battles: [battle('baden', 'FRA', 'DEU', true), battle('saarland', 'FRA', 'DEU', true)],
      declarations: [],
    };

    expect(after(reputed(), [war('DEU', 'FRA')], turn)).toEqual({
      FRA: -2 * REPUTATION_CONQUEST_COST,
      DEU: 0,
      CHE: 0,
    });
  });

  it('takes nothing from a country that takes its own land, and mends nothing in that turn', () => {
    // Alsace likes France best, Saarland Germany, and Basel France by its culture.
    const turn = {
      battles: [
        battle('alsace', 'FRA', 'DEU', true),
        battle('saarland', 'DEU', 'FRA', true),
        battle('basel', 'FRA', 'CHE', true),
      ],
      declarations: [],
    };

    const wars = [war('DEU', 'FRA'), war('CHE', 'FRA')];
    const attitudes = { ...start.attitudes, basel: { CHE: 40, FRA: 50 } };

    expect(after(reputed({ FRA: -40, CHE: -40 }), wars, turn, attitudes)).toEqual({
      FRA: -40,
      DEU: 0,
      CHE: -40 + REPUTATION_HEALING,
    });
  });

  it('takes nothing from a first owner that liberates a region that likes another country best', () => {
    const turn = { battles: [battle('alsace', 'FRA', 'DEU', true)], declarations: [] };
    const attitudes = { ...start.attitudes, alsace: { FRA: 40, DEU: 50 } };

    expect(after(reputed(), [war('DEU', 'FRA')], turn, attitudes).FRA).toBe(0);
  });

  it('takes both from a country that starts a war with a region conquered', () => {
    const turn = { battles: [battle('basel', 'FRA', 'CHE', true)], declarations: [] };

    expect(after(reputed(), [], turn).FRA).toBe(-REPUTATION_WAR_COST - REPUTATION_CONQUEST_COST);
  });

  it('mends REPUTATION_HEALING in a turn without a war started or a region conquered, and stops at 0', () => {
    const countries = reputed({ FRA: -40, DEU: -REPUTATION_HEALING });

    expect(after(countries, [war('DEU', 'FRA')], quiet)).toEqual({
      FRA: -40 + REPUTATION_HEALING,
      DEU: 0,
      CHE: 0,
    });
  });

  it('mends nothing in a turn that cost a reputation, and mends that of the country attacked', () => {
    const countries = reputed({ DEU: -40, CHE: -40 });
    const turn = { battles: [], declarations: [{ country: 'DEU', enemy: 'CHE' }] };

    expect(after(countries, [], turn)).toEqual({
      FRA: 0,
      DEU: -40 - REPUTATION_WAR_COST,
      CHE: -40 + REPUTATION_HEALING,
    });
  });

  it('keeps a reputation from falling below the worst', () => {
    const countries = reputed({ FRA: -REPUTATION_LIMIT + 1 });
    const turn = { battles: [battle('basel', 'FRA', 'CHE', true)], declarations: [] };

    expect(after(countries, [], turn).FRA).toBe(-REPUTATION_LIMIT);
  });
});
