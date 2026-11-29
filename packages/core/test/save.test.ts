import { describe, expect, it } from 'vitest';

import { endTurn, fromSave, loadWorld, newGame, SAVE_VERSION, toSave } from '../src/index.ts';

const world = loadWorld(
  {
    regions: [
      { id: 'brittany', names: { en: 'Brittany', ru: 'Бретань' } },
      { id: 'bavaria', names: { en: 'Bavaria', ru: 'Бавария' } },
    ],
    neighbours: { brittany: ['bavaria'], bavaria: ['brittany'] },
  },
  {
    countries: [
      { id: 'FRA', names: { en: 'France', ru: 'Франция' }, color: '#3a6ea5' },
      { id: 'DEU', names: { en: 'Germany', ru: 'Германия' }, color: '#c9a227' },
    ],
    ownership: { brittany: 'FRA', bavaria: 'DEU' },
    population: { brittany: 3_400_000, bavaria: 13_100_000 },
    army: { brittany: 13_600, bavaria: 52_400 },
  },
);

const save = {
  version: SAVE_VERSION,
  turn: 3,
  country: 'FRA',
  population: { brittany: 3.5e6, bavaria: 1.3e7 },
};

describe('toSave and fromSave', () => {
  it('round-trip a game through JSON', () => {
    const state = endTurn(endTurn(newGame(world, 'DEU')));

    const stored: unknown = JSON.parse(JSON.stringify(toSave(state)));

    expect(fromSave(world, stored)).toEqual(state);
  });

  it.each([
    ['another version', { ...save, version: SAVE_VERSION + 1 }],
    ['a missing region', { ...save, population: { brittany: 3.5e6 } }],
    ['an extra region', { ...save, population: { ...save.population, atlantis: 1 } }],
    ['a negative population', { ...save, population: { ...save.population, bavaria: -1 } }],
    [
      'a population that is not a number',
      { ...save, population: { ...save.population, bavaria: null } },
    ],
    ['turn 0', { ...save, turn: 0 }],
    ['a turn past the safe integers', { ...save, turn: Number.MAX_SAFE_INTEGER + 1 }],
    [
      'a population past the safe integers',
      { ...save, population: { ...save.population, bavaria: Number.MAX_VALUE } },
    ],
    ['a fractional turn', { ...save, turn: 1.5 }],
    ['no population', { version: SAVE_VERSION, turn: 3, country: 'FRA' }],
    ['no country', { version: SAVE_VERSION, turn: 3, population: save.population }],
    ['a country not in the scenario', { ...save, country: 'ATL' }],
    ['a country that is not a string', { ...save, country: 7 }],
    ['not an object', 'turn 3'],
    ['nothing', null],
  ])('reject a save with %s', (_, saved) => {
    expect(fromSave(world, saved)).toBeUndefined();
  });
});
