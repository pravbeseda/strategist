import { describe, expect, it } from 'vitest';

import {
  borderLines,
  classifyBorder,
  decodeRegions,
  dropFrameEdges,
  firstWithRoom,
  frameOf,
  hitTest,
  holdsCorners,
  interiorPoint,
  landNeighbours,
  nearestWithin,
  roomAround,
  viewCentredOn,
} from '../src/geometry.ts';
import type { RegionShape } from '../src/geometry.ts';
import { twoSquares } from './fixture.ts';

describe('decodeRegions', () => {
  it('turns the topology into flat rings in kilometres, with y pointing down', () => {
    const [west] = decodeRegions(twoSquares, 'regions');

    expect(west?.id).toBe('west');
    expect(west?.bbox).toEqual({ minX: -1, minY: -1, maxX: 0, maxY: 0 });
    expect(west?.polygons[0]?.[0]).toEqual([0, 0, 0, -1, -1, -1, -1, 0, 0, 0]);
  });
});

describe('classifyBorder', () => {
  const ownership = new Map([
    ['brittany', 'FRA'],
    ['normandy', 'FRA'],
    ['flanders', 'BEL'],
  ]);

  it('tells coasts, borders inside a country and borders between countries apart', () => {
    expect(classifyBorder('brittany', 'brittany', ownership, [])).toBe('coast');
    expect(classifyBorder('brittany', 'normandy', ownership, [])).toBe('region');
    expect(classifyBorder('normandy', 'flanders', ownership, [])).toBe('country');
  });

  it('gives the border between two countries the kind of their relation, whichever side comes first', () => {
    const war = [{ sides: ['BEL', 'FRA'], kind: 'war' }] as const;

    expect(classifyBorder('normandy', 'flanders', ownership, war)).toBe('war');
    expect(classifyBorder('flanders', 'normandy', ownership, war)).toBe('war');
    expect(classifyBorder('brittany', 'normandy', ownership, war)).toBe('region');
  });

  it('leaves the border of a country with a neighbour outside its relations a country border', () => {
    const war = [{ sides: ['DEU', 'FRA'], kind: 'war' }] as const;

    expect(classifyBorder('normandy', 'flanders', ownership, war)).toBe('country');
  });
});

describe('borderLines', () => {
  it('draws a shared border between two countries as a country border', () => {
    const lines = borderLines(
      twoSquares,
      new Map([
        ['west', 'FRA'],
        ['east', 'BEL'],
      ]),
      [],
    );

    expect(lines.country).toEqual([[0, 0, 0, -1]]);
    expect(lines.region).toEqual([]);
    expect(lines.war).toEqual([]);
    expect(lines.coast).toHaveLength(1);
  });

  it('draws it as a war border while the two countries are at war', () => {
    const lines = borderLines(
      twoSquares,
      new Map([
        ['west', 'FRA'],
        ['east', 'BEL'],
      ]),
      [{ sides: ['BEL', 'FRA'], kind: 'war' }],
    );

    expect(lines.war).toEqual([[0, 0, 0, -1]]);
    expect(lines.open).toEqual([]);
    expect(lines.country).toEqual([]);
  });

  it('draws it as an open border while a treaty keeps it so', () => {
    const lines = borderLines(
      twoSquares,
      new Map([
        ['west', 'FRA'],
        ['east', 'BEL'],
      ]),
      [{ sides: ['BEL', 'FRA'], kind: 'open' }],
    );

    expect(lines.open).toEqual([[0, 0, 0, -1]]);
    expect([lines.war, lines.country]).toEqual([[], []]);
  });

  it('draws it as the border of allies while they stand together', () => {
    const lines = borderLines(
      twoSquares,
      new Map([
        ['west', 'FRA'],
        ['east', 'BEL'],
      ]),
      [{ sides: ['BEL', 'FRA'], kind: 'allied' }],
    );

    expect(lines.allied).toEqual([[0, 0, 0, -1]]);
    expect([lines.war, lines.open, lines.country]).toEqual([[], [], []]);
  });

  it('draws it as a region border once both sides belong to one country', () => {
    const lines = borderLines(
      twoSquares,
      new Map([
        ['west', 'FRA'],
        ['east', 'FRA'],
      ]),
      [],
    );

    expect(lines.region).toEqual([[0, 0, 0, -1]]);
    expect(lines.country).toEqual([]);
  });
});

