import { describe, expect, it } from 'vitest';

import type { FeatureCollection } from '../src/geojson.ts';
import { buildPatches } from '../src/patches.ts';

const square = {
  type: 'Polygon' as const,
  coordinates: [
    [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 0],
    ],
  ],
};
const layers = {
  countries: {
    type: 'FeatureCollection' as const,
    features: [{ type: 'Feature' as const, properties: { ADM0_A3: 'CNM' }, geometry: square }],
  },
  disputedAreas: { type: 'FeatureCollection' as const, features: [] },
} satisfies Record<string, FeatureCollection<Readonly<Record<string, unknown>>>>;

describe('buildPatches', () => {
  it('turns a source feature into a unit of its own', () => {
    const { units, issues } = buildPatches(
      [
        {
          code: 'patch:zone',
          adm0: 'CNM',
          name: 'Zone',
          from: { layer: 'countries', field: 'ADM0_A3', value: 'CNM' },
        },
      ],
      layers,
    );

    expect(units).toEqual([
      {
        type: 'Feature',
        properties: { adm1_code: 'patch:zone', adm0_a3: 'CNM', name: 'Zone', region: null },
        geometry: square,
      },
    ]);
    expect(issues).toEqual([]);
  });

  it('reports a patch whose source feature is missing', () => {
    const { units, issues } = buildPatches(
      [
        {
          code: 'patch:golan',
          adm0: 'SYR',
          name: 'Golan',
          from: { layer: 'disputedAreas', field: 'BRK_A3', value: 'B16' },
        },
      ],
      layers,
    );

    expect(units).toEqual([]);
    expect(issues).toEqual(['patch patch:golan: no disputedAreas feature with BRK_A3 = "B16"']);
  });
});
