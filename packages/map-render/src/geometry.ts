import type { CountryId, RegionId } from '@strategist/core';
import type { Position } from 'geojson';
import { feature, mesh } from 'topojson-client';
import type { GeometryCollection, Topology as TopologyOf } from 'topojson-specification';

/** The map geometry as the pipeline writes it: playable regions keyed by id, and non-playable land. */
export type Topology = TopologyOf<{ regions: GeometryCollection; background: GeometryCollection }>;

export interface Point {
  readonly x: number;
  readonly y: number;
}

export interface Box {
  readonly minX: number;
  readonly minY: number;
  readonly maxX: number;
  readonly maxY: number;
}

/**
 * A region in world units — kilometres, y pointing down. Each polygon is an outer ring followed by
 * its holes; each ring is flat, `[x0, y0, x1, y1, …]`, as PixiJS draws it.
 */
export interface RegionShape {
  readonly id: RegionId;
  readonly polygons: readonly (readonly number[][])[];
  readonly bbox: Box;
}

export type BorderKind = 'coast' | 'region' | 'country';

/** Projected metres to world units. */
const flatten = (ring: readonly Position[]): number[] =>
  ring.flatMap(([x = 0, y = 0]) => [x / 1000, 0 - y / 1000]);

export function decodeRegions(topology: Topology, object: 'regions' | 'background'): RegionShape[] {
  return feature(topology, topology.objects[object]).features.flatMap((region) => {
    const { geometry } = region;
    if (geometry.type !== 'Polygon' && geometry.type !== 'MultiPolygon') return [];
    const polygons = (
      geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates
    ).map((polygon) => polygon.map(flatten));
    return [{ id: String(region.id ?? ''), polygons, bbox: boundingBox(polygons) }];
  });
}

export function classifyBorder(
  a: RegionId,
  b: RegionId,
  ownership: Readonly<Record<RegionId, CountryId>>,
): BorderKind {
  if (a === b) return 'coast';
  return ownership[a] === ownership[b] ? 'region' : 'country';
}

/** The coastline, region borders and country borders as flat polylines in world units. */
export function borderLines(
  topology: Topology,
  ownership: Readonly<Record<RegionId, CountryId>>,
): Record<BorderKind, number[][]> {
  const lines = (kind: BorderKind) =>
    mesh(
      topology,
      topology.objects.regions,
      (a, b) => classifyBorder(String(a.id), String(b.id), ownership) === kind,
    ).coordinates.map(flatten);
  return { coast: lines('coast'), region: lines('region'), country: lines('country') };
}

/** The map frame — the pipeline writes it as the topology's bbox — in world units. */
export function frameOf(topology: Topology): Box {
  const [west, south, east, north] = topology.bbox ?? [];
  if (west === undefined || south === undefined || east === undefined || north === undefined) {
    throw new Error('The map topology has no bbox to frame it');
  }
  return { minX: west / 1000, minY: 0 - north / 1000, maxX: east / 1000, maxY: 0 - south / 1000 };
}

/**
 * Removes the stretches of polylines that run along the frame: where the frame clipped land, the
 * outline is a cut, not a coast.
 */
export function dropFrameEdges(lines: readonly (readonly number[])[], frame: Box): number[][] {
  const epsilon = 1e-4 * Math.max(frame.maxX - frame.minX, frame.maxY - frame.minY);
  const near = (a: number, b: number) => Math.abs(a - b) <= epsilon;
  const alongFrame = (x1: number, y1: number, x2: number, y2: number) =>
    (near(x1, frame.minX) && near(x2, frame.minX)) ||
    (near(x1, frame.maxX) && near(x2, frame.maxX)) ||
    (near(y1, frame.minY) && near(y2, frame.minY)) ||
    (near(y1, frame.maxY) && near(y2, frame.maxY));

  const kept: number[][] = [];
  for (const line of lines) {
    let current: number[] = [];
    for (let i = 0; i + 3 < line.length; i += 2) {
      const [x1 = 0, y1 = 0, x2 = 0, y2 = 0] = line.slice(i, i + 4);
      if (alongFrame(x1, y1, x2, y2)) {
        if (current.length >= 4) kept.push(current);
        current = [];
        continue;
      }
      if (current.length === 0) current.push(x1, y1);
      current.push(x2, y2);
    }
    if (current.length >= 4) kept.push(current);
  }
  return kept;
}

