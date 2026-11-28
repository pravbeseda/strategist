import type { RegionDefinition } from '../../../src/regions.ts';
import { centralNorthern } from './central-northern.ts';
import { eastern } from './eastern.ts';
import { nearEastAfrica } from './near-east-africa.ts';
import { southern } from './southern.ts';
import { western } from './western.ts';

export const REGIONS: readonly RegionDefinition[] = [
  ...western,
  ...southern,
  ...centralNorthern,
  ...eastern,
  ...nearEastAfrica,
];
