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
import { WELFARE_LEAST, WELFARE_LIMIT } from './welfare.ts';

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

  const mapRecord = readObject(map, 'map', ['regions', 'neighbours'], issues);
  const regions =
    mapRecord && parseEntries(mapRecord.regions, 'map.regions', 'region', parseRegion, issues);
  const neighboursRecord =
    mapRecord && readObject(mapRecord.neighbours, 'map.neighbours', undefined, issues);
  const borders =
    regions && neighboursRecord
      ? parseNeighbours(neighboursRecord, regions.ids, issues)
      : new Map<RegionId, Borders>();

  const scenarioRecord = readObject(
    scenario,
    'scenario',
    ['countries', 'ownership', 'population', 'army', 'welfare'],
    issues,
  );
  const countries =
    scenarioRecord &&
    parseEntries(scenarioRecord.countries, 'scenario.countries', 'country', parseCountry, issues);
  const ownershipRecord =
    scenarioRecord && readObject(scenarioRecord.ownership, 'scenario.ownership', undefined, issues);
  const populationRecord =
    scenarioRecord &&
    readObject(scenarioRecord.population, 'scenario.population', undefined, issues);
  const armyRecord =
    scenarioRecord && readObject(scenarioRecord.army, 'scenario.army', undefined, issues);
  const welfareRecord =
    scenarioRecord && readObject(scenarioRecord.welfare, 'scenario.welfare', undefined, issues);

  // Cross-checks only make sense once both inputs have a readable structure.
  const ownership =
    regions && countries && ownershipRecord
      ? parseRegionRecord(
          ownershipRecord,
          'scenario.ownership',
          regions.ids,
          'owner',
          (owner, path) => readOwner(owner, path, countries.ids, issues),
          issues,
        )
      : new Map<RegionId, CountryId>();
  const population =
    regions && populationRecord
      ? parseRegionRecord(
          populationRecord,
          'scenario.population',
          regions.ids,
          'population',
          (people, path) => readPopulation(people, path, issues),
          issues,
        )
      : new Map<RegionId, number>();
  const army =
    regions && armyRecord
      ? parseRegionRecord(
          armyRecord,
          'scenario.army',
          regions.ids,
          'army',
          (soldiers, path) => readArmy(soldiers, path, issues),
          issues,
        )
      : new Map<RegionId, number>();
  const welfare =
    countries && welfareRecord
      ? parseRecord(
          welfareRecord,
          'scenario.welfare',
          'country',
          countries.ids,
          'welfare',
          (value, path) => readWelfare(value, path, issues),
          issues,
        )
      : new Map<CountryId, number>();

  if (issues.length > 0 || !regions || !countries) throw new WorldValidationError(issues);
  return {
    regions: regions.items,
    countries: countries.items,
    ownership,
    population,
    army,
    welfare,
    neighbours: new Map([...borders].map(([region, lengths]) => [region, new Set(lengths.keys())])),
    borderShares: new Map([...borders].map(([region, lengths]) => [region, sharesOf(lengths)])),
  };
}

/** The neighbours of a region, each with the length of the border they share. */
type Borders = ReadonlyMap<RegionId, number>;

function sharesOf(borders: Borders): Map<RegionId, number> {
  const total = [...borders.values()].reduce((sum, length) => sum + length, 0);
  return new Map([...borders].map(([region, length]) => [region, length / total]));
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
  const record = readObject(value, path, ['id', 'names', 'nation', 'color'], issues);
  if (!record) return { id: undefined, item: undefined };
  const id = readPattern(record.id, `${path}.id`, COUNTRY_ID, 'an ISO 3166-1 alpha-3 code', issues);
  const names = readNames(record.names, `${path}.names`, issues);
  const nation = readNames(record.nation, `${path}.nation`, issues);
  const color = readPattern(record.color, `${path}.color`, COLOR, 'a #rrggbb colour', issues);
  const item =
    id !== undefined && names && nation && color !== undefined
      ? { id, names, nation, color }
      : undefined;
  return { id, item };
}

/** Reads a record that must hold a value for every region on the map and for no other key. */
function parseRegionRecord<T>(
  record: Readonly<Record<string, unknown>>,
  path: string,
  regionIds: ReadonlySet<RegionId>,
  noun: string,
  readValue: (value: unknown, path: string) => T | undefined,
  issues: Issues,
): Map<RegionId, T> {
  return parseRecord(record, path, 'region', regionIds, noun, readValue, issues);
}

