import { describe, expect, expectTypeOf, it } from 'vitest';

import { loadWorld, SUPPORTED_LOCALES, WorldValidationError } from '../src/index.ts';
import type { MapData, Region, Scenario } from '../src/index.ts';
import { france } from './worlds.ts';

const map: MapData = {
  regions: [
    { id: 'brittany', names: { en: 'Brittany', ru: 'Бретань' } },
    { id: 'bavaria', names: { en: 'Bavaria', ru: 'Бавария' } },
  ],
  neighbours: { brittany: { bavaria: 100 }, bavaria: { brittany: 100 } },
};

const scenario: Scenario = {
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
  ],
  welfare: { FRA: 63, DEU: 63 },
  ownership: { brittany: 'FRA', bavaria: 'DEU' },
  population: { brittany: 3_400_000, bavaria: 13_100_000 },
  army: { brittany: 13_600, bavaria: 52_400 },
};

function issuesOf(mapInput: unknown, scenarioInput: unknown): readonly string[] {
  try {
    loadWorld(mapInput, scenarioInput);
  } catch (error) {
    if (error instanceof WorldValidationError) return error.issues;
    throw error;
  }
  throw new Error('expected loadWorld to reject the input');
}

describe('loadWorld', () => {
  it('builds a world from a valid map and scenario', () => {
    const world = loadWorld(map, scenario);

    expect(world.regions.get('brittany')?.names.ru).toBe('Бретань');
    expect(world.countries.get('DEU')?.color).toBe('#c9a227');
    expect(world.countries.get('DEU')?.nation.ru).toBe('немцы');
    expect(world.ownership.get('bavaria')).toBe('DEU');
    expect(world.population.get('bavaria')).toBe(13_100_000);
    expect(world.army.get('bavaria')).toBe(52_400);
    expect(world.welfare.get('DEU')).toBe(63);
    expect(world.neighbours.get('bavaria')).toEqual(new Set(['brittany']));
    expect(world.borderShares.get('bavaria')).toEqual(new Map([['brittany', 1]]));
    expect([world.regions.size, world.countries.size, world.ownership.size]).toEqual([2, 2, 2]);
  });

  it('exposes a read-only world', () => {
    const world = loadWorld(map, scenario);

    expectTypeOf(world.regions).toEqualTypeOf<ReadonlyMap<string, Region>>();
  });

  it('rejects duplicate region ids', () => {
    const duplicated = { ...map, regions: [...map.regions, map.regions[0]] };

    expect(issuesOf(duplicated, scenario)).toEqual([
      'map.regions[2].id: duplicate region id "brittany"',
    ]);
  });

  it('rejects duplicate country ids', () => {
    const duplicated = { ...scenario, countries: [...scenario.countries, scenario.countries[1]] };

    expect(issuesOf(map, duplicated)).toEqual([
      'scenario.countries[2].id: duplicate country id "DEU"',
    ]);
  });

  it('rejects a region without an owner', () => {
    const unowned = { ...scenario, ownership: { brittany: 'FRA' } };

    expect(issuesOf(map, unowned)).toEqual(['scenario.ownership: region "bavaria" has no owner']);
  });

  it('rejects ownership of a region that is not on the map', () => {
    const extra = { ...scenario, ownership: { ...scenario.ownership, atlantis: 'FRA' } };

    expect(issuesOf(map, extra)).toEqual(['scenario.ownership.atlantis: region is not on the map']);
  });

  it('rejects an owner that is not a scenario country', () => {
    const foreign = { ...scenario, ownership: { ...scenario.ownership, bavaria: 'AUT' } };

    expect(issuesOf(map, foreign)).toEqual([
      'scenario.ownership.bavaria: owner "AUT" is not a scenario country',
    ]);
  });

  it('rejects a region without a population', () => {
    const missing = { ...scenario, population: { brittany: 3_400_000 } };

    expect(issuesOf(map, missing)).toEqual([
      'scenario.population: region "bavaria" has no population',
    ]);
  });

  it('rejects a population of a region that is not on the map', () => {
    const extra = { ...scenario, population: { ...scenario.population, atlantis: 1 } };

    expect(issuesOf(map, extra)).toEqual([
      'scenario.population.atlantis: region is not on the map',
    ]);
  });

  it('rejects a population that is not a finite non-negative number', () => {
    const population = { brittany: -1, bavaria: Number.POSITIVE_INFINITY };
    const wrong = { ...scenario, population };

    expect(issuesOf(map, wrong)).toEqual([
      'scenario.population.brittany: expected a finite non-negative number, got -1',
      'scenario.population.bavaria: expected a finite non-negative number, got Infinity',
    ]);
    expect(issuesOf(map, { ...scenario, population: { ...population, bavaria: 'many' } })).toEqual([
      'scenario.population.brittany: expected a finite non-negative number, got -1',
      'scenario.population.bavaria: expected a finite non-negative number, got "many"',
    ]);
  });

  it('rejects a region without an army and an army of a region not on the map', () => {
    const misplaced = { ...scenario, army: { brittany: 13_600, atlantis: 1 } };

    expect(issuesOf(map, misplaced)).toEqual([
      'scenario.army.atlantis: region is not on the map',
      'scenario.army: region "bavaria" has no army',
    ]);
  });

  it('rejects an army that is not a whole non-negative number', () => {
    const army = { brittany: -1, bavaria: 0.5 };

    expect(issuesOf(map, { ...scenario, army })).toEqual([
      'scenario.army.brittany: expected a whole non-negative number, got -1',
      'scenario.army.bavaria: expected a whole non-negative number, got 0.5',
    ]);
    expect(issuesOf(map, { ...scenario, army: { ...army, bavaria: '100' } })).toEqual([
      'scenario.army.brittany: expected a whole non-negative number, got -1',
      'scenario.army.bavaria: expected a whole non-negative number, got "100"',
    ]);
  });

  it('rejects a country without a welfare and the welfare of a country not of the scenario', () => {
    expect(issuesOf(map, { ...scenario, welfare: { FRA: 63, AUT: 80 } })).toEqual([
      'scenario.welfare.AUT: country is not of the scenario',
      'scenario.welfare: country "DEU" has no welfare',
    ]);
  });

  it('rejects a welfare that is not a number from 1 to 100', () => {
    expect(loadWorld(map, { ...scenario, welfare: { FRA: 1, DEU: 100 } }).welfare.size).toBe(2);
    expect(issuesOf(map, { ...scenario, welfare: { FRA: 0.5, DEU: 101 } })).toEqual([
      'scenario.welfare.FRA: expected a number from 1 to 100, got 0.5',
      'scenario.welfare.DEU: expected a number from 1 to 100, got 101',
    ]);
    expect(issuesOf(map, { ...scenario, welfare: { FRA: Number.NaN, DEU: '63' } })).toEqual([
      'scenario.welfare.FRA: expected a number from 1 to 100, got NaN',
      'scenario.welfare.DEU: expected a number from 1 to 100, got "63"',
    ]);
  });

  it.each(SUPPORTED_LOCALES)('rejects a name missing in the "%s" locale', (locale) => {
    const [first, second] = map.regions;
    const regions = [{ ...first, names: { ...first?.names, [locale]: '' } }, second];

    expect(issuesOf({ ...map, regions }, scenario)).toEqual([
      `map.regions[0].names.${locale}: expected a non-empty string`,
    ]);
  });

  it('rejects a country without a nation or with a nation unnamed in a locale', () => {
    const [france, germany] = scenario.countries;
    const stateless = { id: france?.id, names: france?.names, color: france?.color };
    const countries = [stateless, { ...germany, nation: { en: 'Germans', ru: '' } }];

    expect(issuesOf(map, { ...scenario, countries })).toEqual([
      'scenario.countries[0].nation: expected an object',
      'scenario.countries[1].nation.ru: expected a non-empty string',
    ]);
  });

  it('rejects malformed ids and colours', () => {
    const badMap = {
      regions: [{ ...map.regions[0], id: 'Brittany' }, map.regions[1]],
      neighbours: { Brittany: { bavaria: 100 }, bavaria: { Brittany: 100 } },
    };
    const badScenario = {
      ...scenario,
      countries: [{ ...scenario.countries[0], id: 'fra', color: 'red' }, scenario.countries[1]],
      ownership: { Brittany: 'fra', bavaria: 'DEU' },
      population: { Brittany: 3_400_000, bavaria: 13_100_000 },
      army: { Brittany: 13_600, bavaria: 52_400 },
      welfare: { fra: 63, DEU: 63 },
    };

    expect(issuesOf(badMap, badScenario)).toEqual([
      'map.regions[0].id: expected a kebab-case slug, got "Brittany"',
      'scenario.countries[0].id: expected an ISO 3166-1 alpha-3 code, got "fra"',
      'scenario.countries[0].color: expected a #rrggbb colour, got "red"',
    ]);
  });

  it('rejects input of the wrong shape', () => {
    expect(issuesOf(null, scenario)).toEqual(['map: expected an object']);
    expect(issuesOf({ ...map, regions: 'all' }, scenario)).toEqual([
      'map.regions: expected an array',
    ]);
    expect(issuesOf({ ...map, neighbours: [] }, scenario)).toEqual([
      'map.neighbours: expected an object',
    ]);
    expect(issuesOf(map, { ...scenario, ownership: [] })).toEqual([
      'scenario.ownership: expected an object',
    ]);
  });

  it('rejects unknown keys', () => {
    const extraKey = { ...map, regions: [{ ...map.regions[0], area: 27208 }, map.regions[1]] };

    expect(issuesOf(extraKey, scenario)).toEqual(['map.regions[0]: unexpected key "area"']);
  });

  it('reports every issue of both inputs at once', () => {
    const regions = [{ ...map.regions[0], names: { en: '', ru: 'Бретань' } }, map.regions[1]];
    const ownership = { ...scenario.ownership, bavaria: 'AUT' };

    expect(issuesOf({ ...map, regions }, { ...scenario, ownership })).toEqual([
      'map.regions[0].names.en: expected a non-empty string',
      'scenario.ownership.bavaria: owner "AUT" is not a scenario country',
    ]);
  });

  it('rejects a region without neighbours and neighbours of a region not on the map', () => {
    const neighbours = { brittany: { bavaria: 100 }, atlantis: {} };

    expect(issuesOf({ ...map, neighbours }, scenario)).toEqual([
      'map.neighbours.atlantis: region is not on the map',
      'map.neighbours: region "bavaria" has no neighbours',
    ]);
  });

  it('gives each neighbour the part it has in the border of a region', () => {
    const { borderShares } = france;

    expect(borderShares.get('normandy')).toEqual(
      new Map([
        ['brittany', 1 / 3],
        ['bavaria', 2 / 3],
      ]),
    );
    expect(borderShares.get('brittany')).toEqual(new Map([['normandy', 1]]));
    expect(borderShares.get('corsica')).toEqual(new Map());
  });

  it('rejects a neighbour that is not on the map, and the region itself', () => {
    const neighbours = {
      brittany: { bavaria: 100, atlantis: 100, brittany: 100 },
      bavaria: { brittany: 100 },
    };

    expect(issuesOf({ ...map, neighbours }, scenario)).toEqual([
      'map.neighbours.brittany: "atlantis" is not a region on the map',
      'map.neighbours.brittany: a region is not its own neighbour',
    ]);
  });

  it('rejects a neighbour that does not list the region back', () => {
    const neighbours = { brittany: { bavaria: 100 }, bavaria: {} };

    expect(issuesOf({ ...map, neighbours }, scenario)).toEqual([
      'map.neighbours.bavaria: "brittany" lists it as a neighbour, but it does not list "brittany"',
    ]);
  });

  it('rejects a border whose length is no positive number, or differs from its other side', () => {
    const between = (brittany: unknown, bavaria: unknown) =>
      issuesOf(
        { ...map, neighbours: { brittany: { bavaria: brittany }, bavaria: { brittany: bavaria } } },
        scenario,
      );

    expect(between(0, 100)).toEqual([
      'map.neighbours.brittany.bavaria: expected a finite positive number, got 0',
    ]);
    expect(between('100', Infinity)).toEqual([
      'map.neighbours.brittany.bavaria: expected a finite positive number, got "100"',
      'map.neighbours.bavaria.brittany: expected a finite positive number, got Infinity',
    ]);
    expect(between(100, 120)).toEqual([
      'map.neighbours.bavaria.brittany: the border is 120 long, but 100 from its other side',
    ]);
  });

  it('rejects a list of neighbours without the lengths of their borders', () => {
    const neighbours = { brittany: ['bavaria'], bavaria: { brittany: 100 } };

    expect(issuesOf({ ...map, neighbours }, scenario)).toEqual([
      'map.neighbours.brittany: expected an object',
    ]);
  });
});
