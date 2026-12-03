import { regionContains } from './geometry.ts';
import type { Point, RegionShape, Size } from './geometry.ts';

/** A plate on the map — a garrison's or a label's — centred on a point, in map units. */
export interface Plate {
  readonly centre: Point;
  readonly size: Size;
}

/** An order arrow to lay out between two region points, in map units. */
export interface ArrowRequest {
  readonly from: Point;
  readonly to: Point;
  /** The garrison plates showing at either end, which the arrow must not cover. */
  readonly fromPlate?: Plate | undefined;
  readonly toPlate?: Plate | undefined;
  /** The regions the arrow starts and ends in, even where their plates overhang them. */
  readonly fromRegion: RegionShape;
  readonly toRegion: RegionShape;
  /** Whether an order runs the other way between the same two regions. */
  readonly opposed: boolean;
  /** The size of the arrow's label, when it should have one. */
  readonly label?: Size | undefined;
}

export interface ArrowLayout {
  /** The arrow's outline as a flat polygon, `[x0, y0, x1, y1, …]`. */
  readonly body: number[];
  /** Where the label goes, when there is room for it that covers nothing. */
  readonly label?: Point | undefined;
}

/** In screen pixels. */
const ARROW = {
  shaft: 10,
  headWidth: 24,
  headLength: 16,
  /** An arrow is no shorter on screen unless its route is, so that a small country's order shows. */
  minLength: 28,
  /** A cut arc shorter than this gives way to a pointer between the plates. */
  minArc: 30,
  /** A gap shorter than this gives way to an arrow beside the plates. */
  minPointer: 8,
  /** With a plate at one end only, a shorter pointer would hardly show and gives way. */
  minLonePointer: 12,
  /** Room kept between an arrow and the plates at its ends. */
  plateGap: 3,
  /** The arc's bend: a share of the route, between these bounds. */
  bend: { share: 0.22, min: 16, max: 34 },
  /** Opposite pointers between the same plates move this far apart. */
  pointerShift: 5,
  /** The arrow beside the plates looks for its spot on a grid of this step. */
  besideStep: 4,
  /** Room a label needs on the arc beyond its own length and the head. */
  labelRoom: 40,
  labelGap: 8,
};
const SAMPLES = 64;
/** An arc whose head turns further off its shaft, where a plate cuts it on its bend, has no room. */
const MAX_HEAD_TURN = Math.PI / 6;
/** Between a plate and the other point an arrow shrinks to this share of its size at most… */
const MIN_SHRINK = 0.5;
/** …and to at most this share of its last size each time, so that it gets there. */
const SHRINK_STEP = 0.8;

/**
 * Lays out order arrows as arcs from the edge of the plate at one end to the edge of the plate at
 * the other, so that they cover no garrison's number, with their labels where they cover nothing.
 * An arrow starts in its own region and ends in its target's: where a plate overhangs its region,
 * the arrow reaches past the plate's edge into it, and where the route is too short for the arrow,
 * the whole arrow shrinks, or loops out over the neighbours, rather than reach past a region's
 * point. `pixel` is the map units of one screen pixel.
 */
export function layoutArrows(
  requests: readonly ArrowRequest[],
  plates: readonly Plate[],
  pixel: number,
): ArrowLayout[] {
  const labels: Plate[] = [];
  return requests.map((request) => {
    const layout = layoutArrow(request, plates, labels, pixel);
    if (layout.label && request.label) labels.push({ centre: layout.label, size: request.label });
    return layout;
  });
}

