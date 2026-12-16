import { describe, expect, it } from 'vitest';

import { layoutArrows } from '../src/arrows.ts';
import type { ArrowRequest, Plate } from '../src/arrows.ts';
import { regionContains } from '../src/geometry.ts';
import type { Point, RegionShape } from '../src/geometry.ts';

const plate = (x: number, y: number, width = 30, height = 18): Plate => ({
  centre: { x, y },
  size: { width, height },
});
const label = { width: 30, height: 18 };
/** A region outlined by the polygon through `corners`. */
const region = (...corners: Point[]): RegionShape => {
  const xs = corners.map(({ x }) => x);
  const ys = corners.map(({ y }) => y);
  return {
    id: 'region',
    polygons: [[[...corners, ...corners.slice(0, 1)].flatMap(({ x, y }) => [x, y])]],
    bbox: {
      minX: Math.min(...xs),
      minY: Math.min(...ys),
      maxX: Math.max(...xs),
      maxY: Math.max(...ys),
    },
  };
};
const box = (minX: number, minY: number, maxX: number, maxY: number) =>
  region({ x: minX, y: minY }, { x: maxX, y: minY }, { x: maxX, y: maxY }, { x: minX, y: maxY });
/** Regions around every arrow of the tests that are about something else. */
const onLand = {
  fromRegion: box(-1000, -1000, 1000, 1000),
  toRegion: box(-1000, -1000, 1000, 1000),
};

/** The polygon's vertices. */
const vertices = (body: readonly number[]): Point[] =>
  Array.from({ length: body.length / 2 }, (_, i) => ({
    x: body[2 * i] ?? 0,
    y: body[2 * i + 1] ?? 0,
  }));
const inside = (point: Point, { centre, size }: Plate, margin = 0) =>
  Math.abs(point.x - centre.x) < size.width / 2 + margin &&
  Math.abs(point.y - centre.y) < size.height / 2 + margin;
/** Whether the arrow points down: a single vertex, its tip, lies lowest; a tail has two. */
const pointsDown = (body: readonly number[]) => {
  const ys = vertices(body).map(({ y }) => y);
  const lowest = Math.max(...ys);
  return ys.filter((y) => y > lowest - 0.01).length === 1;
};
/** The middle of the tail and the tip of an arrow's outline, its middle vertex. */
const endsOf = (body: readonly number[]) => {
  const points = vertices(body);
  const first = points[0] ?? { x: 0, y: 0 };
  const last = points[points.length - 1] ?? first;
  return {
    tail: { x: (first.x + last.x) / 2, y: (first.y + last.y) / 2 },
    tip: points[(points.length - 1) / 2] ?? first,
  };
};
/** Whether two plates, the second of `label`'s size at `at`, overlap. */
const covers = (at: Point, other: Plate) =>
  Math.abs(at.x - other.centre.x) < (label.width + other.size.width) / 2 &&
  Math.abs(at.y - other.centre.y) < (label.height + other.size.height) / 2;

