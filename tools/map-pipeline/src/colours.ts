import type { CountryId, RegionId } from '@strategist/core';

/** A region geometry of a TopoJSON topology: rings of arc indices, `~i` for arc `i` reversed. */
export type TopoRegion =
  | {
      readonly id: RegionId;
      readonly type: 'Polygon';
      readonly arcs: readonly (readonly number[])[];
    }
  | {
      readonly id: RegionId;
      readonly type: 'MultiPolygon';
      readonly arcs: readonly (readonly (readonly number[])[])[];
    };

/**
 * The length in kilometres of each arc of a quantized TopoJSON topology in projected metres: its
 * first point stands on the grid of the transform, and each further one is a step from the last.
 */
export function arcLengths(topology: {
  readonly transform: { readonly scale: readonly number[] };
  readonly arcs: readonly (readonly (readonly number[])[])[];
}): number[] {
  const [across = 0, down = 0] = topology.transform.scale;
  return topology.arcs.map(
    (arc) =>
      arc.slice(1).reduce((sum, [x = 0, y = 0]) => sum + Math.hypot(x * across, y * down), 0) /
      1000,
  );
}

/**
 * Regions sharing a border arc are neighbours; regions across the sea are not. Each neighbour comes
 * with the length of the border, the `lengths` of the arcs shared, in whole kilometres and at least 1.
 */
export function regionNeighbours(
  regions: readonly TopoRegion[],
  lengths: readonly number[],
): Map<RegionId, Map<RegionId, number>> {
  const regionsByArc = new Map<number, RegionId[]>();
  for (const region of regions) {
    const rings = region.type === 'Polygon' ? region.arcs : region.arcs.flat();
    for (const arc of new Set(rings.flat().map((index) => (index < 0 ? ~index : index)))) {
      regionsByArc.set(arc, [...(regionsByArc.get(arc) ?? []), region.id]);
    }
  }
  const borders = new Map(regions.map((region) => [region.id, new Map<RegionId, number>()]));
  for (const [arc, sharing] of regionsByArc) {
    for (const a of sharing) {
      const border = borders.get(a);
      for (const b of sharing) {
        if (a !== b) border?.set(b, (border.get(b) ?? 0) + (lengths[arc] ?? 0));
      }
    }
  }
  return new Map(
    [...borders].map(([region, border]) => [
      region,
      new Map([...border].map(([other, length]) => [other, Math.max(1, Math.round(length))])),
    ]),
  );
}

export function countryNeighbours(
  regions: ReadonlyMap<RegionId, ReadonlyMap<RegionId, number>>,
  ownership: Readonly<Record<RegionId, CountryId>>,
): Map<CountryId, Set<CountryId>> {
  const neighbours = new Map<CountryId, Set<CountryId>>();
  for (const [region, adjacent] of regions) {
    const country = ownership[region];
    if (country === undefined) continue;
    const linked = neighbours.get(country) ?? new Set<CountryId>();
    neighbours.set(country, linked);
    for (const other of adjacent.keys()) {
      const otherCountry = ownership[other];
      if (otherCountry !== undefined && otherCountry !== country) linked.add(otherCountry);
    }
  }
  return neighbours;
}

/**
 * Greedy colouring, most-connected countries first, so that neighbours never share a colour. Each
 * country takes the least-used colour its neighbours allow, which spreads the whole palette.
 */
export function colourCountries(
  countries: readonly CountryId[],
  neighbours: ReadonlyMap<CountryId, ReadonlySet<CountryId>>,
  palette: readonly string[],
): { colours: Record<CountryId, string>; issues: string[] } {
  const degree = (country: CountryId) => neighbours.get(country)?.size ?? 0;
  const order = [...countries].sort((a, b) => degree(b) - degree(a) || a.localeCompare(b));
  const colours: Record<CountryId, string> = {};
  const uses = new Map(palette.map((colour) => [colour, 0]));
  const issues: string[] = [];
  for (const country of order) {
    const taken = new Set([...(neighbours.get(country) ?? [])].map((other) => colours[other]));
    const colour = palette
      .filter((candidate) => !taken.has(candidate))
      .reduce<string | undefined>(
        (best, candidate) =>
          best === undefined || (uses.get(candidate) ?? 0) < (uses.get(best) ?? 0)
            ? candidate
            : best,
        undefined,
      );
    if (colour === undefined) {
      issues.push(`country ${country}: the ${String(palette.length)}-colour palette runs out`);
    } else {
      colours[country] = colour;
      uses.set(colour, (uses.get(colour) ?? 0) + 1);
    }
  }
  return { colours, issues };
}
