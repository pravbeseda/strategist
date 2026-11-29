export const SUPPORTED_LOCALES = ['en', 'ru'] as const;

export type Locale = (typeof SUPPORTED_LOCALES)[number];

export type LocalizedNames = Readonly<Record<Locale, string>>;

/** Lowercase ASCII kebab-case slug without a country prefix, e.g. `brittany`. */
export type RegionId = string;

/** ISO 3166-1 alpha-3 code: a current one (`FRA`) or the withdrawn one of a historical state (`YUG`). */
export type CountryId = string;

export interface Region {
  readonly id: RegionId;
  readonly names: LocalizedNames;
}

export interface Country {
  readonly id: CountryId;
  readonly names: LocalizedNames;
  /** `#rrggbb` */
  readonly color: string;
}

export type Quarter = 1 | 2 | 3 | 4;

/** A point in game time; one turn is one quarter. */
export interface GameDate {
  readonly year: number;
  readonly quarter: Quarter;
}

/** The content of a map's `map.json`. */
export interface MapData {
  readonly regions: readonly Region[];
}

/** The content of a scenario's `scenario.json`. */
export interface Scenario {
  readonly countries: readonly Country[];
  readonly ownership: Readonly<Record<RegionId, CountryId>>;
  readonly start: GameDate;
  /** People living in each region at the start. */
  readonly population: Readonly<Record<RegionId, number>>;
}

export interface World {
  readonly regions: ReadonlyMap<RegionId, Region>;
  readonly countries: ReadonlyMap<CountryId, Country>;
  readonly ownership: ReadonlyMap<RegionId, CountryId>;
  readonly start: GameDate;
  readonly population: ReadonlyMap<RegionId, number>;
}