describe('layoutArrows', () => {
  const from = { x: 0, y: 0 };
  const to = { x: 200, y: 0 };
  const request = (extra: Partial<ArrowRequest> = {}): ArrowRequest => ({
    from,
    to,
    fromPlate: plate(0, 0),
    toPlate: plate(200, 0),
    opposed: false,
    ...onLand,
    ...extra,
  });

  it('runs from the edge of one plate to the edge of the other, its head at the target', () => {
    const [arrow] = layoutArrows([request()], [], 1);
    const points = vertices(arrow?.body ?? []);

    expect(points.some((point) => inside(point, plate(0, 0)))).toBe(false);
    expect(points.some((point) => inside(point, plate(200, 0)))).toBe(false);
    // The tip ends just short of the target's plate, within a few pixels of its edge.
    const tip = points.reduce((best, point) => (point.x > best.x ? point : best));
    expect(inside(tip, plate(200, 0), 6)).toBe(true);
  });

  it('bends away from the plates of other garrisons', () => {
    // An arc bends to the left of its direction by default: here, up the screen.
    const above = plate(100, -40, 60, 30);

    const [arrow] = layoutArrows([request()], [above], 1);

    expect(vertices(arrow?.body ?? []).some((point) => inside(point, above))).toBe(false);
    expect(Math.min(...vertices(arrow?.body ?? []).map(({ y }) => y))).toBeGreaterThan(-12);
  });

  it('parts opposite orders to either side of the route', () => {
    const [there, back] = layoutArrows(
      [
        request({ opposed: true }),
        request({
          from: to,
          to: from,
          fromPlate: plate(200, 0),
          toPlate: plate(0, 0),
          opposed: true,
        }),
      ],
      [],
      1,
    );
    const middleY = (body: readonly number[]) => {
      const ys = vertices(body).map(({ y }) => y);
      return (Math.min(...ys) + Math.max(...ys)) / 2;
    };

    expect(middleY(there?.body ?? [])).toBeLessThan(0);
    expect(middleY(back?.body ?? [])).toBeGreaterThan(0);
  });

  it('points through the gap where the plates leave no room for an arc', () => {
    const [arrow] = layoutArrows([request({ to: { x: 0, y: 36 }, toPlate: plate(0, 36) })], [], 1);

    expect(arrow?.body).toHaveLength(6);
    expect(pointsDown(arrow?.body ?? [])).toBe(true);
  });

  it('shrinks to run between the region points where no plates show and they are closer than 28 px', () => {
    const [arrow] = layoutArrows(
      [{ from, to: { x: 4, y: 0 }, opposed: false, ...onLand }],
      [],
      0.5,
    );
    const points = vertices(arrow?.body ?? []);

    // Its tip is the target's point, and nothing reaches further behind the source than half the
    // shrunk shaft or further past the target than a corner of the shrunk head.
    expect(points.some(({ x, y }) => Math.hypot(x - 4, y) < 1e-9)).toBe(true);
    expect(Math.min(...points.map(({ x }) => x))).toBeGreaterThan(-1);
    expect(Math.max(...points.map(({ x }) => x))).toBeLessThan(5);
  });

  describe('with a plate at one end only', () => {
    // The overview shows the selected region's plate alone: Lower Norrland's, with Trøndelag 50 px
    // to the north-west.
    const source = plate(0, 0, 60, 19);
    const length = Math.hypot(39, 32);
    const u = { x: -39 / length, y: -32 / length };
    const along = ({ x, y }: Point) => x * u.x + y * u.y;
    const across = ({ x, y }: Point) => Math.abs(x * u.y - y * u.x);
    const tipOf = (body: readonly number[]) =>
      vertices(body).reduce((best, point) => (along(point) > along(best) ? point : best));

    it('runs from the edge of that plate to the target, not beside it', () => {
      const target = { x: -39, y: -32 };
      const [arrow] = layoutArrows(
        [{ from, to: target, fromPlate: source, opposed: false, ...onLand }],
        [source],
        1,
      );
      const points = vertices(arrow?.body ?? []);

      expect(points.some((point) => inside(point, source))).toBe(false);
      const tip = tipOf(arrow?.body ?? []);
      expect(across(tip)).toBeLessThan(1);
      expect(along(tip)).toBeGreaterThanOrEqual(length - 0.01);
    });

    /** The width of the shaft at the tail, between the first and the last vertex of the outline. */
    const shaftOf = (body: readonly number[]) => {
      const points = vertices(body);
      const first = points[0] ?? from;
      const last = points[points.length - 1] ?? from;
      return Math.hypot(first.x - last.x, first.y - last.y);
    };
    /** Degrees between the base of the head and the end of the shaft; a pointer has no shaft. */
    const headTurnOf = (body: readonly number[]) => {
      const points = vertices(body);
      const middle = (points.length - 1) / 2;
      const [shaftLeft, headLeft, , headRight, shaftRight] = points.slice(middle - 2, middle + 3);
      if (!shaftLeft || !headLeft || !headRight || !shaftRight) return 0;
      const shaft = { x: shaftRight.x - shaftLeft.x, y: shaftRight.y - shaftLeft.y };
      const head = { x: headRight.x - headLeft.x, y: headRight.y - headLeft.y };
      const cos =
        (shaft.x * head.x + shaft.y * head.y) /
        (Math.hypot(shaft.x, shaft.y) * Math.hypot(head.x, head.y));
      return (Math.acos(Math.min(1, cos)) * 180) / Math.PI;
    };

    it.each([
      ['5.5 px past its 3 px margin', { x: 0, y: 18 }],
      ['just past that margin', { x: 0, y: 12.6 }],
    ])(
      'loops out over the neighbours, full-size, to a point %s, where the arrow would shrink below half its size',
      (_, near) => {
        for (const ends of [
          { from, to: near, fromPlate: source },
          { from: near, to: from, toPlate: source },
        ]) {
          const [arrow] = layoutArrows([{ ...ends, opposed: false, ...onLand }], [source], 1);
          const points = vertices(arrow?.body ?? []);

          expect(shaftOf(arrow?.body ?? [])).toBeCloseTo(10, 5);
          expect(points.some((point) => inside(point, source))).toBe(false);
          // Out past the point, away from the plate, and back.
          expect(Math.max(...points.map(({ y }) => y))).toBeGreaterThan(near.y + 15);
        }
        const [toPoint] = layoutArrows(
          [{ from, to: near, fromPlate: source, opposed: false, ...onLand }],
          [source],
          1,
        );
        const tip = endsOf(toPoint?.body ?? []).tip;
        expect(Math.hypot(tip.x - near.x, tip.y - near.y)).toBeLessThan(1e-9);
      },
    );

    it('parts the loops of opposite orders at both ends, away from the point they share', () => {
      for (const near of [
        { x: 0, y: 18 },
        { x: 0, y: 12.6 },
      ]) {
        const [there, back] = layoutArrows(
          [
            { from, to: near, fromPlate: source, opposed: true, ...onLand },
            { from: near, to: from, toPlate: source, opposed: true, ...onLand },
          ],
          [source],
          1,
        ).map(({ body }) => vertices(body));
        // Within half a head's width of the point, one's tip meets the other's tail.
        const away = ({ x, y }: Point) => Math.hypot(x - near.x, y - near.y) > 12;
        const under = (points: Point[], other: Point[]) =>
          points.filter((point) => away(point) && regionContains(region(...other), point));

        expect(under(there ?? [], back ?? [])).toEqual([]);
        expect(under(back ?? [], there ?? [])).toEqual([]);
      }
    });

    it('shows no pointer shorter than 12 px, nor an arrow shrunk below half its size', () => {
      // 10 px past the plate's 3 px margin: room for a pointer between two plates, not by one.
      const [arrow] = layoutArrows(
        [{ from, to: { x: 0, y: 22.5 }, fromPlate: source, opposed: false, ...onLand }],
        [source],
        1,
      );

      expect(arrow?.body).not.toHaveLength(6);
      expect(shaftOf(arrow?.body ?? [])).toBeGreaterThanOrEqual(5 - 1e-9);
    });

    it('turns no head more than 30° off its shaft where the plate cuts the arc on its bend', () => {
      // Kakheti's order to North Caucasus at 0.1 px/km, the plate North Caucasus's: on its bend
      // the arc turned the head 53° off the shaft.
      const target = plate(-16.5, -20.4, 44, 18);
      for (const opposed of [false, true]) {
        const [arrow] = layoutArrows(
          [{ from, to: target.centre, toPlate: target, opposed, ...onLand }],
          [target],
          1,
        );

        expect(headTurnOf(arrow?.body ?? [])).toBeLessThanOrEqual(30);
      }
    });

    it('stands beside the plate, full-size, when the other point lies under it', () => {
      const near = { x: 0, y: 6 };
      for (const ends of [
        { from, to: near, fromPlate: source },
        { from: near, to: from, toPlate: source },
      ]) {
        const [arrow] = layoutArrows([{ ...ends, opposed: false, ...onLand }], [source], 1);
        const points = vertices(arrow?.body ?? []);
        const xs = points.map(({ x }) => x);
        const ys = points.map(({ y }) => y);

        expect(points.some((point) => inside(point, source))).toBe(false);
        // Its 28 px run along the route, which here is vertical.
        expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThanOrEqual(28 - 0.01);
        expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(10);
      }
    });

    it.each([
      ['at the source, the target', { from, to: { x: 17, y: -13.5 }, fromPlate: source }],
      ['at the target, the source', { from: { x: 17, y: 14 }, to: from, toPlate: source }],
    ])(
      'settles on a size where shrinking also shortens the arc, the plate %s just clear of it',
      (_, ends) => {
        expect(() =>
          layoutArrows([{ ...ends, opposed: false, ...onLand }], [source], 1),
        ).not.toThrow();
      },
    );

    it('keeps its tip on the target where the arc has room, as an arc between two plates would', () => {
      // East, 37 px: the arc to the left clears the plate, so nothing about it changes.
      const target = { x: 37, y: 0 };
      const [arrow] = layoutArrows(
        [{ from, to: target, fromPlate: source, opposed: false, ...onLand }],
        [source],
        1,
      );
      const tip = vertices(arrow?.body ?? []).reduce((best, point) =>
        point.x > best.x ? point : best,
      );

      expect(tip.x).toBeCloseTo(37, 0);
      expect(Math.abs(tip.y)).toBeLessThan(1);
    });

    it('leaves the plate as an arc when an order runs back the other way too', () => {
      const target = { x: -39, y: -32 };
      const [arrow] = layoutArrows(
        [{ from, to: target, fromPlate: source, opposed: true, ...onLand }],
        [source],
        1,
      );
      const points = vertices(arrow?.body ?? []);

      expect(points.some((point) => inside(point, source))).toBe(false);
      const tip = tipOf(arrow?.body ?? []);
      expect(across(tip)).toBeLessThan(1);
      expect(along(tip)).toBeGreaterThanOrEqual(length - 0.01);
    });
  });

  it('bends an arc between two plates of different widths to the left when nothing crosses it', () => {
    // 80 px apart at 40 degrees, a 40 px plate at the source and a 30 px one at the target.
    const direction = { x: Math.cos(Math.PI / 4.5), y: Math.sin(Math.PI / 4.5) };
    const target = { x: direction.x * 80, y: direction.y * 80 };
    const [arrow] = layoutArrows(
      [
        {
          from,
          to: target,
          fromPlate: plate(0, 0, 40, 19),
          toPlate: plate(target.x, target.y, 30, 19),
          opposed: false,
          ...onLand,
        },
      ],
      [],
      1,
    );
    const points = vertices(arrow?.body ?? []);
    const leftOfRoute = points.reduce(
      (sum, { x, y }) => sum + x * direction.y - y * direction.x,
      0,
    );

    // An arc, not the straight arrow beside plates that leave no room for one.
    expect(points.length).toBeGreaterThan(7);
    expect(leftOfRoute).toBeGreaterThan(0);
  });

  it('bends an arc between two plates to the right where only that side leaves room for it', () => {
    // A 40 px plate at the source and a 30 px one at the target: they cut the arc to the left to
    // 27 px, short of an arc, and leave 32 px of the arc to the right.
    const target = { x: -60, y: -10 };
    const [arrow] = layoutArrows(
      [
        {
          from,
          to: target,
          fromPlate: plate(0, 0, 40, 19),
          toPlate: plate(target.x, target.y, 30, 19),
          opposed: false,
          ...onLand,
        },
      ],
      [],
      1,
    );
    const points = vertices(arrow?.body ?? []);
    const leftOfRoute = points.reduce((sum, { x, y }) => sum + x * target.y - y * target.x, 0);

    // An arc, not the pointer through the gap.
    expect(points.length).toBeGreaterThan(7);
    expect(leftOfRoute).toBeLessThan(0);
  });

  it('puts the label on a long arc, beside a short one, and nowhere when all is taken', () => {
    const [long] = layoutArrows([request({ label })], [], 1);
    expect(long?.label?.x).toBeGreaterThan(60);
    expect(long?.label?.x).toBeLessThan(140);

    const short = request({ to: { x: 0, y: 70 }, toPlate: plate(0, 70), label });
    const [beside] = layoutArrows([short], [], 1);
    const spot = beside?.label;
    expect(spot).toBeDefined();
    expect(spot && (covers(spot, plate(0, 0)) || covers(spot, plate(0, 70)))).toBe(false);

    const crowd = [-60, -30, 0, 30, 60].flatMap((dx) =>
      [-30, 0, 30, 60, 90, 120].map((y) => plate(dx, y, 30, 30)),
    );
    expect(layoutArrows([short], crowd, 1)[0]?.label).toBeUndefined();
  });

  it('stands a short arrow beside plates that leave no gap between them', () => {
    const [arrow] = layoutArrows([request({ to: { x: 0, y: 18 }, toPlate: plate(0, 18) })], [], 1);
    const points = vertices(arrow?.body ?? []);

    expect(points.some((point) => inside(point, plate(0, 0)) || inside(point, plate(0, 18)))).toBe(
      false,
    );
    const ys = points.map(({ y }) => y);
    expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThanOrEqual(27);
    // It points down the route, as the order goes.
    expect(pointsDown(arrow?.body ?? [])).toBe(true);
  });

  it('stands that arrow where it covers the fewest other garrisons when both sides are taken', () => {
    // Left of the route down is +x: a large plate there, a small one close on the other side.
    const others = [plate(30, 9, 40, 40), plate(-28, 9, 10, 10)];

    const [arrow] = layoutArrows(
      [request({ to: { x: 0, y: 18 }, toPlate: plate(0, 18) })],
      others,
      1,
    );

    const points = vertices(arrow?.body ?? []);
    expect(points.some((point) => others.some((other) => inside(point, other)))).toBe(false);
  });

  it("keeps a long arc's label off another garrison, beside the arc instead", () => {
    // An opposed order keeps its side, so the arc cannot simply bend away from the plate.
    const [free] = layoutArrows([request({ label, opposed: true })], [], 1);
    const taken = plate(free?.label?.x ?? 0, free?.label?.y ?? 0, 40, 24);

    const [arrow] = layoutArrows([request({ label, opposed: true })], [taken], 1);

    expect(arrow?.label).toBeDefined();
    expect(arrow?.label && covers(arrow.label, taken)).toBe(false);
  });

  describe('where the plates overhang their regions', () => {
    it('starts an arc in its own region and ends it in the target, past the edges of the plates', () => {
      // Each plate reaches 3 px past its region's edge on the route, as on a narrow coast.
      const fromRegion = box(-100, -50, 12, 50);
      const toRegion = box(188, -50, 300, 50);

      const [arrow] = layoutArrows([request({ fromRegion, toRegion })], [], 1);
      const { tail, tip } = endsOf(arrow?.body ?? []);

      expect(regionContains(fromRegion, tail)).toBe(true);
      expect(regionContains(toRegion, tip)).toBe(true);
      // No further in than it must reach, so that most of the head stays clear of the plate.
      expect(tip.x).toBeLessThan(188 + 5);
    });

    it('reaches into the regions with a pointer between the plates', () => {
      const fromRegion = box(-100, -100, 100, 6);
      const toRegion = box(-100, 30, 100, 100);

      const [arrow] = layoutArrows(
        [request({ to: { x: 0, y: 36 }, toPlate: plate(0, 36), fromRegion, toRegion })],
        [],
        1,
      );
      const [tip, ...base] = vertices(arrow?.body ?? []);

      expect(arrow?.body).toHaveLength(6);
      expect(pointsDown(arrow?.body ?? [])).toBe(true);
      expect(tip && regionContains(toRegion, tip)).toBe(true);
      const [left = from, right = from] = base;
      expect(
        regionContains(fromRegion, { x: (left.x + right.x) / 2, y: (left.y + right.y) / 2 }),
      ).toBe(true);
    });

    it('stands the arrow beside plates that leave no gap across the border of their regions', () => {
      // The border slants down to the left of the route, which runs down: beside the plates on
      // either side, an arrow level with them lies in one region only.
      const border = (x: number) => ({ x, y: 9 + (2 / 3) * x });
      const fromRegion = region(
        { x: -1000, y: -1000 },
        { x: 1000, y: -1000 },
        border(1000),
        border(-1000),
      );
      const toRegion = region(
        border(-1000),
        border(1000),
        { x: 1000, y: 1000 },
        { x: -1000, y: 1000 },
      );

      const [arrow] = layoutArrows(
        [request({ to: { x: 0, y: 18 }, toPlate: plate(0, 18), fromRegion, toRegion })],
        [],
        1,
      );
      const points = vertices(arrow?.body ?? []);
      const { tail, tip } = endsOf(arrow?.body ?? []);

      expect(regionContains(fromRegion, tail)).toBe(true);
      expect(regionContains(toRegion, tip)).toBe(true);
      expect(
        points.some((point) => inside(point, plate(0, 0)) || inside(point, plate(0, 18))),
      ).toBe(false);
      expect(pointsDown(arrow?.body ?? [])).toBe(true);
    });
  });
});
