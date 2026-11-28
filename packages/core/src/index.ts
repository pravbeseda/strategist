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

import { describe } from 'vitest';
export const forbidden = describe;
