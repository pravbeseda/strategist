import { loadWorld } from '@strategist/core';
import { describe, expect, it } from 'vitest';

import { countryColours } from './country-colours';

const BLUE = '#7fa8d1';
const YELLOW = '#c9a227';
/** Blue a quarter darker, 45 % darker and 65 % darker. */
const SECOND = '#5f7e9d';
const THIRD = '#465c73';
const FOURTH = '#2c3b49';

const names = (name: string) => ({ en: name, ru: name });

/**
 * France, Austria, Bohemia and Switzerland share a colour: France starts with two regions and the
 * others with one each. Normandy and Tyrol are neighbours across a sea crossing only.
 */
const world = loadWorld(
  {
    regions: ['brittany', 'normandy', 'bavaria', 'tyrol', 'bohemia', 'grisons'].map((id) => ({
      id,
      names: names(id),
    })),
    neighbours: {
      brittany: ['normandy'],
      normandy: ['brittany', 'bavaria', 'tyrol'],
      bavaria: ['normandy', 'tyrol'],
      tyrol: ['bavaria', 'normandy'],
      bohemia: [],
      grisons: [],
    },
  },
  {
    countries: [
      { id: 'FRA', names: names('France'), color: BLUE },
      { id: 'DEU', names: names('Germany'), color: YELLOW },
      { id: 'AUT', names: names('Austria'), color: BLUE },
      { id: 'CZE', names: names('Bohemia'), color: BLUE },
      { id: 'CHE', names: names('Switzerland'), color: BLUE },
    ],
    ownership: {
      brittany: 'FRA',
      normandy: 'FRA',
      bavaria: 'DEU',
      tyrol: 'AUT',
      bohemia: 'CZE',
      grisons: 'CHE',
    },
    population: { brittany: 1, normandy: 1, bavaria: 1, tyrol: 1, bohemia: 1, grisons: 1 },
    army: { brittany: 0, normandy: 0, bavaria: 0, tyrol: 0, bohemia: 0, grisons: 0 },
  },
);

/** The land borders of a map where each pair of regions given shares one. */
function borders(...pairs: [string, string][]): Map<string, string[]> {
  const sharing = new Map<string, string[]>();
  for (const [a, b] of pairs) {
    sharing.set(a, [...(sharing.get(a) ?? []), b]);
    sharing.set(b, [...(sharing.get(b) ?? []), a]);
  }
  return sharing;
}

const row = borders(['brittany', 'normandy'], ['normandy', 'bavaria'], ['bavaria', 'tyrol']);
const triangle: [string, string][] = [
  ['normandy', 'tyrol'],
  ['tyrol', 'bohemia'],
  ['bohemia', 'normandy'],
];
const owners = (changed: Record<string, string>) =>
  new Map([...world.ownership, ...Object.entries(changed)]);
const coloursOf = (colours: ReadonlyMap<string, string>, ...countries: string[]) =>
  countries.map((country) => colours.get(country));

describe('countryColours', () => {
  it('leaves every country its colour while no two of one colour share a border', () => {
    const colours = countryColours(world, world.ownership, row, undefined);

    expect(coloursOf(colours, 'FRA', 'DEU', 'AUT', 'CZE', 'CHE')).toEqual([
      BLUE,
      YELLOW,
      BLUE,
      BLUE,
      BLUE,
    ]);
  });

  it('darkens by a quarter the one of two neighbours of a colour that started smaller', () => {
    const colours = countryColours(world, owners({ bavaria: 'FRA' }), row, undefined);

    expect(coloursOf(colours, 'FRA', 'AUT')).toEqual([BLUE, SECOND]);
  });

  it('goes by the regions at the start, whatever the countries hold now', () => {
    const grown = owners({ normandy: 'AUT', bavaria: 'AUT' });

    expect(coloursOf(countryColours(world, grown, row, undefined), 'FRA', 'AUT')).toEqual([
      BLUE,
      SECOND,
    ]);
  });

  it("keeps the colour of the player's country, and darkens its neighbour instead", () => {
    const colours = countryColours(world, owners({ bavaria: 'FRA' }), row, 'AUT');

    expect(coloursOf(colours, 'FRA', 'AUT')).toEqual([SECOND, BLUE]);
  });

  it('tells three neighbours of one colour apart, and a fourth', () => {
    const three = borders(...triangle);
    const four = borders(
      ...triangle,
      ['grisons', 'normandy'],
      ['grisons', 'tyrol'],
      ['grisons', 'bohemia'],
    );

    expect(
      coloursOf(countryColours(world, world.ownership, three, undefined), 'FRA', 'AUT', 'CZE'),
    ).toEqual([BLUE, SECOND, THIRD]);
    expect(
      coloursOf(
        countryColours(world, world.ownership, four, undefined),
        'FRA',
        'AUT',
        'CHE',
        'CZE',
      ),
    ).toEqual([BLUE, SECOND, THIRD, FOURTH]);
  });

  it('leaves its colour to a country whose neighbours of that colour are all darker', () => {
    const chain = borders(['normandy', 'tyrol'], ['tyrol', 'bohemia']);

    expect(
      coloursOf(countryColours(world, world.ownership, chain, undefined), 'FRA', 'AUT', 'CZE'),
    ).toEqual([BLUE, SECOND, BLUE]);
  });

  it('takes a sea crossing for no border', () => {
    expect(world.neighbours.get('normandy')?.has('tyrol')).toBe(true);

    expect(coloursOf(countryColours(world, world.ownership, row, undefined), 'AUT')).toEqual([
      BLUE,
    ]);
  });
});