function layoutArrow(
  request: ArrowRequest,
  plates: readonly Plate[],
  labels: readonly Plate[],
  pixel: number,
): ArrowLayout {
  const { from, to, fromPlate, toPlate, fromRegion, toRegion, opposed, label } = request;
  const length = distance(from, to) || pixel;
  const u = { x: (to.x - from.x) / length, y: (to.y - from.y) / length };
  // Left of the direction of travel, on a screen whose y points down.
  const left = { x: u.y, y: -u.x };
  const middle = midpoint(from, to);
  const others = plates.filter((plate) => plate !== fromPlate && plate !== toPlate);
  const ends = [fromPlate, toPlate].filter((plate) => plate !== undefined);
  const gap = ARROW.plateGap * pixel;
  const regions = [fromRegion, toRegion] as const;

  /** Whether the arrow has no room on the path: `unit` is the map units of one of its pixels. */
  const cramped = (path: readonly Point[], unit: number) =>
    pathLength(path) < ARROW.minArc * unit ||
    headTurn(path, ARROW.headLength * unit) > MAX_HEAD_TURN;
  /** The arcs bent to the left and to the right of the route, at `unit`, cut at the plates. */
  const arcsAt = (unit: number) => {
    const bend =
      unit * Math.max(ARROW.bend.min, Math.min((ARROW.bend.share * length) / unit, ARROW.bend.max));
    const arcTo = (side: number) =>
      cutBetween(
        curve([from, along(middle, left, side * bend * 2), to]),
        fromPlate,
        toPlate,
        gap,
        regions,
      );
    return [arcTo(1), arcTo(-1)] as const;
  };
  // With a plate at one end only, the arc to the left can curl back over that plate.
  const single = ends.length === 1 ? ends[0] : undefined;
  // Opposite orders keep to the left of their own direction, so that they part; a lone one bends
  // to whichever side crosses fewer other garrisons, the left between equals, unless the left is
  // lost under the only plate and the right leaves room for an arc.
  const choose = ([leftArc, rightArc]: readonly [Point[], Point[]], unit: number) => {
    const leftCrossings = crossings(leftArc, others, gap);
    const rightCrossings = crossings(rightArc, others, gap);
    if (opposed || leftCrossings < rightCrossings) return leftArc;
    if (rightCrossings < leftCrossings) return rightArc;
    return single && cramped(leftArc, unit) && !cramped(rightArc, unit) ? rightArc : leftArc;
  };
  /**
   * A loop, full-size, from point to point that bends out over the neighbours: it leaves the plate,
   * or comes into it, across the route, and the other point along the route, away from the plate
   * and leaning to its own side; further out each time it leaves no room for an arc, turns too
   * tightly or still touches the plate. Opposite orders loop to the left of their own direction, so
   * that they part at both ends; a lone one to the side that crosses fewer garrisons, the left
   * between equals.
   */
  const loopOver = (plate: Plate) => {
    const across =
      (Math.abs(left.x) * plate.size.width + Math.abs(left.y) * plate.size.height) / 2 + gap;
    for (const further of [0.5, 1, 1.5, 2, 3]) {
      const out = across + further * ARROW.minArc * pixel;
      const loops = (opposed ? [1] : [1, -1]).flatMap((side) => {
        const leaning = (point: Point, ahead: number) =>
          along(along(point, u, ahead), left, (side * out) / 2);
        const loop = curve(
          plate === fromPlate
            ? [from, along(from, left, side * out), leaning(to, out), to]
            : [from, leaning(from, -out), along(to, left, side * out), to],
        );
        const cut = cutBetween(loop, fromPlate, toPlate, gap);
        const outline = blockArrow(
          cut,
          ARROW.shaft * pixel,
          ARROW.headWidth * pixel,
          ARROW.headLength * pixel,
        );
        const fits =
          !cramped(cut, pixel) &&
          clearOfItself(cut, ARROW.headWidth * pixel) &&
          !vertices(outline).some((point) => covers(plate, point, 0));
        return fits ? [loop] : [];
      });
      const chosen = loops.reduce<Point[] | undefined>(
        (best, loop) =>
          best && crossings(best, others, gap) <= crossings(loop, others, gap) ? best : loop,
        undefined,
      );
      if (chosen) return cutBetween(chosen, fromPlate, toPlate, gap, regions);
    }
    return undefined;
  };
  // Between two region points closer than its least length the arrow shrinks to fit.
  let unit = ends.length > 0 ? pixel : Math.min(pixel, length / ARROW.minLength);
  let path = choose(arcsAt(unit), unit);
  const obstacles = [...others, ...ends, ...labels];

  if (cramped(path, unit) && ends.length > 0) {
    // The plates leave no room for an arc: a pointer, where the gap between them has room for
    // one, which reaches into the regions where the plates overhang them.
    const shift = opposed ? ARROW.pointerShift * unit : 0;
    const line = curve([
      along(from, left, shift),
      along(middle, left, shift),
      along(to, left, shift),
    ]);
    const pointerAlong = (path: readonly Point[]) => {
      const base = path[0] ?? from;
      const tip = path[path.length - 1] ?? to;
      const width =
        Math.min(ARROW.headWidth / 2, Math.max(8, (distance(base, tip) / unit) * 1.2)) * unit;
      return {
        base,
        tip,
        outline: [tip, along(base, left, width / 2), along(base, left, -width / 2)],
      };
    };
    const inGap = pointerAlong(cutBetween(line, fromPlate, toPlate, gap));
    const fits =
      distance(inGap.base, inGap.tip) >=
        (single ? ARROW.minLonePointer : ARROW.minPointer) * unit &&
      !inGap.outline.some((point) => ends.some((plate) => covers(plate, point, 0)));
    if (fits) {
      const { base, tip, outline } = pointerAlong(
        cutBetween(line, fromPlate, toPlate, gap, regions),
      );
      return {
        body: flat(outline),
        label:
          label &&
          beside(midpoint(base, tip), [left, scale(left, -1)], label, obstacles, outline, pixel),
      };
    }
    // With a plate at one end only and the other region's point clear of it, the arrow shrinks
    // as far as its arc falls short, which also bends it less over the plate, and again until it
    // fits, rather than reach past that point; past half its size it would hardly show, and a
    // loop, full-size, bends out over the neighbours instead.
    const clear = single !== undefined && length > edgeDistance(single.size, u) + gap;
    while (clear && cramped(path, unit)) {
      const smaller = Math.min(pathLength(path) / ARROW.minArc, unit * SHRINK_STEP);
      if (smaller < pixel * MIN_SHRINK) {
        const looped = loopOver(single);
        if (looped) {
          unit = pixel;
          path = looped;
        }
        break;
      }
      unit = smaller;
      path = choose(arcsAt(unit), unit);
    }
  }

  if (cramped(path, unit) && ends.length > 0) {
    // Not even a pointer fits between them: a short arrow, full-size, along the route, at the spot
    // nearest the middle of the route where it starts in its own region, ends in its target's and
    // has no corner on a plate; else where the fewest of its ends stray from their regions, then
    // where the fewest of its corners lie on plates. Opposite orders keep to the left of their own
    // direction, so that they part.
    const half = (ARROW.minLength * pixel) / 2;
    const reach = Math.max(
      ...ends.map(
        ({ size }) => (Math.abs(left.x) * size.width + Math.abs(left.y) * size.height) / 2,
      ),
    );
    const step = ARROW.besideStep * pixel;
    const garrisons = [...others, ...ends];
    const spots = steps(reach + gap + 1.5 * ARROW.headWidth * pixel, step)
      .filter((across) => !opposed || across >= (ARROW.headWidth / 2) * pixel)
      .flatMap((across) => steps(half, step).map((shift) => ({ across, shift })))
      .sort((a, b) => Math.hypot(a.across, a.shift) - Math.hypot(b.across, b.shift));
    const placed = spots.map(({ across, shift }) => {
      const centre = along(along(middle, left, across), u, shift);
      const tail = along(centre, u, -half);
      const tip = along(centre, u, half);
      const body = blockArrow(
        [tail, tip],
        ARROW.shaft * pixel,
        ARROW.headWidth * pixel,
        ARROW.headLength * pixel,
      );
      const astray = [regionContains(fromRegion, tail), regionContains(toRegion, tip)].filter(
        (inside) => !inside,
      ).length;
      const covered = vertices(body).filter((point) =>
        garrisons.some((plate) => covers(plate, point, 0)),
      ).length;
      const side = across < 0 ? scale(left, -1) : left;
      return { body, centre, side, shaft: [tail, tip], astray, covered };
    });
    const chosen = placed.reduce((best, candidate) =>
      candidate.astray < best.astray ||
      (candidate.astray === best.astray && candidate.covered < best.covered)
        ? candidate
        : best,
    );
    return {
      body: chosen.body,
      label: label && beside(chosen.centre, [chosen.side], label, obstacles, chosen.shaft, pixel),
    };
  }

  const body = blockArrow(
    path,
    ARROW.shaft * unit,
    ARROW.headWidth * unit,
    ARROW.headLength * unit,
  );
  if (!label) return { body };
  const total = pathLength(path);
  const head = ARROW.headLength * unit;
  // On the arc where it has room to spare and covers nothing; else beside it, at a few points
  // along it, tried across the arc on either side, then outwards from its bend, sideways, up or down.
  if (total >= label.width + head + ARROW.labelRoom * pixel) {
    const onArc = pointAt(path, (total - head) / 2);
    if (!coversPlates(onArc, label, obstacles, pixel)) return { body, label: onArc };
  }
  const chordMiddle = midpoint(path[0] ?? from, path[path.length - 1] ?? to);
  for (const share of [0.5, 0.35, 0.65, 0.2, 0.8]) {
    const walk = (total - head) * share;
    const at = pointAt(path, walk);
    const behind = pointAt(path, Math.max(0, walk - pixel * 4));
    const ahead = pointAt(path, walk + pixel * 4);
    const tangent = distance(behind, ahead) || pixel;
    const across = { x: (behind.y - ahead.y) / tangent, y: (ahead.x - behind.x) / tangent };
    const out = { x: at.x - chordMiddle.x, y: at.y - chordMiddle.y };
    const outLength = Math.hypot(out.x, out.y);
    const outwards = outLength > pixel ? scale(out, 1 / outLength) : left;
    const spot = beside(
      at,
      [
        across,
        scale(across, -1),
        outwards,
        { x: Math.sign(outwards.x) || 1, y: 0 },
        { x: 0, y: Math.sign(outwards.y) || -1 },
      ],
      label,
      obstacles,
      path,
      pixel,
    );
    if (spot) return { body, label: spot };
  }
  return { body };
}

