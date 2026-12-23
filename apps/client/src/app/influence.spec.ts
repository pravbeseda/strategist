import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';

import { influenceColour, InfluenceStore } from './influence';

describe('influenceColour', () => {
  it('goes from pale to dark as the people like the player better', () => {
    const light = (attitude: number) =>
      [1, 3, 5].reduce(
        (sum, at) => sum + parseInt(influenceColour(attitude).slice(at, at + 2), 16),
        0,
      );

    expect(influenceColour(0)).toBe('#f4f0e6');
    expect(influenceColour(100)).toBe('#311b78');
    expect(light(0)).toBeGreaterThan(light(30));
    expect(light(30)).toBeGreaterThan(light(60));
    expect(light(60)).toBeGreaterThan(light(100));
  });
});

describe('InfluenceStore', () => {
  it('starts with the countries, and goes to the influence and back', () => {
    const influence = TestBed.inject(InfluenceStore);

    expect(influence.shown()).toBe(false);
    influence.toggle();
    expect(influence.shown()).toBe(true);
    influence.toggle();
    expect(influence.shown()).toBe(false);
  });
});
