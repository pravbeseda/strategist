// Builds the Europe map and its modern scenario into data/: node tools/map-pipeline/src/build.ts
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { loadWorld } from '@strategist/core';
import type { CountryId, MapData, RegionId, Scenario } from '@strategist/core';
import mapshaper from 'mapshaper';

import { ARMY_SHARE } from '../maps/europe/army.ts';
import { COUNTRIES } from '../maps/europe/countries.ts';
import { CROSSINGS } from '../maps/europe/crossings.ts';
import { FRAME, NON_PLAYABLE, PROJECTION } from '../maps/europe/extent.ts';
import { OWNERSHIP } from '../maps/europe/ownership.ts';
import { PATCHES } from '../maps/europe/patches.ts';
import { REGIONS } from '../maps/europe/regions/index.ts';
import { GDP_PER_PERSON, startWelfare } from '../maps/europe/welfare.ts';
import { arcLengths, colourCountries, countryNeighbours, regionNeighbours } from './colours.ts';
import type { TopoRegion } from './colours.ts';
import { addCrossings } from './crossings.ts';
import type { Feature, FeatureCollection } from './geojson.ts';
import { buildPatches } from './patches.ts';
import { distributePopulation } from './population.ts';
import { assignUnits, resolveOwners } from './regions.ts';
import { splitUnits } from './select-units.ts';
import type { UnitProperties } from './select-units.ts';
import { loadFlagFile, loadSource, SOURCES } from './sources.ts';
import type { Source } from './sources.ts';

const ROOT = join(import.meta.dirname, '..', '..', '..');
const MAP_DIR = join(ROOT, 'data', 'maps', 'europe');
const SCENARIO_DIR = join(ROOT, 'data', 'scenarios', 'europe-modern');
const FLAGS_DIR = join(SCENARIO_DIR, 'flags');
const CACHE_DIR = join(import.meta.dirname, '..', '.cache');
/** Vertices closer than this (in projected metres) are simplified away. */
const SIMPLIFY_INTERVAL = 1500;
/** The part of each country's people spread over its land by area rather than over its cities. */
const RURAL_SHARE = 0.3;
const PALETTE = [
  '#d9a066',
  '#9cbf7f',
  '#7fa8d1',
  '#d18a8a',
  '#a891d1',
  '#d9c96b',
  '#74b8aa',
  '#c99bc0',
];

type Properties = Readonly<Record<string, unknown>>;
type Topology = {
  bbox?: number[];
  transform: { scale: number[] };
  arcs: number[][][];
  objects: Record<string, { geometries: (TopoRegion & { properties?: unknown })[] }>;
};

const decoder = new TextDecoder();
const read = async (source: Source) =>
  JSON.parse(decoder.decode(await loadSource(source, CACHE_DIR))) as FeatureCollection<Properties>;
const text = (output: string | Uint8Array | undefined) =>
  typeof output === 'string' ? output : decoder.decode(output);
const collection = <P>(features: readonly Feature<P>[]) => ({
  type: 'FeatureCollection',
  features,
});
const failOn = (issues: readonly string[]) => {
  if (issues.length > 0)
    throw new Error(`The Europe map has ${String(issues.length)} issues:\n${issues.join('\n')}`);
};
const must = <T>(value: T | undefined, what: string): T => {
  if (value === undefined) throw new Error(`The Europe map lacks ${what}`);
  return value;
};
const frameBbox = [FRAME.west, FRAME.south, FRAME.east, FRAME.north].join(',');

const [provinces, countries, disputedAreas, places, flags, flagsLicense] = await Promise.all([
  read(SOURCES.provinces),
  read(SOURCES.countries),
  read(SOURCES.disputedAreas),
  read(SOURCES.places),
  Promise.all(
    COUNTRIES.map(
      async ({ id, flag }) => [id, await loadFlagFile(`flags/${flag}.svg`, CACHE_DIR)] as const,
    ),
  ),
  loadFlagFile('LICENSE.md', CACHE_DIR),
]);
const patches = buildPatches(PATCHES, { countries, disputedAreas });
failOn(patches.issues);

