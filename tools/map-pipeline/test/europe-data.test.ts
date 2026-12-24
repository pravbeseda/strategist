import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { loadWorld, taxPerPerson } from '@strategist/core';
import type { MapData } from '@strategist/core';
import { describe, expect, it } from 'vitest';

import { ARMY_SHARE } from '../maps/europe/army.ts';
import { CROSSING_LENGTH } from '../src/crossings.ts';

// Contract tests on the committed output of `pnpm --filter @strategist/map-pipeline build`; no network.
const DATA = join(import.meta.dirname, '..', '..', '..', 'data');
const readJson = async (...path: string[]): Promise<unknown> =>
  JSON.parse(await readFile(join(DATA, ...path), 'utf8'));

interface Topology {
  readonly objects: Readonly<
    Record<string, { readonly geometries: readonly { readonly id?: unknown }[] }>
  >;
}

describe('the committed Europe map and modern scenario', () => {
  it('load into a valid world', async () => {
    const world = loadWorld(
      await readJson('maps', 'europe', 'map.json'),
      await readJson('scenarios', 'europe-modern', 'scenario.json'),
    );

    expect(world.regions.size).toBeGreaterThan(0);
  });

  it('give every region a positive whole population', async () => {
    const world = loadWorld(
      await readJson('maps', 'europe', 'map.json'),
      await readJson('scenarios', 'europe-modern', 'scenario.json'),
    );

    const odd = [...world.population].filter(
      ([, people]) => !Number.isInteger(people) || people <= 0,
    );
    expect(odd).toEqual([]);
  });

  it("give every region an army of its population's share, rounded", async () => {
    const world = loadWorld(
      await readJson('maps', 'europe', 'map.json'),
      await readJson('scenarios', 'europe-modern', 'scenario.json'),
    );

    const odd = [...world.population].filter(
      ([region, people]) => world.army.get(region) !== Math.round(people * ARMY_SHARE),
    );
    expect(odd).toEqual([]);
  });

  it('give the world taxes of a coin a person at the start, by the welfare of its countries', async () => {
    const world = loadWorld(
      await readJson('maps', 'europe', 'map.json'),
      await readJson('scenarios', 'europe-modern', 'scenario.json'),
    );

    let people = 0;
    let taxes = 0;
    for (const [region, count] of world.population) {
      people += count;
      const country = world.ownership.get(region) ?? '';
      taxes += count * taxPerPerson(world.welfare.get(country) ?? 0);
    }
    expect(Math.abs(taxes / people - 1)).toBeLessThan(0.01);
  });

  it('link regions across land borders and sea crossings', async () => {
    const world = loadWorld(
      await readJson('maps', 'europe', 'map.json'),
      await readJson('scenarios', 'europe-modern', 'scenario.json'),
    );

    expect(world.neighbours.get('bohemia')).toContain('moravia');
    expect(world.neighbours.get('bohemia')).toContain('bavaria');
    expect(world.neighbours.get('sicily')).toEqual(new Set(['calabria']));
  });

  it('give the length of every border, that of a crossing the same for all', async () => {
    const { neighbours } = (await readJson('maps', 'europe', 'map.json')) as MapData;

    expect(neighbours.sicily).toEqual({ calabria: CROSSING_LENGTH });
    const lengths = Object.values(neighbours).flatMap((borders) => Object.values(borders));
    expect(lengths.filter((length) => !Number.isInteger(length) || length < 1)).toEqual([]);
  });

  it('let every region reach every other', async () => {
    const world = loadWorld(
      await readJson('maps', 'europe', 'map.json'),
      await readJson('scenarios', 'europe-modern', 'scenario.json'),
    );

    const [first = ''] = world.regions.keys();
    const reached = new Set([first]);
    for (const region of reached) {
      for (const neighbour of world.neighbours.get(region) ?? []) reached.add(neighbour);
    }
    expect([...world.regions.keys()].filter((region) => !reached.has(region))).toEqual([]);
  });

  it('name no region by the whole name of another, nor as the proper part of a land', async () => {
    const world = loadWorld(
      await readJson('maps', 'europe', 'map.json'),
      await readJson('scenarios', 'europe-modern', 'scenario.json'),
    );
    // A Russian intercardinal point is one word: Юго-Восточная Англия does not name Восточная Англия.
    const wordsOf = (name: string): string[] =>
      name.toLowerCase().match(/(?:северо|юго)-\p{L}+|\p{L}+/gu) ?? [];

    const odd = (['en', 'ru'] as const).flatMap((language) => {
      const names = [...world.regions.values()].map(({ names }) => names[language]);
      const nested = names.flatMap((name) =>
        names
          .filter((other) => other !== name)
          .filter((other) => wordsOf(name).every((word) => wordsOf(other).includes(word)))
          .map((other) => `${name} < ${other}`),
      );
      return [
        ...nested,
        ...names.filter((name, index) => names.indexOf(name) !== index),
        ...names.filter((name) => /\bproper\b|собственно/i.test(name)),
      ];
    });
    // Two states of Germany, neither a part of the other.
    expect(odd).toEqual(['Saxony < Lower Saxony', 'Саксония < Нижняя Саксония']);
  });

  it('have exactly one geometry for every region, keyed by region id', async () => {
    const world = loadWorld(
      await readJson('maps', 'europe', 'map.json'),
      await readJson('scenarios', 'europe-modern', 'scenario.json'),
    );
    const topology = (await readJson('maps', 'europe', 'geometry.topo.json')) as Topology;

    const ids = (topology.objects.regions?.geometries ?? []).map((geometry) => geometry.id);
    expect([...ids].sort()).toEqual([...world.regions.keys()].sort());
  });

  it("hold every country's flag, and only those, beside the flags' license", async () => {
    const world = loadWorld(
      await readJson('maps', 'europe', 'map.json'),
      await readJson('scenarios', 'europe-modern', 'scenario.json'),
    );
    const flags = join(DATA, 'scenarios', 'europe-modern', 'flags');

    expect((await readdir(flags)).sort()).toEqual(
      [...[...world.countries.keys()].map((id) => `${id}.svg`), 'LICENSE.md'].sort(),
    );
    for (const id of world.countries.keys()) {
      expect(await readFile(join(flags, `${id}.svg`), 'utf8')).toMatch(/^<svg /);
    }
    expect(await readFile(join(flags, 'LICENSE.md'), 'utf8')).toContain('HatScripts');
  });
});