/** The region under the point, or the nearest one whose outline is within `tolerance` of it. */
export function hitTest(
  shapes: readonly RegionShape[],
  point: Point,
  tolerance: number,
): RegionId | undefined {
  const inside = shapes.find(
    (shape) =>
      boxContains(shape.bbox, point, 0) &&
      shape.polygons.some((polygon) => polygonContains(polygon, point)),
  );
  if (inside) return inside.id;

  let nearest: RegionId | undefined;
  let nearestDistance = tolerance;
  for (const shape of shapes) {
    if (!boxContains(shape.bbox, point, tolerance)) continue;
    const distance = Math.min(...shape.polygons.flat().map((ring) => ringDistance(ring, point)));
    if (distance <= nearestDistance) {
      nearest = shape.id;
      nearestDistance = distance;
    }
  }
  return nearest;
}

/** A point inside the region's largest polygon: the middle of the widest span along its middle row. */
export function interiorPoint(shape: RegionShape): Point {
  const largest = shape.polygons.reduce((best, polygon) =>
    Math.abs(ringArea(polygon[0] ?? [])) > Math.abs(ringArea(best[0] ?? [])) ? polygon : best,
  );
  const box = boundingBox([largest]);
  const y = (box.minY + box.maxY) / 2;
  const crossings = largest.flatMap((ring) => rowCrossings(ring, y)).sort((a, b) => a - b);
  let best = { from: (box.minX + box.maxX) / 2, to: (box.minX + box.maxX) / 2 };
  for (let i = 0; i + 1 < crossings.length; i += 2) {
    const from = crossings[i] ?? 0;
    const to = crossings[i + 1] ?? 0;
    if (to - from > best.to - best.from) best = { from, to };
  }
  return { x: (best.from + best.to) / 2, y };
}

function boundingBox(polygons: readonly (readonly (readonly number[])[])[]): Box {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const ring of polygons.flat()) {
    for (let i = 0; i + 1 < ring.length; i += 2) {
      const x = ring[i] ?? 0;
      const y = ring[i + 1] ?? 0;
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
    }
  }
  return { minX, minY, maxX, maxY };
}

function boxContains(box: Box, { x, y }: Point, margin: number): boolean {
  return (
    x >= box.minX - margin &&
    x <= box.maxX + margin &&
    y >= box.minY - margin &&
    y <= box.maxY + margin
  );
}

/** Even-odd rule over the outer ring and its holes. */
function polygonContains(polygon: readonly (readonly number[])[], point: Point): boolean {
  return polygon.reduce(
    (inside, ring) =>
      rowCrossings(ring, point.y).filter((x) => x > point.x).length % 2 === 1 ? !inside : inside,
    false,
  );
}

/** The x coordinates where the ring's edges cross the row `y`. */
function rowCrossings(ring: readonly number[], y: number): number[] {
  const crossings: number[] = [];
  for (let i = 0; i + 3 < ring.length; i += 2) {
    const x1 = ring[i] ?? 0;
    const y1 = ring[i + 1] ?? 0;
    const x2 = ring[i + 2] ?? 0;
    const y2 = ring[i + 3] ?? 0;
    if (y1 > y !== y2 > y) crossings.push(x1 + ((y - y1) / (y2 - y1)) * (x2 - x1));
  }
  return crossings;
}

function ringDistance(ring: readonly number[], { x, y }: Point): number {
  let distance = Infinity;
  for (let i = 0; i + 3 < ring.length; i += 2) {
    const x1 = ring[i] ?? 0;
    const y1 = ring[i + 1] ?? 0;
    const dx = (ring[i + 2] ?? 0) - x1;
    const dy = (ring[i + 3] ?? 0) - y1;
    const lengthSquared = dx * dx + dy * dy;
    const t =
      lengthSquared === 0
        ? 0
        : Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / lengthSquared));
    distance = Math.min(distance, Math.hypot(x - (x1 + t * dx), y - (y1 + t * dy)));
  }
  return distance;
}

function ringArea(ring: readonly number[]): number {
  let area = 0;
  for (let i = 0; i + 3 < ring.length; i += 2) {
    area += (ring[i] ?? 0) * (ring[i + 3] ?? 0) - (ring[i + 2] ?? 0) * (ring[i + 1] ?? 0);
  }
  return area / 2;
}