/** The first spot next to `at`, along one of `directions`, where a label covers nothing. */
function beside(
  at: Point,
  directions: readonly Point[],
  label: Size,
  plates: readonly Plate[],
  shape: readonly Point[],
  pixel: number,
): Point | undefined {
  const margin = ARROW.labelGap * pixel;
  for (const direction of directions) {
    const reach =
      (Math.abs(direction.x) * label.width) / 2 + (Math.abs(direction.y) * label.height) / 2;
    const spot = along(at, direction, reach + margin);
    const covered =
      coversPlates(spot, label, plates, pixel) ||
      shape.some(
        (point) =>
          Math.abs(spot.x - point.x) < label.width / 2 + margin - pixel &&
          Math.abs(spot.y - point.y) < label.height / 2 + margin - pixel,
      );
    if (!covered) return spot;
  }
  return undefined;
}

/** Whether a label at `spot` would cover any of the plates, with a little room around them. */
function coversPlates(spot: Point, label: Size, plates: readonly Plate[], pixel: number): boolean {
  return plates.some(
    ({ centre, size }) =>
      Math.abs(spot.x - centre.x) < (label.width + size.width) / 2 + ARROW.plateGap * pixel &&
      Math.abs(spot.y - centre.y) < (label.height + size.height) / 2 + ARROW.plateGap * pixel,
  );
}

