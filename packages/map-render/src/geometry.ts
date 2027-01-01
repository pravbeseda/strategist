import type { CountryId, RegionId } from '@strategist/core';
import type { Position } from 'geojson';
import { feature, mesh, neighbors } from 'topojson-client';
import type { GeometryCollection, Topology as TopologyOf } from 'topojson-specification';

/** The map geometry as the pipeline writes it: playable regions keyed by id, and non-playable land. */
export type Topology = TopologyOf<{ regions: GeometryCollection; background: GeometryCollection }>;

export interface Point {
  readonly x: number;
  readonly y: number;
}

export interface Size {
  readonly width: number;
  readonly height: number;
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

/** What the screen shows: its centre in world units, the zoom in pixels a unit, the screen in pixels. */
export interface View {
  readonly centre: Point;
  readonly scale: number;
  readonly width: number;
  readonly height: number;
}

/** What stands between two countries and colours the border they share. */
export type RelationKind = 'war' | 'open' | 'allied';

/** Two countries, in either order, and what stands between them. */
export interface Relation {
  readonly sides: readonly [CountryId, CountryId];
  readonly kind: RelationKind;
}

/** A border between two countries without a relation is a `country` border. */
export type BorderKind = 'coast' | 'region' | 'country' | RelationKind;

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
  ownership: ReadonlyMap<RegionId, CountryId>,
  relations: readonly Relation[],
): BorderKind {
  if (a === b) return 'coast';
  const one = ownership.get(a);
  const other = ownership.get(b);
  if (one === other) return 'region';
  const relation = relations.find(
    ({ sides: [first, second] }) =>
      (first === one && second === other) || (first === other && second === one),
  );
  return relation?.kind ?? 'country';
}

/**
 * The coastline, region borders and country borders as flat polylines in world units, the borders
 * between the countries of a relation apart under its kind.
 */
export function borderLines(
  topology: Topology,
  ownership: ReadonlyMap<RegionId, CountryId>,
  relations: readonly Relation[],
): Record<BorderKind, number[][]> {
  const lines = (kind: BorderKind) =>
    mesh(
      topology,
      topology.objects.regions,
      (a, b) => classifyBorder(String(a.id), String(b.id), ownership, relations) === kind,
    ).coordinates.map(flatten);
  return {
    coast: lines('coast'),
    region: lines('region'),
    country: lines('country'),
    war: lines('war'),
    open: lines('open'),
    allied: lines('allied'),
  };
}