// Pass 1: project, cut the patches out of whatever they overlap, and clip everything to the frame.
// Unit areas are taken in the equal-area projection before the clip (whole countries) and after it
// (the land on the map); every populated place learns the unit it lies in.
const clipped = await mapshaper.applyCommands(
  [
    '-i provinces.json patches.json places.json combine-files',
    `-proj ${PROJECTION} target=*`,
    '-erase target=provinces source=patches',
    '-merge-layers target=provinces,patches name=units force',
    '-filter-fields adm1_code,adm0_a3,name,region target=units',
    '-each "area=this.area" target=units',
    '-o target=units format=json whole-units.json',
    `-clip bbox=${frameBbox} target=units`,
    '-each "area=this.area" target=units',
    '-join target=places source=units fields=adm1_code',
    '-filter-fields ADM0_A3,POP_MAX,adm1_code target=places',
    '-o target=units format=geojson units.json',
    '-o target=places format=json places.json',
  ].join(' '),
  {
    'provinces.json': provinces,
    'patches.json': collection(patches.units),
    'places.json': places,
  },
);
type AreaUnitProperties = UnitProperties & { readonly area: number };
const units = (
  JSON.parse(text(clipped['units.json'])) as FeatureCollection<AreaUnitProperties>
).features.filter((unit) => unit.geometry !== null);
const wholeUnits = JSON.parse(text(clipped['whole-units.json'])) as AreaUnitProperties[];
const placeRows = JSON.parse(text(clipped['places.json'])) as {
  ADM0_A3: string;
  POP_MAX: number | null;
  adm1_code: string | null;
}[];

const { playable, background, issues: splitIssues } = splitUnits(units, NON_PLAYABLE);
const { assignment, issues: assignIssues } = assignUnits(
  playable.map((unit) => unit.properties),
  REGIONS,
);
const { ownership, issues: ownerIssues } = resolveOwners(
  playable.map((unit) => unit.properties),
  assignment,
  OWNERSHIP,
);
const countryIds = new Set(COUNTRIES.map((country) => country.id));
const owners = new Set(Object.values(ownership));
failOn([
  ...splitIssues,
  ...assignIssues,
  ...ownerIssues,
  ...[...owners]
    .filter((id) => !countryIds.has(id))
    .map((id) => `country ${id} owns regions but is not in the country table`),
  ...[...countryIds].filter((id) => !owners.has(id)).map((id) => `country ${id} owns no region`),
]);

// Natural Earth gives population totals per country only; spread them over the regions.
const landCountries = new Set(playable.map((unit) => unit.properties.adm0_a3));
const countryArea = new Map<string, number>();
for (const unit of wholeUnits) {
  countryArea.set(unit.adm0_a3, (countryArea.get(unit.adm0_a3) ?? 0) + unit.area);
}
const countryTotals = new Map(
  countries.features.flatMap(({ properties }) => {
    const code = properties.ADM0_A3;
    const people = properties.POP_EST;
    const area = typeof code === 'string' ? countryArea.get(code) : undefined;
    return typeof code === 'string' && landCountries.has(code) && typeof people === 'number' && area
      ? [[code, { population: people, area }] as const]
      : [];
  }),
);
const { population: regionPopulation, issues: populationIssues } = distributePopulation({
  countries: countryTotals,
  places: placeRows.map((place) => ({
    country: place.ADM0_A3,
    population: Math.max(place.POP_MAX ?? 0, 0),
    region: place.adm1_code === null ? undefined : assignment.get(place.adm1_code),
  })),
  land: playable.map(({ properties }) => ({
    country: properties.adm0_a3,
    region: must(assignment.get(properties.adm1_code), `a region for ${properties.adm1_code}`),
    area: properties.area,
  })),
  ruralShare: RURAL_SHARE,
});
failOn(populationIssues);

// Pass 2: dissolve the units into regions, simplify, and write the topology plus a GeoJSON copy and
// a point inside each region for the preview.
const regionUnits = playable.map((unit) => ({
  ...unit,
  properties: { region: assignment.get(unit.properties.adm1_code) },
}));
const dissolved = await mapshaper.applyCommands(
  [
    '-i regions.json background.json combine-files',
    '-dissolve region target=regions',
    '-dissolve target=background',
    `-simplify interval=${String(SIMPLIFY_INTERVAL)} keep-shapes`,
    '-o target=regions,background format=topojson id-field=region quantization=100000 bbox geometry.topo.json',
    '-o target=regions format=geojson preview-regions.json',
    '-points inner target=regions + name=region-points',
    '-o target=region-points format=geojson region-points.json',
  ].join(' '),
  { 'regions.json': collection(regionUnits), 'background.json': collection(background) },
);
const topology = JSON.parse(text(dissolved['geometry.topo.json'])) as Topology;
// The bbox carries the map frame rather than the extent of the land, which stops short of it.
topology.bbox = [FRAME.west, FRAME.south, FRAME.east, FRAME.north];
for (const object of Object.values(topology.objects)) {
  for (const geometry of object.geometries) delete geometry.properties;
}

const regionAdjacency = regionNeighbours(
  topology.objects.regions?.geometries ?? [],
  arcLengths(topology),
);
const { colours, issues: colourIssues } = colourCountries(
  [...countryIds],
  countryNeighbours(regionAdjacency, ownership),
  PALETTE,
);
failOn(colourIssues);
// The colouring keeps to land borders, so a crossing changes no colour.
const { neighbours, issues: crossingIssues } = addCrossings(regionAdjacency, CROSSINGS);
failOn(crossingIssues);

