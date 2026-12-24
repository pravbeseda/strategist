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
  /** Its people, named in the plural: `Estonians`, `эстонцы`. */
  readonly nation: LocalizedNames;
  /** `#rrggbb` */
  readonly color: string;
}

/** The content of a map's `map.json`. */
export interface MapData {
  readonly regions: readonly Region[];
  /**
   * The regions each region shares a land border or a sea crossing with, and the length of that
   * border, in kilometres.
   */
  readonly neighbours: Readonly<Record<RegionId, Readonly<Record<RegionId, number>>>>;
}

/** The content of a scenario's `scenario.json`. */
export interface Scenario {
  readonly countries: readonly Country[];
  readonly ownership: Readonly<Record<RegionId, CountryId>>;
  /** People living in each region at the start. */
  readonly population: Readonly<Record<RegionId, number>>;
  /** Soldiers of each region's owner standing in it at the start. */
  readonly army: Readonly<Record<RegionId, number>>;
  /** The welfare of each country's people at the start, from 1 to 100. */
  readonly welfare: Readonly<Record<CountryId, number>>;
}

export interface World {
  readonly regions: ReadonlyMap<RegionId, Region>;
  readonly countries: ReadonlyMap<CountryId, Country>;
  readonly ownership: ReadonlyMap<RegionId, CountryId>;
  readonly population: ReadonlyMap<RegionId, number>;
  readonly army: ReadonlyMap<RegionId, number>;
  readonly welfare: ReadonlyMap<CountryId, number>;
  readonly neighbours: ReadonlyMap<RegionId, ReadonlySet<RegionId>>;
  /** The part each neighbour of a region has in its border with all of them, the coast left out. */
  readonly borderShares: ReadonlyMap<RegionId, ReadonlyMap<RegionId, number>>;
}
