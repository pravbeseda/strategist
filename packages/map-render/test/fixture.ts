import type { Topology } from '../src/geometry.ts';

/**
 * Two unit squares in projected metres, side by side: region `west` spans x -1000..0 and region
 * `east` spans x 0..1000, both y 0..1000. Arc 0 is their shared border.
 */
export const twoSquares: Topology = {
  type: 'Topology',
  arcs: [
    [
      [0, 0],
      [0, 1000],
    ],
    [
      [0, 1000],
      [-1000, 1000],
      [-1000, 0],
      [0, 0],
    ],
    [
      [0, 0],
      [1000, 0],
      [1000, 1000],
      [0, 1000],
    ],
  ],
  objects: {
    regions: {
      type: 'GeometryCollection',
      geometries: [
        { type: 'Polygon', id: 'west', arcs: [[0, 1]] },
        { type: 'Polygon', id: 'east', arcs: [[2, ~0]] },
      ],
    },
    background: { type: 'GeometryCollection', geometries: [] },
  },
};
