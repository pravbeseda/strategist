import { describe, expect, it } from 'vitest';

import { addCrossings } from '../src/crossings.ts';

const land = () =>
  new Map([
    ['kent', new Set(['sussex'])],
    ['sussex', new Set(['kent'])],
    ['picardy', new Set<string>()],
    ['corsica', new Set<string>()],
  ]);

describe('addCrossings', () => {
  it('links the regions of each crossing both ways and leaves the land borders alone', () => {
    const borders = land();

    const { neighbours, issues } = addCrossings(borders, [['kent', 'picardy']]);

    expect(issues).toEqual([]);
    expect(neighbours.get('kent')).toEqual(new Set(['sussex', 'picardy']));
    expect(neighbours.get('picardy')).toEqual(new Set(['kent']));
    expect(neighbours.get('corsica')).toEqual(new Set());
    expect(borders.get('kent')).toEqual(new Set(['sussex']));
  });

  it('rejects a crossing of a region not on the map', () => {
    const { issues } = addCrossings(land(), [['kent', 'atlantis']]);

    expect(issues).toEqual(['crossing kent–atlantis: a region not on the map']);
  });

  it('rejects a crossing between land neighbours', () => {
    const { issues } = addCrossings(land(), [['sussex', 'kent']]);

    expect(issues).toEqual(['crossing sussex–kent: the regions are already neighbours']);
  });

  it('rejects a crossing given twice, in either order', () => {
    const { issues } = addCrossings(land(), [
      ['kent', 'picardy'],
      ['picardy', 'kent'],
    ]);

    expect(issues).toEqual(['crossing picardy–kent: the regions are already neighbours']);
  });
});
