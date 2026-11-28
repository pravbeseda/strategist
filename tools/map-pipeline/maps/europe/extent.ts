import type { Exclusion } from '../../src/select-units.ts';

/** Lambert azimuthal equal-area centred on Europe: region areas on the map are true. */
export const PROJECTION = '+proj=laea +lat_0=50 +lon_0=20 +datum=WGS84';

/**
 * The map frame in projected metres. All land inside is playable and clipped at the edges. Fitted to
 * the Atlantic coast of Morocco (west), Nordkapp (north), the Absheron peninsula (east) and the tip
 * of Sinai (south) with a margin; the east edge stops short of Kuwait so that no sliver of it shows.
 */
export const FRAME = { west: -2_945_000, south: -2_395_000, east: 2_550_000, north: 2_420_000 };

export const NON_PLAYABLE: readonly Exclusion[] = [
  { selector: { country: 'MLT' }, reason: 'Tiny island state' },
];
