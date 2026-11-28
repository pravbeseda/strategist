import { SUPPORTED_LOCALES } from './model.ts';
import type {
  Country,
  CountryId,
  Locale,
  LocalizedNames,
  Region,
  RegionId,
  World,
} from './model.ts';

const REGION_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const COUNTRY_ID = /^[A-Z]{3}$/;
const COLOR = /^#[0-9a-f]{6}$/i;

export class WorldValidationError extends Error {
  readonly issues: readonly string[];

  constructor(issues: readonly string[]) {
    super(`Invalid world data:\n${issues.join('\n')}`);
    this.name = 'WorldValidationError';
    this.issues = issues;
  }
}

/**
 * Checks a map and a scenario, each on its own and against each other, and returns the world they
 * describe. Throws `WorldValidationError` listing every issue found.
 */
export function loadWorld(map: unknown, scenario: unknown): World {
  const issues: string[] = [];

  const mapRecord = readObject(map, 'map', ['regions'], issues);
  const regions =
    mapRecord && parseEntries(mapRecord.regions, 'map.regions', 'region', parseRegion, issues);

  const scenarioRecord = readObject(scenario, 'scenario', ['countries', 'ownership'], issues);
  const countries =
    scenarioRecord &&
    parseEntries(scenarioRecord.countries, 'scenario.countries', 'country', parseCountry, issues);
  const ownershipRecord =
    scenarioRecord && readObject(scenarioRecord.ownership, 'scenario.ownership', undefined, issues);

  // Cross-checks only make sense once both inputs have a readable structure.
  const ownership =
    regions && countries && ownershipRecord
      ? parseOwnership(ownershipRecord, regions.ids, countries.ids, issues)
      : new Map<RegionId, CountryId>();

  if (issues.length > 0 || !regions || !countries) throw new WorldValidationError(issues);
  return { regions: regions.items, countries: countries.items, ownership };
}

type Issues = string[];

/** An entry parsed as far as possible: `id` survives other broken fields, for cross-checks. */
interface Draft<T> {
  readonly id: string | undefined;
  readonly item: T | undefined;
}

interface Entries<T> {
  readonly items: Map<string, T>;
  readonly ids: ReadonlySet<string>;
}

function parseEntries<T>(
  value: unknown,
  path: string,
  kind: 'region' | 'country',
  parseItem: (value: unknown, path: string, issues: Issues) => Draft<T>,
  issues: Issues,
): Entries<T> | undefined {
  if (!Array.isArray(value)) {
    issues.push(`${path}: expected an array`);
    return undefined;
  }
  const entries: readonly unknown[] = value;
  const items = new Map<string, T>();
  const ids = new Set<string>();
  entries.forEach((entry, index) => {
    const entryPath = `${path}[${String(index)}]`;
    const { id, item } = parseItem(entry, entryPath, issues);
    if (id === undefined) return;
    if (ids.has(id)) {
      issues.push(`${entryPath}.id: duplicate ${kind} id "${id}"`);
      return;
    }
    ids.add(id);
    if (item) items.set(id, item);
  });
  return { items, ids };
}

function parseRegion(value: unknown, path: string, issues: Issues): Draft<Region> {
  const record = readObject(value, path, ['id', 'names'], issues);
  if (!record) return { id: undefined, item: undefined };
  const id = readPattern(record.id, `${path}.id`, REGION_ID, 'a kebab-case slug', issues);
  const names = readNames(record.names, `${path}.names`, issues);
  return { id, item: id !== undefined && names ? { id, names } : undefined };
}

function parseCountry(value: unknown, path: string, issues: Issues): Draft<Country> {
  const record = readObject(value, path, ['id', 'names', 'color'], issues);
  if (!record) return { id: undefined, item: undefined };
  const id = readPattern(record.id, `${path}.id`, COUNTRY_ID, 'an ISO 3166-1 alpha-3 code', issues);
  const names = readNames(record.names, `${path}.names`, issues);
  const color = readPattern(record.color, `${path}.color`, COLOR, 'a #rrggbb colour', issues);
  const item = id !== undefined && names && color !== undefined ? { id, names, color } : undefined;
  return { id, item };
}

function parseOwnership(
  record: Readonly<Record<string, unknown>>,
  regionIds: ReadonlySet<RegionId>,
  countryIds: ReadonlySet<CountryId>,
  issues: Issues,
): Map<RegionId, CountryId> {
  const ownership = new Map<RegionId, CountryId>();
  for (const [regionId, owner] of Object.entries(record)) {
    const path = `scenario.ownership.${regionId}`;
    if (!regionIds.has(regionId)) {
      issues.push(`${path}: region is not on the map`);
    } else if (typeof owner !== 'string' || !countryIds.has(owner)) {
      issues.push(`${path}: owner ${JSON.stringify(owner)} is not a scenario country`);
    } else {
      ownership.set(regionId, owner);
    }
  }
  for (const regionId of regionIds) {
    if (!Object.hasOwn(record, regionId)) {
      issues.push(`scenario.ownership: region "${regionId}" has no owner`);
    }
  }
  return ownership;
}

function readObject(
  value: unknown,
  path: string,
  allowedKeys: readonly string[] | undefined,
  issues: Issues,
): Readonly<Record<string, unknown>> | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    issues.push(`${path}: expected an object`);
    return undefined;
  }
  const record = value as Readonly<Record<string, unknown>>;
  for (const key of Object.keys(record)) {
    if (allowedKeys && !allowedKeys.includes(key)) issues.push(`${path}: unexpected key "${key}"`);
  }
  return record;
}

function readNames(value: unknown, path: string, issues: Issues): LocalizedNames | undefined {
  const record = readObject(value, path, SUPPORTED_LOCALES, issues);
  if (!record) return undefined;
  const names: Partial<Record<Locale, string>> = {};
  for (const locale of SUPPORTED_LOCALES) {
    const name = readText(record[locale], `${path}.${locale}`, issues);
    if (name !== undefined) names[locale] = name;
  }
  return hasEveryLocale(names) ? names : undefined;
}

function hasEveryLocale(names: Partial<Record<Locale, string>>): names is LocalizedNames {
  return SUPPORTED_LOCALES.every((locale) => names[locale] !== undefined);
}

/** Returns a malformed string too, so that its id still takes part in cross-checks. */
function readPattern(
  value: unknown,
  path: string,
  pattern: RegExp,
  expectation: string,
  issues: Issues,
): string | undefined {
  const text = readText(value, path, issues);
  if (text !== undefined && !pattern.test(text)) {
    issues.push(`${path}: expected ${expectation}, got "${text}"`);
  }
  return text;
}

function readText(value: unknown, path: string, issues: Issues): string | undefined {
  if (typeof value !== 'string' || value.trim() === '') {
    issues.push(`${path}: expected a non-empty string`);
    return undefined;
  }
  return value;
}
