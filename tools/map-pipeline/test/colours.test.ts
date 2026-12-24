import { describe, expect, it } from 'vitest';

import {
  arcLengths,
  colourCountries,
  countryNeighbours,
  regionNeighbours,
} from '../src/colours.ts';

describe('arcLengths', () => {
  it('gives the kilometres of each arc from its steps on the grid of the topology', () => {
    const lengths = arcLengths({
      transform: { scale: [100, 50] },
      arcs: [
        [
          [900, 900],
          [30, 80],
          [0, -20],
        ],
        [
          [1, 1],
          [0, 0],
        ],
      ],
    });

    expect(lengths).toEqual([6, 0]);
  });
});

describe('regionNeighbours', () => {
  const regions = [
    { id: 'a', type: 'Polygon', arcs: [[0, 1]] },
    { id: 'b', type: 'MultiPolygon', arcs: [[[~1, 2]], [[4]]] },
    { id: 'c', type: 'Polygon', arcs: [[3]] },
  ] as const;

  it('links regions that share an arc, in either direction, by its length', () => {
    const neighbours = regionNeighbours(regions, [70, 120, 40, 30, 10]);

    expect(neighbours.get('a')).toEqual(new Map([['b', 120]]));
    expect(neighbours.get('b')).toEqual(new Map([['a', 120]]));
    expect(neighbours.get('c')).toEqual(new Map());
  });

  it('adds up the arcs two regions share, in whole kilometres and at least one', () => {
    const split = [
      { id: 'a', type: 'Polygon', arcs: [[0, 1, 2]] },
      { id: 'b', type: 'Polygon', arcs: [[~1, ~0]] },
      { id: 'c', type: 'Polygon', arcs: [[~2, 3]] },
    ] as const;

    expect(regionNeighbours(split, [10.3, 20.4, 0.1, 50]).get('a')).toEqual(
      new Map([
        ['b', 31],
        ['c', 1],
      ]),
    );
  });
});

describe('countryNeighbours', () => {
  it('lifts region neighbours to the countries that own them, without self-links', () => {
    const regions = new Map([
      ['brittany', new Map([['normandy', 100]])],
      [
        'normandy',
        new Map([
          ['brittany', 100],
          ['flanders', 100],
        ]),
      ],
      ['flanders', new Map([['normandy', 100]])],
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
