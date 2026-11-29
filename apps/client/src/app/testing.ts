import { loadWorld } from '@strategist/core';

/** A one-region world for component tests. */
export const TEST_WORLD = loadWorld(
  { regions: [{ id: 'brittany', names: { en: 'Brittany', ru: 'Бретань' } }] },
  {
    countries: [{ id: 'FRA', names: { en: 'France', ru: 'Франция' }, color: '#7fa8d1' }],
    ownership: { brittany: 'FRA' },
    start: { year: 2020, quarter: 1 },
    population: { brittany: 3_400_000 },
  },
);