/** Reads a record that must hold a value for each of `known`, of one `kind`, and for no other key. */
function parseRecord<T>(
  record: Readonly<Record<string, unknown>>,
  path: string,
  kind: 'region' | 'country',
  known: ReadonlySet<string>,
  noun: string,
  readValue: (value: unknown, path: string) => T | undefined,
  issues: Issues,
): Map<string, T> {
  const values = new Map<string, T>();
  for (const [id, value] of Object.entries(record)) {
    const valuePath = `${path}.${id}`;
    if (!known.has(id)) {
      issues.push(
        `${valuePath}: ${kind === 'region' ? 'region is not on the map' : 'country is not of the scenario'}`,
      );
      continue;
    }
    const parsed = readValue(value, valuePath);
    if (parsed !== undefined) values.set(id, parsed);
  }
  for (const id of known) {
    if (!Object.hasOwn(record, id)) issues.push(`${path}: ${kind} "${id}" has no ${noun}`);
  }
  return values;
}

/**
 * Reads the neighbours of every region, each a region on the map that lists it back with a border of
 * the same length.
 */
function parseNeighbours(
  record: Readonly<Record<string, unknown>>,
  regionIds: ReadonlySet<RegionId>,
  issues: Issues,
): Map<RegionId, Borders> {
  const neighbours = parseRegionRecord(
    record,
    'map.neighbours',
    regionIds,
    'neighbours',
    (value, path) => readBorders(value, path, regionIds, issues),
    issues,
  );
  for (const [region, adjacent] of neighbours) {
    for (const [other, length] of adjacent) {
      const back = neighbours.get(other);
      const opposite = back?.get(region);
      if (back && opposite === undefined) {
        issues.push(
          `map.neighbours.${other}: "${region}" lists it as a neighbour, but it does not list "${region}"`,
        );
      } else if (opposite !== undefined && opposite !== length && region < other) {
        issues.push(
          `map.neighbours.${region}.${other}: the border is ${String(length)} long, but ${String(opposite)} from its other side`,
        );
      }
    }
  }
  return neighbours;
}

/** Nothing for a region with a border of no sound length, so that its neighbours are not blamed too. */
function readBorders(
  value: unknown,
  path: string,
  regionIds: ReadonlySet<RegionId>,
  issues: Issues,
): Borders | undefined {
  const record = readObject(value, path, undefined, issues);
  if (!record) return undefined;
  const region = path.slice(path.lastIndexOf('.') + 1);
  const borders = new Map<RegionId, number>();
  let sound = true;
  for (const [other, length] of Object.entries(record)) {
    if (!regionIds.has(other)) {
      issues.push(`${path}: "${other}" is not a region on the map`);
    } else if (other === region) {
      issues.push(`${path}: a region is not its own neighbour`);
    } else if (typeof length === 'number' && Number.isFinite(length) && length > 0) {
      borders.set(other, length);
    } else {
      issues.push(`${path}.${other}: expected a finite positive number, got ${describe(length)}`);
      sound = false;
    }
  }
  return sound ? borders : undefined;
}

function readOwner(
  value: unknown,
  path: string,
  countryIds: ReadonlySet<CountryId>,
  issues: Issues,
): CountryId | undefined {
  if (typeof value === 'string' && countryIds.has(value)) return value;
  issues.push(`${path}: owner ${JSON.stringify(value)} is not a scenario country`);
  return undefined;
}

function readPopulation(value: unknown, path: string, issues: Issues): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value) && value >= 0) return value;
  issues.push(`${path}: expected a finite non-negative number, got ${describe(value)}`);
  return undefined;
}

function readArmy(value: unknown, path: string, issues: Issues): number | undefined {
  if (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0) return value;
  issues.push(`${path}: expected a whole non-negative number, got ${describe(value)}`);
  return undefined;
}

function readWelfare(value: unknown, path: string, issues: Issues): number | undefined {
  if (typeof value === 'number' && value >= WELFARE_LEAST && value <= WELFARE_LIMIT) return value;
  issues.push(
    `${path}: expected a number from ${String(WELFARE_LEAST)} to ${String(WELFARE_LIMIT)}, got ${describe(value)}`,
  );
  return undefined;
}

/** JSON for strings and objects, but `Infinity` rather than JSON's `null`. */
const describe = (value: unknown): string =>
  typeof value === 'number' ? String(value) : JSON.stringify(value);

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