/** The regions each region shares a border with; one it faces across the sea is not among them. */
export function landNeighbours(topology: Topology): Map<RegionId, RegionId[]> {
  const { geometries } = topology.objects.regions;
  const id = (index: number) => String(geometries[index]?.id ?? '');
  return new Map(neighbors(geometries).map((sharing, index) => [id(index), sharing.map(id)]));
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
  const inside = shapes.find((shape) => regionContains(shape, point));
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

/** Whether the point lies inside the region, outside its holes. */
export function regionContains(shape: RegionShape, point: Point): boolean {
  return (
    boxContains(shape.bbox, point, 0) &&
    shape.polygons.some((polygon) => polygonContains(polygon, point))
  );
}

/** Rows across a region's box on which `interiorPoint` looks for room. */
const SEARCH_ROWS = 8;

/**
 * The point inside the region with the most room for a label about twice as wide as it is tall: of
 * the middles of the spans on a few rows across the region, each centred on its column too.
 */
export function interiorPoint(shape: RegionShape): Point {
  const rings = shape.polygons.flat();
  const { minX, minY, maxX, maxY } = shape.bbox;
  let best = { x: (minX + maxX) / 2, y: (minY + maxY) / 2 };
  let bestScore = -Infinity;
  for (let row = 0; row < SEARCH_ROWS; row++) {
    const y = minY + ((row + 0.5) / SEARCH_ROWS) * (maxY - minY);
    const spans = rings.flatMap((ring) => crossings(ring, y, 'row')).sort((a, b) => a - b);
    for (let i = 0; i + 1 < spans.length; i += 2) {
      const x = ((spans[i] ?? 0) + (spans[i + 1] ?? 0)) / 2;
      const column = nearestEdges(
        rings.flatMap((ring) => crossings(ring, x, 'column')),
        y,
      );
      const candidate = { x, y: (column.before + column.after) / 2 };
      const room = roomAround(shape, candidate);
      const score = Math.min(room.width / 2, room.height);
      if (score > bestScore) {
        best = candidate;
        bestScore = score;
      }
    }
  }
  return best;
}

/** The view centred on the box, zoomed out only as far as the box needs to fit with `margin` pixels. */
export function viewCentredOn(box: Box, view: View, margin: number): View {
  const { scale, width, height } = view;
  const fit = Math.min(
    (width - 2 * margin) / (box.maxX - box.minX),
    (height - 2 * margin) / (box.maxY - box.minY),
  );
  return {
    ...view,
    centre: { x: (box.minX + box.maxX) / 2, y: (box.minY + box.maxY) / 2 },
    scale: Math.min(scale, fit),
  };
}

/** The point of the box nearest to the given one: that point itself where the box holds it. */
export function nearestWithin(box: Box, { x, y }: Point): Point {
  return {
    x: Math.min(Math.max(x, box.minX), box.maxX),
    y: Math.min(Math.max(y, box.minY), box.maxY),
  };
}

/** The first of `forms` that `room`, in kilometres, holds at `zoom`, in pixels a kilometre; none when it holds none. */
export function firstWithRoom<T extends { readonly size: Size }>(
  forms: readonly T[],
  room: Size,
  zoom: number,
): T | undefined {
  return forms.find(
    ({ size }) => room.width * zoom >= size.width && room.height * zoom >= size.height,
  );
}

/** Whether the corners of a box of `size` centred on `centre` lie inside the region. */
export function holdsCorners(shape: RegionShape, centre: Point, { width, height }: Size): boolean {
  return [-1, 1].every((right) =>
    [-1, 1].every((down) => {
      const corner = { x: centre.x + (right * width) / 2, y: centre.y + (down * height) / 2 };
      return hitTest([shape], corner, 0) === shape.id;
    }),
  );
}

/** How wide and how tall a label centred on a point inside the region can be along its axes. */
export function roomAround(shape: RegionShape, { x, y }: Point): Size {
  const rings = shape.polygons.flat();
  const span = (edges: number[], at: number) => {
    const { before, after } = nearestEdges(edges, at);
    return 2 * Math.min(at - before, after - at);
  };
  return {
    width: span(
      rings.flatMap((ring) => crossings(ring, y, 'row')),
      x,
    ),
    height: span(
      rings.flatMap((ring) => crossings(ring, x, 'column')),
      y,
    ),
  };
}

/** The outline crossings on a line closest to `at` on either side of it. */
function nearestEdges(edges: readonly number[], at: number): { before: number; after: number } {
  return {
    before: Math.max(...edges.filter((edge) => edge <= at)),
    after: Math.min(...edges.filter((edge) => edge >= at)),
  };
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
      crossings(ring, point.y, 'row').filter((x) => x > point.x).length % 2 === 1
        ? !inside
        : inside,
    false,
  );
}

/** Where the ring's edges cross the row `y = at` (their x), or the column `x = at` (their y). */
function crossings(ring: readonly number[], at: number, line: 'row' | 'column'): number[] {
  const [along, across] = line === 'row' ? [0, 1] : [1, 0];
  const found: number[] = [];
  for (let i = 0; i + 3 < ring.length; i += 2) {
    const a1 = ring[i + along] ?? 0;
    const b1 = ring[i + across] ?? 0;
    const a2 = ring[i + 2 + along] ?? 0;
    const b2 = ring[i + 2 + across] ?? 0;
    if (b1 > at !== b2 > at) found.push(a1 + ((at - b1) / (b2 - b1)) * (a2 - a1));
  }
  return found;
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
