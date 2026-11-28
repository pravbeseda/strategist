import { readFileSync } from 'node:fs';

import { _electron as electron, expect, test } from '@playwright/test';

import { executablePath } from '../scripts/paths.ts';

const map = JSON.parse(
  readFileSync(new URL('../../../data/maps/europe/map.json', import.meta.url), 'utf8'),
) as { regions: unknown[] };

test('the packaged app opens and draws the map', async () => {
  const app = await electron.launch({
    executablePath,
    // Playwright turns the sandbox off on Linux unless asked; players run with it.
    chromiumSandbox: true,
    args: [
      // Chromium's automatic software WebGL fallback is deprecated; GPU-less CI runners need it.
      '--enable-unsafe-swiftshader',
      '--use-angle=swiftshader',
      '--lang=en-US',
      // A fresh profile: the machine's own one may hold a language chosen in the app.
      `--user-data-dir=${test.info().outputPath('profile')}`,
    ],
  });
  try {
    const window = await app.firstWindow();
    const host = window.locator('app-map-host');

    await expect(host).toHaveAttribute('data-map-ready', 'true', { timeout: 30_000 });
    // The map data and the translations both arrive through the app scheme.
    await expect(host).toHaveAttribute('data-region-count', String(map.regions.length));
    await expect(window.locator('app-region-panel')).toContainText('Select a region on the map');
  } finally {
    await app.close();
  }
});