const map: MapData = {
  regions: REGIONS.map(({ id, names }) => ({ id, names })),
  neighbours: Object.fromEntries(
    REGIONS.map(({ id }) => [
      id,
      Object.fromEntries([...(neighbours.get(id) ?? [])].sort(([a], [b]) => (a < b ? -1 : 1))),
    ]),
  ),
};
const population = Object.fromEntries(
  REGIONS.map(({ id }) => [id, must(regionPopulation[id], `a population for ${id}`)]),
);
const scenario: Scenario = {
  countries: COUNTRIES.map(({ id, names, nation }) => ({
    id,
    names,
    nation,
    color: must(colours[id], `a colour for ${id}`),
  })),
  ownership,
  population,
  army: Object.fromEntries(
    Object.entries(population).map(([id, people]) => [id, Math.round(people * ARMY_SHARE)]),
  ),
  welfare: Object.fromEntries(
    COUNTRIES.map(({ id }) => [id, startWelfare(must(GDP_PER_PERSON[id], `a GDP for ${id}`))]),
  ),
};
loadWorld(map, scenario);
const topologyIds = new Set(
  (topology.objects.regions?.geometries ?? []).map((geometry) => geometry.id),
);
failOn(
  map.regions
    .filter(({ id }) => !topologyIds.has(id))
    .map(({ id }) => `region ${id} has no geometry`),
);

// Preview: regions in their country's colour, thin region borders, thick country borders, and a
// dashed line across each strait.
const previewRegions = JSON.parse(text(dissolved['preview-regions.json'])) as FeatureCollection<{
  region: RegionId;
}>;
const regionPoints = new Map(
  (
    JSON.parse(text(dissolved['region-points.json'])) as {
      features: { properties: { region: RegionId }; geometry: { coordinates: number[] } }[];
    }
  ).features.map(({ properties, geometry }) => [properties.region, geometry.coordinates]),
);
const crossingLines = CROSSINGS.map((crossing) => ({
  type: 'Feature',
  properties: {},
  geometry: {
    type: 'LineString',
    coordinates: crossing.map((region) => must(regionPoints.get(region), `a point in ${region}`)),
  },
}));
const ownerOf = (region: RegionId): CountryId => must(ownership[region], `an owner for ${region}`);
const preview = await mapshaper.applyCommands(
  [
    '-i regions.json background.json combine-files',
    // A layer apart, so that the lines do not cut the coasts they cross into the regions' outlines.
    '-i crossings.json',
    `-rectangle bbox=${frameBbox} name=sea`,
    '-style target=sea fill=#b8d4e3',
    '-style target=background fill=#d9d4c7 stroke=#c4bcaa stroke-width=0.4',
    '-innerlines target=regions + name=region-lines',
    '-style target=region-lines stroke=#ffffff stroke-width=0.5',
    '-dissolve owner target=regions + name=countries',
    '-innerlines target=countries + name=country-lines',
    '-style target=country-lines stroke=#4a4a4a stroke-width=1.2',
    '-style target=crossings stroke=#4a4a4a stroke-width=1.2 stroke-dasharray="4 3"',
    '-o target=sea,background,regions,region-lines,country-lines,crossings format=svg width=2000 preview.svg',
  ].join(' '),
  {
    'regions.json': collection(
      previewRegions.features.map((feature) => ({
        ...feature,
        properties: {
          owner: ownerOf(feature.properties.region),
          fill: colours[ownerOf(feature.properties.region)],
        },
      })),
    ),
    'background.json': collection(background),
    'crossings.json': { type: 'FeatureCollection', features: crossingLines },
  },
);

await mkdir(MAP_DIR, { recursive: true });
// Emptied first, so that a country taken off the table takes its flag along.
await rm(FLAGS_DIR, { recursive: true, force: true });
await mkdir(FLAGS_DIR, { recursive: true });
const json = (value: unknown) => `${JSON.stringify(value, null, 2)}\n`;
await Promise.all([
  writeFile(join(MAP_DIR, 'map.json'), json(map)),
  writeFile(join(MAP_DIR, 'geometry.topo.json'), JSON.stringify(topology)),
  writeFile(join(MAP_DIR, 'preview.svg'), text(preview['preview.svg'])),
  writeFile(join(SCENARIO_DIR, 'scenario.json'), json(scenario)),
  ...flags.map(([id, svg]) => writeFile(join(FLAGS_DIR, `${id}.svg`), svg)),
  writeFile(join(FLAGS_DIR, 'LICENSE.md'), flagsLicense),
]);
console.log(
  `Europe: ${String(map.regions.length)} regions, ${String(scenario.countries.length)} countries, ${String(background.length)} non-playable units`,
);