describe('landNeighbours', () => {
  it('names the regions that share a border, each for the other', () => {
    expect(landNeighbours(twoSquares)).toEqual(
      new Map([
        ['west', ['east']],
        ['east', ['west']],
      ]),
    );
  });

  it('gives a region with no border to share no neighbours', () => {
    const { regions } = twoSquares.objects;
    const island = {
      ...twoSquares,
      objects: {
        ...twoSquares.objects,
        regions: { ...regions, geometries: regions.geometries.slice(0, 1) },
      },
    };

    expect(landNeighbours(island)).toEqual(new Map([['west', []]]));
  });
});

describe('frameOf', () => {
  it('reads the map frame from the topology bbox, in world units', () => {
    expect(frameOf({ ...twoSquares, bbox: [-1000, 0, 1000, 1000] })).toEqual({
      minX: -1,
      minY: -1,
      maxX: 1,
      maxY: 0,
    });
  });
});

describe('dropFrameEdges', () => {
  const frame = { minX: 0, minY: 0, maxX: 10, maxY: 10 };

  it('drops the stretches of a line that run along the frame, where land was clipped', () => {
    // A coast that comes in from the frame's bottom edge, runs along it, and turns inland.
    const line = [2, 10, 6, 10, 6, 5, 9, 5];

    expect(dropFrameEdges([line], frame)).toEqual([[6, 10, 6, 5, 9, 5]]);
  });

  it('keeps lines that only touch the frame', () => {
    expect(dropFrameEdges([[0, 5, 5, 5]], frame)).toEqual([[0, 5, 5, 5]]);
  });
});

describe('hitTest', () => {
  const shapes = decodeRegions(twoSquares, 'regions');

  it('finds the region under a point', () => {
    expect(hitTest(shapes, { x: -0.5, y: -0.5 }, 0)).toBe('west');
    expect(hitTest(shapes, { x: 0.5, y: -0.5 }, 0)).toBe('east');
  });

  it('accepts a point near a region within the tolerance, and nothing beyond it', () => {
    expect(hitTest(shapes, { x: 2, y: -0.5 }, 0.5)).toBeUndefined();
    expect(hitTest(shapes, { x: 2, y: -0.5 }, 1.5)).toBe('east');
  });
});

describe('interiorPoint', () => {
  it('returns a point inside the region even when its box centre is outside', () => {
    const lShape: RegionShape = {
      id: 'l',
      // An L: the bottom bar and the left column; the box centre (1.5, 1.5) is outside it.
      polygons: [[[0, 0, 3, 0, 3, 1, 1, 1, 1, 3, 0, 3, 0, 0]]],
      bbox: { minX: 0, minY: 0, maxX: 3, maxY: 3 },
    };

    expect(hitTest([lShape], interiorPoint(lShape), 0)).toBe('l');
  });

  it('picks the roomiest part of the region, which need not lie on its box middle row', () => {
    const flag: RegionShape = {
      id: 'flag',
      // A thin pole from the top down to a thick bar at the bottom; the middle row crosses the pole.
      polygons: [[[0, 0, 1, 0, 1, 8, 12, 8, 12, 12, 0, 12, 0, 0]]],
      bbox: { minX: 0, minY: 0, maxX: 12, maxY: 12 },
    };

    expect(interiorPoint(flag)).toEqual({ x: 6, y: 10 });
  });
});

describe('holdsCorners', () => {
  it('wants every corner of the box in the region, not only its middle lines', () => {
    const triangle: RegionShape = {
      id: 'triangle',
      polygons: [[[0, 0, 8, 0, 4, 8, 0, 0]]],
      bbox: { minX: 0, minY: 0, maxX: 8, maxY: 8 },
    };

    expect(holdsCorners(triangle, { x: 4, y: 3 }, { width: 2, height: 4 })).toBe(true);
    expect(holdsCorners(triangle, { x: 4, y: 3 }, { width: 4, height: 4 })).toBe(false);
  });
});

