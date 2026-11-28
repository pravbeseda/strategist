import type { GeometryPatch } from '../../src/patches.ts';

export const GOLAN = 'patch:golan-heights';
export const EAST_JERUSALEM = 'patch:east-jerusalem';
export const CYPRUS_BUFFER_ZONE = 'patch:cyprus-buffer-zone';

/**
 * Land Natural Earth's admin-1 layer files under another country than the UN position, or has no
 * admin-1 unit for. Each becomes a unit of its own, cut out of whatever units overlapped it.
 */
export const PATCHES: readonly GeometryPatch[] = [
  {
    code: GOLAN,
    adm0: 'SYR',
    name: 'Golan Heights',
    from: { layer: 'disputedAreas', field: 'BRK_A3', value: 'B16' },
  },
  {
    code: EAST_JERUSALEM,
    adm0: 'PSX',
    name: 'East Jerusalem',
    from: { layer: 'disputedAreas', field: 'BRK_A3', value: 'B98' },
  },
  {
    code: CYPRUS_BUFFER_ZONE,
    adm0: 'CNM',
    name: 'Cyprus U.N. Buffer Zone',
    from: { layer: 'countries', field: 'ADM0_A3', value: 'CNM' },
  },
];