/** A Bézier curve from the first of `controls` to the last, sampled. */
function curve(controls: readonly Point[]): Point[] {
  return Array.from({ length: SAMPLES + 1 }, (_, i) => {
    const t = i / SAMPLES;
    let points = controls;
    while (points.length > 1) {
      points = points.slice(1).map((point, k) => {
        const previous = points[k] ?? point;
        return {
          x: previous.x + (point.x - previous.x) * t,
          y: previous.y + (point.y - previous.y) * t,
        };
      });
    }
    return points[0] ?? origin;
  });
}

/**
 * The part of `path` after it leaves `first` and before it enters `last`, `gap` around each; with
 * `regions`, its ends reach back into them where the plates overhang them.
 */
function cutBetween(
  path: readonly Point[],
  first: Plate | undefined,
  last: Plate | undefined,
  gap: number,
  regions?: readonly [RegionShape, RegionShape],
): Point[] {
  let from = 0;
  while (from < path.length - 2 && covers(first, path[from], gap)) from++;
  let to = path.length - 1;
  while (to > from + 1 && covers(last, path[to], gap)) to--;
  if (regions) {
    while (from > 0 && !regionContains(regions[0], path[from] ?? origin)) from--;
    while (to < path.length - 1 && !regionContains(regions[1], path[to] ?? origin)) to++;
  }
  return path.slice(from, to + 1);
}

/**
 * Whether parts of the path half a turn apart along it, as on a circle `clearance` across, stay
 * `clearance` apart, so that an arrow along it neither tangles nor lays its head on its tail.
 */
function clearOfItself(path: readonly Point[], clearance: number): boolean {
  const halfTurn = (Math.PI * clearance) / 2;
  const walked = [0];
  for (let i = 0; i + 1 < path.length; i++) {
    walked.push((walked[i] ?? 0) + distance(path[i] ?? origin, path[i + 1] ?? origin));
  }
  return path.every((a, i) =>
    path.every(
      (b, j) =>
        j <= i || (walked[j] ?? 0) - (walked[i] ?? 0) < halfTurn || distance(a, b) >= clearance,
    ),
  );
}

function crossings(path: readonly Point[], plates: readonly Plate[], gap: number): number {
  return plates.filter((plate) => path.some((point) => covers(plate, point, gap))).length;
}

function covers(plate: Plate | undefined, point: Point | undefined, gap: number): boolean {
  return (
    plate !== undefined &&
    point !== undefined &&
    Math.abs(point.x - plate.centre.x) <= plate.size.width / 2 + gap &&
    Math.abs(point.y - plate.centre.y) <= plate.size.height / 2 + gap
  );
}

/**
 * An arrow along `path` as one outline: a shaft, then a head that takes at most half the length
 * and runs from its base to the end of the path, so that it points at the target even where the
 * path still bends within the head's length.
 */
