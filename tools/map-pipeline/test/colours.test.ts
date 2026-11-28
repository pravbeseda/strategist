import { describe, expect, it } from 'vitest';

import { colourCountries, countryNeighbours, regionNeighbours } from '../src/colours.ts';

describe('regionNeighbours', () => {
  it('links regions that share an arc, in either direction', () => {
    const neighbours = regionNeighbours([
      { id: 'a', type: 'Polygon', arcs: [[0, 1]] },
      { id: 'b', type: 'MultiPolygon', arcs: [[[~1, 2]], [[4]]] },
      { id: 'c', type: 'Polygon', arcs: [[3]] },
    ]);

    expect(neighbours.get('a')).toEqual(new Set(['b']));
    expect(neighbours.get('b')).toEqual(new Set(['a']));
    expect(neighbours.get('c')).toEqual(new Set());
  });
});

describe('countryNeighbours', () => {
  it('lifts region neighbours to the countries that own them, without self-links', () => {
    const regions = new Map([
      ['brittany', new Set(['normandy'])],
      ['normandy', new Set(['brittany', 'flanders'])],
      ['flanders', new Set(['normandy'])],
    ]);
    const ownership = { brittany: 'FRA', normandy: 'FRA', flanders: 'BEL' };

    expect(countryNeighbours(regions, ownership)).toEqual(
      new Map([
        ['FRA', new Set(['BEL'])],
        ['BEL', new Set(['FRA'])],
      ]),
    );
  });
});

describe('colourCountries', () => {
  // A, B and C border each other; D borders A only.
  const neighbours = new Map([
    ['A', new Set(['B', 'C', 'D'])],
    ['B', new Set(['A', 'C'])],
    ['C', new Set(['A', 'B'])],
    ['D', new Set(['A'])],
  ]);

  it('never gives neighbours the same colour', () => {
    const { colours, issues } = colourCountries(['A', 'B', 'C', 'D', 'E'], neighbours, [
      '#111111',
      '#222222',
      '#333333',
    ]);

    expect(issues).toEqual([]);
    for (const [country, others] of neighbours) {
      for (const other of others) expect(colours[country]).not.toBe(colours[other]);
    }
    expect(colours.E).toBe('#111111');
  });

  it('spreads the palette evenly instead of reusing its first colours', () => {
    const isolated = new Map<string, Set<string>>();

    const { colours } = colourCountries(['P', 'Q', 'R'], isolated, [
      '#111111',
      '#222222',
      '#333333',
    ]);

    expect(new Set(Object.values(colours)).size).toBe(3);
  });

  it('reports a country the palette cannot colour', () => {
    expect(
      colourCountries(['A', 'B', 'C', 'D'], neighbours, ['#111111', '#222222']).issues,
    ).toEqual(['country C: the 2-colour palette runs out']);
  });
});
