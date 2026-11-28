import { describe, expect, it } from 'vitest';

import { assignUnits, resolveOwners } from '../src/regions.ts';
import type { RegionDefinition } from '../src/regions.ts';
import type { UnitProperties } from '../src/select-units.ts';

const unit = (
  adm1_code: string,
  adm0_a3: string,
  name: string,
  region: string | null = null,
): UnitProperties => ({ adm1_code, adm0_a3, name, region });

const finistere = unit('FRA-1', 'FRA', 'Finistère', 'Bretagne');
const morbihan = unit('FRA-2', 'FRA', 'Morbihan', 'Bretagne');
const var_ = unit('FRA-3', 'FRA', 'Var');
const monaco = unit('MCO-1', 'MCO', 'Monaco');
const crimea = unit('RUS-283', 'RUS', 'Crimea');
const kherson = unit('UKR-1', 'UKR', 'Kherson');

const names = (en: string) => ({ en, ru: en });

describe('assignUnits', () => {
  const regions: RegionDefinition[] = [
    { id: 'brittany', names: names('Brittany'), units: [{ country: 'FRA', region: 'Bretagne' }] },
    {
      id: 'provence',
      names: names('Provence'),
      units: [{ country: 'FRA', names: ['Var'] }, { country: 'MCO' }],
    },
  ];

  it('assigns every unit to the region whose selectors match it', () => {
    const { assignment, issues } = assignUnits([finistere, morbihan, var_, monaco], regions);

    expect(Object.fromEntries(assignment)).toEqual({
      'FRA-1': 'brittany',
      'FRA-2': 'brittany',
      'FRA-3': 'provence',
      'MCO-1': 'provence',
    });
    expect(issues).toEqual([]);
  });

  it('reports unassigned units, units claimed twice, and selectors or names that match nothing', () => {
    const overlapping: RegionDefinition[] = [
      ...regions,
      { id: 'var', names: names('Var'), units: [{ country: 'FRA', names: ['Var', 'Varr'] }] },
      { id: 'atlantis', names: names('Atlantis'), units: [{ unit: 'ATL-1' }] },
    ];

    expect(assignUnits([finistere, morbihan, var_, crimea], overlapping).issues).toEqual([
      'region "provence": {"country":"MCO"} matches no unit',
      'region "var": unit FRA-3 (Var) is already in region "provence"',
      'region "var": no FRA unit is named "Varr"',
      'region "atlantis": {"unit":"ATL-1"} matches no unit',
      'unit RUS-283 (Crimea) belongs to no region',
    ]);
  });
});

describe('resolveOwners', () => {
  const owners = {
    countries: { MCO: 'FRA' },
    units: { 'RUS-283': 'UKR' },
  };

  it('gives each region the country of its units, after the ownership overrides', () => {
    const assignment = new Map([
      ['FRA-3', 'provence'],
      ['MCO-1', 'provence'],
      ['RUS-283', 'taurida'],
      ['UKR-1', 'taurida'],
    ]);

    const { ownership, issues } = resolveOwners(
      [var_, monaco, crimea, kherson],
      assignment,
      owners,
    );

    expect(ownership).toEqual({ provence: 'FRA', taurida: 'UKR' });
    expect(issues).toEqual([]);
  });

  it('reports a region whose units belong to different countries', () => {
    const assignment = new Map([
      ['FRA-3', 'riviera'],
      ['UKR-1', 'riviera'],
    ]);

    expect(resolveOwners([var_, kherson], assignment, owners).issues).toEqual([
      'region "riviera" mixes countries: FRA, UKR',
    ]);
  });
});
