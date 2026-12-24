import { describe, expect, it } from 'vitest';

import { addCrossings, CROSSING_LENGTH } from '../src/crossings.ts';

const land = () =>
  new Map([
    ['kent', new Map([['sussex', 60]])],
    ['sussex', new Map([['kent', 60]])],
    ['picardy', new Map<string, number>()],
    ['corsica', new Map<string, number>()],
  ]);

describe('addCrossings', () => {
  it('links the regions of each crossing both ways by one length and leaves the land borders alone', () => {
    const borders = land();

    const { neighbours, issues } = addCrossings(borders, [['kent', 'picardy']]);

    expect(issues).toEqual([]);
    expect(neighbours.get('kent')).toEqual(
      new Map([
        ['sussex', 60],
        ['picardy', CROSSING_LENGTH],
      ]),
    );
    expect(neighbours.get('picardy')).toEqual(new Map([['kent', CROSSING_LENGTH]]));
    expect(neighbours.get('corsica')).toEqual(new Map());
    expect(borders.get('kent')).toEqual(new Map([['sussex', 60]]));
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
