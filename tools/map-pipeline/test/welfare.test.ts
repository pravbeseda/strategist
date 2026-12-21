import { describe, expect, it } from 'vitest';

import { startWelfare } from '../maps/europe/welfare.ts';

describe('startWelfare', () => {
  it('goes by the root of the GDP a person, in whole numbers up to 100', () => {
    expect(startWelfare(100_000)).toBe(100);
    expect(startWelfare(25_000)).toBe(50);
    expect(startWelfare(42_358)).toBe(65);
    expect(startWelfare(127_460)).toBe(100);
  });
});
