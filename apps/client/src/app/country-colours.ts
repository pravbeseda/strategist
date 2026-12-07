import type { CountryId, RegionId, World } from '@strategist/core';

/**
 * How much darker than its colour a country is drawn, by its place among the neighbours of that
 * colour: the first keeps the colour.
 * shortcut: a fifth such neighbour repeats the fourth shade, give it one when a game shows five.
 */
const SHADES = [0, 0.25, 0.45, 0.65];

/**
 * The colour each country is drawn in: its own, or a darker shade of it where it shares a land
 * border with a country of the same colour, so that the two stay apart. Of such neighbours the
 * player's country keeps its colour, then the one that started the scenario with more regions.
 */
export function countryColours(
  world: World,
  ownership: ReadonlyMap<RegionId, CountryId>,
  borders: ReadonlyMap<RegionId, readonly RegionId[]>,
  player: CountryId | undefined,
): Map<CountryId, string> {
  const colour = (country: CountryId) => world.countries.get(country)?.color;
  const twins = new Map<CountryId, Set<CountryId>>();
  for (const [region, country] of ownership) {
    for (const other of borders.get(region) ?? []) {
      const neighbour = ownership.get(other);
      if (neighbour === undefined || neighbour === country) continue;
      if (colour(neighbour) !== colour(country)) continue;
      twins.set(country, (twins.get(country) ?? new Set<CountryId>()).add(neighbour));
    }
  }
  const started = new Map<CountryId, number>();
  for (const country of world.ownership.values()) {
    started.set(country, (started.get(country) ?? 0) + 1);
  }
  const seniority = [...twins.keys()].sort(
    (a, b) =>
      Number(b === player) - Number(a === player) ||
      (started.get(b) ?? 0) - (started.get(a) ?? 0) ||
      a.localeCompare(b),
  );
  const places = new Map<CountryId, number>();
  for (const country of seniority) {
    const taken = new Set([...(twins.get(country) ?? [])].map((twin) => places.get(twin)));
    let place = 0;
    while (taken.has(place)) place += 1;
    places.set(country, place);
  }
  return new Map(
    [...world.countries].map(([id, { color }]) => {
      const shade = SHADES[Math.min(places.get(id) ?? 0, SHADES.length - 1)] ?? 0;
      return [id, shade === 0 ? color : darken(color, shade)];
    }),
  );
}

/** `colour`, a `#rrggbb`, a `share` of the way to black. */
function darken(colour: string, share: number): string {
  const channels = [1, 3, 5].map((at) =>
    Math.round(parseInt(colour.slice(at, at + 2), 16) * (1 - share)),
  );
  return `#${channels.map((channel) => channel.toString(16).padStart(2, '0')).join('')}`;
}
