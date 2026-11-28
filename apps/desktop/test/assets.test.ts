import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { assetPath } from '../src/assets.ts';

const root = join('/', 'app', 'client');

describe('assetPath', () => {
  it('serves index.html for the root', () => {
    expect(assetPath(root, 'app://strategist/')).toBe(join(root, 'index.html'));
  });

  it('maps a path to the file under the root', () => {
    expect(assetPath(root, 'app://strategist/data/maps/europe/map.json')).toBe(
      join(root, 'data', 'maps', 'europe', 'map.json'),
    );
  });

  it('decodes escaped characters', () => {
    expect(assetPath(root, 'app://strategist/i18n/en%20gb.json')).toBe(
      join(root, 'i18n', 'en gb.json'),
    );
  });

  it('refuses a path that escapes the root', () => {
    expect(assetPath(root, 'app://strategist/..%2F..%2Fsecret.txt')).toBeUndefined();
  });

  it('refuses a malformed escape', () => {
    expect(assetPath(root, 'app://strategist/%E0%A4%A')).toBeUndefined();
  });
});
