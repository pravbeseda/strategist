import type { CountryId, LocalizedNames, RegionId } from '@strategist/core';

import { matchesSelector } from './select-units.ts';
import type { UnitProperties, UnitSelector } from './select-units.ts';

export interface RegionDefinition {
  readonly id: RegionId;
  readonly names: LocalizedNames;
  readonly units: readonly UnitSelector[];
}

/** Who owns what on the start map, where it differs from Natural Earth's `adm0_a3`. */
export interface OwnershipOverrides {
  /** Natural Earth entity → country, e.g. `KOS` → `YUG`, or `PSX` → its ISO code `PSE`. */
  readonly countries: Readonly<Record<string, CountryId>>;
  /** Admin-1 unit → country, e.g. Crimea → `UKR`. Wins over `countries`. */
  readonly units: Readonly<Record<string, CountryId>>;
}

// Shorthands that keep the hand-written region tables readable.
export const region = (
  id: RegionId,
  en: string,
  ru: string,
  ...units: UnitSelector[]
): RegionDefinition => ({ id, names: { en, ru }, units });
export const named = (country: string, ...names: string[]): UnitSelector => ({ country, names });
export const neRegion = (country: string, region: string): UnitSelector => ({ country, region });
export const whole = (country: string): UnitSelector => ({ country });
export const unitCode = (unit: string): UnitSelector => ({ unit });

const label = (unit: UnitProperties) => `${unit.adm1_code} (${unit.name ?? 'unnamed'})`;

/** Maps every unit (by `adm1_code`) to the one region that claims it, reporting every gap and overlap. */
export function assignUnits(
  units: readonly UnitProperties[],
  regions: readonly RegionDefinition[],
): { assignment: Map<string, RegionId>; issues: string[] } {
  const assignment = new Map<string, RegionId>();
  const issues: string[] = [];

  for (const region of regions) {
    for (const selector of region.units) {
      const matched = units.filter((unit) => matchesSelector(selector, unit));
      if (matched.length === 0 && !('names' in selector)) {
        issues.push(`region "${region.id}": ${JSON.stringify(selector)} matches no unit`);
      }
      for (const unit of matched) {
        const owner = assignment.get(unit.adm1_code);
        if (owner === undefined) assignment.set(unit.adm1_code, region.id);
        else
          issues.push(`region "${region.id}": unit ${label(unit)} is already in region "${owner}"`);
      }
      if ('names' in selector) {
        for (const name of selector.names) {
          if (!matched.some((unit) => unit.name === name)) {
            issues.push(`region "${region.id}": no ${selector.country} unit is named "${name}"`);
          }
        }
      }
    }
  }
  for (const unit of units) {
    if (!assignment.has(unit.adm1_code)) issues.push(`unit ${label(unit)} belongs to no region`);
  }
  return { assignment, issues };
}

/** Gives each region the single country its units belong to once the overrides are applied. */
export function resolveOwners(
  units: readonly UnitProperties[],
  assignment: ReadonlyMap<string, RegionId>,
  overrides: OwnershipOverrides,
): { ownership: Record<RegionId, CountryId>; issues: string[] } {
  const countriesByRegion = new Map<RegionId, Set<CountryId>>();
  for (const unit of units) {
    const region = assignment.get(unit.adm1_code);
    if (region === undefined) continue;
    const country =
      overrides.units[unit.adm1_code] ?? overrides.countries[unit.adm0_a3] ?? unit.adm0_a3;
    countriesByRegion.set(region, (countriesByRegion.get(region) ?? new Set()).add(country));
  }

  const ownership: Record<RegionId, CountryId> = {};
  const issues: string[] = [];
  for (const [region, countries] of countriesByRegion) {
    const [country, ...others] = [...countries].sort();
    if (country === undefined) continue;
    if (others.length > 0)
      issues.push(`region "${region}" mixes countries: ${[...countries].sort().join(', ')}`);
    else ownership[region] = country;
  }
  return { ownership, issues };
}
