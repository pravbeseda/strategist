import type { OwnershipOverrides } from '../../src/regions.ts';

const all = (country: string, ...entities: string[]) =>
  Object.fromEntries(entities.map((entity) => [entity, country]));

export const OWNERSHIP: OwnershipOverrides = {
  countries: {
    // Merged into larger countries, chosen by the owner
    ...all('YUG', 'SVN', 'HRV', 'BIH', 'SRB', 'KOS', 'MNE', 'MKD'),
    ...all('CSK', 'CZE', 'SVK'),
    ...all('BEL', 'LUX'),
    ...all('MRT', 'SAH', 'MLI'),
    // A united Cyprus, including the UK sovereign base areas
    ...all('CYP', 'CYN', 'CNM', 'WSB', 'ESB'),
    // Palestine by its ISO code
    PSX: 'PSE',
    // Microstates, tiny territories and dependencies, absorbed by their neighbours
    ...all('ESP', 'GIB', 'AND'),
    ...all('FRA', 'MCO'),
    ...all('ITA', 'SMR', 'VAT'),
    ...all('CHE', 'LIE'),
    ...all('DNK', 'FRO'),
    ...all('FIN', 'ALD'),
    ...all('GBR', 'IMN', 'JEY', 'GGY'),
  },
  units: {
    // Ukraine within its 1991 borders: Natural Earth lists Crimea and Sevastopol under Russia.
    'RUS-283': 'UKR',
    'RUS-5482': 'UKR',
    // The clipped edge of Qostanay, surrounded by Russia
    'KAZ-3196': 'RUS',
  },
};