function blockArrow(
  path: readonly Point[],
  shaft: number,
  headWidth: number,
  head: number,
): number[] {
  const { segment, base, direction, headLength } = headStart(path, head);
  const halfShaft = Math.min(shaft, headLength * 0.9) / 2;
  const leftSide: Point[] = [];
  const rightSide: Point[] = [];
  const side = (point: Point, normal: Point) => {
    leftSide.push(along(point, normal, halfShaft));
    rightSide.push(along(point, normal, -halfShaft));
  };
  for (let i = 0; i <= segment; i++) {
    const a = path[i] ?? base;
    const b = path[i + 1] ?? a;
    const step = distance(a, b);
    if (step > 0) side(a, { x: -(b.y - a.y) / step, y: (b.x - a.x) / step });
  }
  if (segment >= 0) side(base, { x: -direction.y, y: direction.x });
  const tip = path[path.length - 1] ?? base;
  const chord = distance(base, tip) || 1;
  const normal = { x: -(tip.y - base.y) / chord, y: (tip.x - base.x) / chord };
  const halfHead = Math.min(headWidth, headLength * 1.3) / 2;
  return flat([
    ...leftSide,
    along(base, normal, halfHead),
    tip,
    along(base, normal, -halfHead),
    ...rightSide.reverse(),
  ]);
}

/**
 * Where the head of an arrow along the path starts, `head` long but no longer than half the path:
 * the segment it starts on, or -1 on a path of no length, and the point and the direction there.
 */
function headStart(path: readonly Point[], head: number) {
  const total = pathLength(path);
  const headLength = Math.min(head, total / 2);
  let walked = 0;
  for (let i = 0; i + 1 < path.length; i++) {
    const a = path[i] ?? origin;
    const b = path[i + 1] ?? a;
    const step = distance(a, b);
    if (step === 0) continue;
    const direction = { x: (b.x - a.x) / step, y: (b.y - a.y) / step };
    if (walked + step >= total - headLength) {
      return {
        segment: i,
        base: along(a, direction, total - headLength - walked),
        direction,
        headLength,
      };
    }
    walked += step;
  }
  return { segment: -1, base: path[0] ?? origin, direction: { x: 1, y: 0 }, headLength };
}

/** How far the head of an arrow along the path turns off its shaft, in radians. */
function headTurn(path: readonly Point[], head: number): number {
  const { base, direction } = headStart(path, head);
  const tip = path[path.length - 1] ?? base;
  const chord = distance(base, tip) || 1;
  const cos = (direction.x * (tip.x - base.x) + direction.y * (tip.y - base.y)) / chord;
  return Math.acos(Math.max(-1, Math.min(1, cos)));
}

function pathLength(path: readonly Point[]): number {
  let total = 0;
  for (let i = 0; i + 1 < path.length; i++)
    total += distance(path[i] ?? origin, path[i + 1] ?? origin);
  return total;
}

/** The multiples of `step` no further than `range` from 0, nearest first, the positive first. */
function steps(range: number, step: number): number[] {
  const count = Math.floor(range / step);
  return [0, ...Array.from({ length: count }, (_, i) => [(i + 1) * step, -(i + 1) * step]).flat()];
}

/** The point `walk` along the path from its start. */
function pointAt(path: readonly Point[], walk: number): Point {
  let walked = 0;
  for (let i = 0; i + 1 < path.length; i++) {
    const step = distance(path[i] ?? origin, path[i + 1] ?? origin);
    if (walked + step >= walk) return path[i + 1] ?? origin;
    walked += step;
  }
  return path[path.length - 1] ?? origin;
}

/**
 * How far a line from the middle of a plate of `size` runs in `direction`, a unit vector, before it
 * leaves the plate.
 */
const edgeDistance = ({ width, height }: Size, direction: Point) =>
  Math.min(
    direction.x ? width / 2 / Math.abs(direction.x) : Infinity,
    direction.y ? height / 2 / Math.abs(direction.y) : Infinity,
  );
const origin = { x: 0, y: 0 };
const distance = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y);
const midpoint = (a: Point, b: Point) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const along = (point: Point, direction: Point, by: number) => ({
  x: point.x + direction.x * by,
  y: point.y + direction.y * by,
});
const scale = (point: Point, by: number) => ({ x: point.x * by, y: point.y * by });
const flat = (points: readonly Point[]) => points.flatMap(({ x, y }) => [x, y]);
const vertices = (body: readonly number[]): Point[] =>
  Array.from({ length: body.length / 2 }, (_, i) => ({
    x: body[2 * i] ?? 0,
    y: body[2 * i + 1] ?? 0,
  }));
