import type { Feature, FeatureCollection } from './geojson.ts';
import type { UnitProperties } from './select-units.ts';

export interface GeometryPatch {
  /** The pseudo `adm1_code` the patch gets, e.g. `patch:golan-heights`. */
  readonly code: string;
  /** The Natural Earth entity the patch belongs to before ownership overrides. */
  readonly adm0: string;
  readonly name: string;
  /** The feature in a Natural Earth layer whose geometry the patch takes. */
  readonly from: {
    readonly layer: 'countries' | 'disputedAreas';
    readonly field: string;
    readonly value: string;
  };
}

/** Builds the patch units from their source layers, reporting patches whose source is missing. */
export function buildPatches(
  patches: readonly GeometryPatch[],
  layers: Readonly<
    Record<GeometryPatch['from']['layer'], FeatureCollection<Readonly<Record<string, unknown>>>>
  >,
): { units: Feature<UnitProperties>[]; issues: string[] } {
  const units: Feature<UnitProperties>[] = [];
  const issues: string[] = [];
  for (const patch of patches) {
    const { layer, field, value } = patch.from;
    const source = layers[layer].features.find((feature) => feature.properties[field] === value);
    if (!source?.geometry) {
      issues.push(`patch ${patch.code}: no ${layer} feature with ${field} = "${value}"`);
      continue;
    }
    units.push({
      type: 'Feature',
      properties: { adm1_code: patch.code, adm0_a3: patch.adm0, name: patch.name, region: null },
      geometry: source.geometry,
    });
  }
  return { units, issues };
}
