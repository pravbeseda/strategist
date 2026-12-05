import { describe, expect, it } from 'vitest';

import { needsServiceWorker } from './service-worker';

describe('needsServiceWorker', () => {
  it('holds for a page served over the web', () => {
    expect(
      needsServiceWorker({ location: new URL('https://pravbeseda.github.io/strategist/') }),
    ).toBe(true);
    expect(needsServiceWorker({ location: new URL('http://localhost:8080/') })).toBe(true);
  });

  it('fails in the desktop app', () => {
    expect(needsServiceWorker({ location: new URL('app://strategist/') })).toBe(false);
  });

  it('fails in the mobile apps', () => {
    expect(needsServiceWorker({ location: new URL('capacitor://localhost/') })).toBe(false);
    expect(needsServiceWorker({ location: new URL('https://localhost/'), Capacitor: {} })).toBe(
      false,
    );
  });
});
