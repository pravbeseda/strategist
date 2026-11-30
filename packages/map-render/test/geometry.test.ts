import { describe, expect, it } from 'vitest';

import {
  borderLines,
  classifyBorder,
  decodeRegions,
  dropFrameEdges,
  frameOf,
  hitTest,
  interiorPoint,
  pointClearOf,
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
    expect(classifyBorder('brittany', 'brittany', ownership)).toBe('coast');
    expect(classifyBorder('brittany', 'normandy', ownership)).toBe('region');
    expect(classifyBorder('normandy', 'flanders', ownership)).toBe('country');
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
    );

    expect(lines.country).toEqual([[0, 0, 0, -1]]);
    expect(lines.region).toEqual([]);
    expect(lines.coast).toHaveLength(1);
  });

  it('draws it as a region border once both sides belong to one country', () => {
    const lines = borderLines(
      twoSquares,
      new Map([
        ['west', 'FRA'],
        ['east', 'FRA'],
      ]),
    );

    expect(lines.region).toEqual([[0, 0, 0, -1]]);
    expect(lines.country).toEqual([]);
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

describe('pointClearOf', () => {
  const field: RegionShape = {
    id: 'field',
    polygons: [[[0, 0, 20, 0, 20, 10, 0, 10, 0, 0]]],
    bbox: { minX: 0, minY: 0, maxX: 20, maxY: 10 },
  };

  it('finds the point of the region nearest to the given one that keeps clear of the box', () => {
    const point = pointClearOf(field, { minX: -5, minY: -5, maxX: 12, maxY: 15 }, { x: 6, y: 5 });

    expect(point && hitTest([field], point, 0)).toBe('field');
    expect(point?.x).toBeGreaterThan(12);
    expect(point?.x).toBeLessThan(15);
  });

  it('keeps the given point when the box leaves it clear', () => {
    expect(pointClearOf(field, { minX: 15, minY: 0, maxX: 30, maxY: 10 }, { x: 6, y: 5 })).toEqual({
      x: 6,
      y: 5,
    });
  });

  it('finds none when the box covers the whole region', () => {
    const point = pointClearOf(field, { minX: -1, minY: -1, maxX: 21, maxY: 11 }, { x: 6, y: 5 });

    expect(point).toBeUndefined();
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
