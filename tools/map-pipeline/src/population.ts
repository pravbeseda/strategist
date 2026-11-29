import type { RegionId } from '@strategist/core';

/** A whole Natural Earth country, inside the map frame and beyond it. */
export interface CountryTotal {
  readonly population: number;
  readonly area: number;
}

export interface PopulationInput {
  /** The countries with land on the map, by Natural Earth's `adm0_a3`. */
  readonly countries: ReadonlyMap<string, CountryTotal>;
  /** Populated places with the region each lies in, if any; places of other countries are ignored. */
  readonly places: readonly {
    readonly country: string;
    readonly population: number;
    readonly region: RegionId | undefined;
  }[];
  /** The playable land in pieces, each in one region and one country. */
  readonly land: readonly {
    readonly country: string;
    readonly region: RegionId;
    readonly area: number;
  }[];
  /** The part of a country's people spread over its land by area rather than over its places. */
  readonly ruralShare: number;
}

/**
 * Splits each country's population into an urban part, shared among its places by their size, and
 * a rural part, spread over its land by area; a region gets the shares that lie inside it.
 */
export function distributePopulation(input: PopulationInput): {
  readonly population: Readonly<Record<RegionId, number>>;
  readonly issues: readonly string[];
} {
  const { countries, places, land, ruralShare } = input;
  const placeTotals = new Map<string, number>();
  for (const place of places) {
    placeTotals.set(place.country, (placeTotals.get(place.country) ?? 0) + place.population);
  }

  const population = new Map<RegionId, number>();
  const add = (region: RegionId, people: number) => {
    population.set(region, (population.get(region) ?? 0) + people);
  };

  for (const place of places) {
    const total = countries.get(place.country);
    const placeTotal = placeTotals.get(place.country) ?? 0;
    if (place.region === undefined || !total || placeTotal <= 0) continue;
    add(place.region, (total.population * (1 - ruralShare) * place.population) / placeTotal);
  }

  const missing = new Set<string>();
  for (const piece of land) {
    const total = countries.get(piece.country);
    if (!total) {
      missing.add(piece.country);
      continue;
    }
    const share = (placeTotals.get(piece.country) ?? 0) > 0 ? ruralShare : 1;
    add(piece.region, (total.population * share * piece.area) / total.area);
  }

  return {
    population: Object.fromEntries(
      [...population].map(([region, people]) => [region, Math.round(people)]),
    ),
    issues: [...missing].map(
      (code) => `country ${code} has land on the map but no population total`,
    ),
  };
}
