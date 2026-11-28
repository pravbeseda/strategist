import { describe, expect, it } from 'vitest';

import type { Feature } from '../src/geojson.ts';
import { matchesSelector, splitUnits } from '../src/select-units.ts';
import type { UnitProperties } from '../src/select-units.ts';

function unit(
  adm1_code: string,
  adm0_a3: string,
  region: string | null = null,
): Feature<UnitProperties> {
  return {
    type: 'Feature',
    properties: { adm1_code, adm0_a3, name: adm1_code, region },
    geometry: null,
  };
}

const valletta = unit('MLT-1', 'MLT');
const gozo = unit('MLT-2', 'MLT');
const moscow = unit('RUS-1', 'RUS', 'Central');
const sverdlovsk = unit('RUS-2', 'RUS', 'Urals');

const codes = (features: readonly Feature<UnitProperties>[]) =>
  features.map((feature) => feature.properties.adm1_code);

describe('matchesSelector', () => {
  it('matches a unit by code, a whole country, a Natural Earth region or unit names', () => {
    expect(matchesSelector({ country: 'RUS', names: ['RUS-1'] }, moscow.properties)).toBe(true);
    expect(matchesSelector({ country: 'RUS', names: ['RUS-1'] }, sverdlovsk.properties)).toBe(
      false,
    );
    expect(matchesSelector({ unit: 'RUS-1' }, moscow.properties)).toBe(true);
    expect(matchesSelector({ unit: 'RUS-1' }, sverdlovsk.properties)).toBe(false);
    expect(matchesSelector({ country: 'RUS' }, sverdlovsk.properties)).toBe(true);
    expect(matchesSelector({ country: 'RUS', region: 'Urals' }, sverdlovsk.properties)).toBe(true);
    expect(matchesSelector({ country: 'RUS', region: 'Urals' }, moscow.properties)).toBe(false);
  });
});

describe('splitUnits', () => {
  it('separates non-playable units from playable ones', () => {
    const nonPlayable = [{ selector: { country: 'MLT' }, reason: 'tiny island state' }];

    const { playable, background, issues } = splitUnits(
      [valletta, moscow, gozo, sverdlovsk],
      nonPlayable,
    );

    expect(codes(playable)).toEqual(['RUS-1', 'RUS-2']);
    expect(codes(background)).toEqual(['MLT-1', 'MLT-2']);
    expect(issues).toEqual([]);
  });

  it('reports non-playable selectors that match nothing', () => {
    const nonPlayable = [
      { selector: { country: 'MLT' }, reason: 'tiny island state' },
      { selector: { unit: 'MLT-9' }, reason: 'typo' },
    ];

    expect(splitUnits([valletta], nonPlayable).issues).toEqual([
      'nonPlayable[1]: {"unit":"MLT-9"} matches no admin-1 unit',
    ]);
  });
});
