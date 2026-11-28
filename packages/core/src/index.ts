export { loadWorld, WorldValidationError } from './load-world.ts';
export { SUPPORTED_LOCALES } from './model.ts';
export type {
  Country,
  CountryId,
  Locale,
  LocalizedNames,
  MapData,
  Region,
  RegionId,
  Scenario,
  World,
} from './model.ts';

import { readFileSync } from 'node:fs';
export const forbidden = readFileSync;
