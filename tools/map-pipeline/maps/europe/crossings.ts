import type { Crossing } from '../../src/crossings.ts';

// shortcut: a crossing costs no more than a land border; a naval step makes it dearer.
/**
 * The straits that link every island land mass to the land nearest it, so that a detachment can
 * reach any region. The mainland's own straits, Gibraltar and the Bosporus, already join it through
 * the simplified coasts.
 */
export const CROSSINGS: readonly Crossing[] = [
  // Great Britain and Ireland
  ['south-east-england', 'picardy'], // the Strait of Dover
  ['scottish-lowlands', 'northern-ireland'], // the North Channel
  ['wales', 'leinster'], // the Irish Sea
  // The western Mediterranean
  ['corsica', 'sardinia'], // the Strait of Bonifacio
  ['corsica', 'provence'],
  ['corsica', 'tuscany'],
  ['sicily', 'calabria'], // the Strait of Messina
  ['balearic-islands', 'valencia'],
  // The eastern Mediterranean
  ['crete', 'peloponnese'],
  ['aegean-islands', 'central-greece'],
  ['aegean-islands', 'ionia'],
  ['cyprus', 'cilicia'],
  // The north
  ['zealand', 'jutland'], // the Great Belt
  ['zealand', 'scania'], // the Øresund
  ['faroe-islands', 'scottish-highlands'],
  ['iceland', 'faroe-islands'],
];
