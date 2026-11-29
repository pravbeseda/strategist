import { loadWorld } from '@strategist/core';

/** A one-region world for component tests. */
export const TEST_WORLD = loadWorld(
  { regions: [{ id: 'brittany', names: { en: 'Brittany', ru: 'Бретань' } }] },
  {
    countries: [{ id: 'FRA', names: { en: 'France', ru: 'Франция' }, color: '#7fa8d1' }],
    ownership: { brittany: 'FRA' },
    population: { brittany: 3_400_000 },
  },
);
