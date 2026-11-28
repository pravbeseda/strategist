import type { Feature } from './geojson.ts';

/** The Natural Earth admin-1 attributes the pipeline reads. */
export interface UnitProperties {
  readonly adm1_code: string;
  readonly adm0_a3: string;
  readonly name: string | null;
  readonly region: string | null;
}

/**
 * One admin-1 unit by code; or the units of a country — all of them, those of one Natural Earth
 * `region`, or those with the given names.
 */
export type UnitSelector =
  | { readonly unit: string }
  | { readonly country: string; readonly region?: string }
  | { readonly country: string; readonly names: readonly string[] };

export interface Exclusion {
  readonly selector: UnitSelector;
  readonly reason: string;
}

export function matchesSelector(selector: UnitSelector, properties: UnitProperties): boolean {
  if ('unit' in selector) return properties.adm1_code === selector.unit;
  if (properties.adm0_a3 !== selector.country) return false;
  if ('names' in selector)
    return properties.name !== null && selector.names.includes(properties.name);
  return selector.region === undefined || properties.region === selector.region;
}

/** Splits admin-1 units into playable land and non-playable background, and reports stale exclusions. */
export function splitUnits<P extends UnitProperties>(
  features: readonly Feature<P>[],
  nonPlayable: readonly Exclusion[],
): { playable: Feature<P>[]; background: Feature<P>[]; issues: string[] } {
  const isBackground = (feature: Feature<P>) =>
    nonPlayable.some(({ selector }) => matchesSelector(selector, feature.properties));
  const issues = nonPlayable.flatMap(({ selector }, index) =>
    features.some((feature) => matchesSelector(selector, feature.properties))
      ? []
      : [`nonPlayable[${String(index)}]: ${JSON.stringify(selector)} matches no admin-1 unit`],
  );
  return {
    playable: features.filter((feature) => !isBackground(feature)),
    background: features.filter(isBackground),
    issues,
  };
}