describe('roomAround', () => {
  const shape = (polygons: number[][][]): RegionShape => ({
    id: 'shape',
    polygons,
    bbox: { minX: 0, minY: 0, maxX: 0, maxY: 0 },
  });

  it('spans the region through the point in both directions, centred on it', () => {
    const wide = shape([[[0, 0, 4, 0, 4, 2, 0, 2, 0, 0]]]);

    expect(roomAround(wide, { x: 2, y: 1 })).toEqual({ width: 4, height: 2 });
    expect(roomAround(wide, { x: 1, y: 1 })).toEqual({ width: 2, height: 2 });
  });

  it('measures only the arm of an L that holds the point', () => {
    const lShape = shape([[[0, 0, 3, 0, 3, 1, 1, 1, 1, 3, 0, 3, 0, 0]]]);

    expect(roomAround(lShape, { x: 0.5, y: 1.5 })).toEqual({ width: 1, height: 3 });
  });

  it('stops at a hole, which belongs to a neighbour', () => {
    const ring = shape([
      [
        [0, 0, 10, 0, 10, 10, 0, 10, 0, 0],
        [4, 4, 6, 4, 6, 6, 4, 6, 4, 4],
      ],
    ]);

    expect(roomAround(ring, { x: 3, y: 5 })).toEqual({ width: 2, height: 10 });
  });
});

describe('viewCentredOn', () => {
  // A 100 × 50 px screen showing world units 0..10 × 0..5.
  const view = { centre: { x: 5, y: 2.5 }, scale: 10, width: 100, height: 50 };

  it('centres the view on the box, at the same zoom when the box fits', () => {
    expect(viewCentredOn({ minX: 2, minY: 1, maxX: 4, maxY: 3 }, view, 5)).toEqual({
      ...view,
      centre: { x: 3, y: 2 },
    });
    expect(viewCentredOn({ minX: 20, minY: 10, maxX: 24, maxY: 12 }, view, 5)).toEqual({
      ...view,
      centre: { x: 22, y: 11 },
    });
  });

  it('zooms out as far as the box needs to fit, margins included', () => {
    expect(viewCentredOn({ minX: 0, minY: 0, maxX: 45, maxY: 10 }, view, 5)).toEqual({
      ...view,
      centre: { x: 22.5, y: 5 },
      scale: 2,
    });
  });
});

describe('nearestWithin', () => {
  const box = { minX: 0, minY: 0, maxX: 10, maxY: 5 };

  it('keeps a point the box holds, its edges included', () => {
    expect(nearestWithin(box, { x: 3, y: 4 })).toEqual({ x: 3, y: 4 });
    expect(nearestWithin(box, { x: 10, y: 0 })).toEqual({ x: 10, y: 0 });
  });

  it('brings a point outside the box to its nearest edge or corner', () => {
    expect(nearestWithin(box, { x: -2, y: 4 })).toEqual({ x: 0, y: 4 });
    expect(nearestWithin(box, { x: 12, y: 9 })).toEqual({ x: 10, y: 5 });
  });
});

describe('firstWithRoom', () => {
  const full = { size: { width: 92, height: 22 } };
  const short = { size: { width: 54, height: 19 } };
  const room = { width: 100, height: 30 };

  it('takes the first plate the room holds at the zoom, both ways', () => {
    expect(firstWithRoom([full, short], room, 1)).toBe(full);
    expect(firstWithRoom([full, short], room, 0.92)).toBe(full);
    expect(firstWithRoom([full, short], room, 0.7)).toBe(short);
    expect(firstWithRoom([full, short], { width: 200, height: 20 }, 1)).toBe(short);
  });

  it('takes none where not even the last fits', () => {
    expect(firstWithRoom([full, short], room, 0.5)).toBeUndefined();
  });
});
