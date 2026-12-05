// Renders the app icon, ICONS.app, into the images in public/icons that the manifest and index.html
// name. Run it after changing the icon; it uses Playwright's Chromium, as the smoke tests do.
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

import { chromium } from '@playwright/test';

import { ICONS } from '../src/app/icons.ts';

const target = new URL('../public/icons/', import.meta.url);

/** A full-bleed image leaves its shape to the platform: Android masks it, iOS rounds it. */
const IMAGES = [
  { name: 'favicon.png', size: 32, fullBleed: false },
  { name: 'apple-touch-icon.png', size: 180, fullBleed: true },
  { name: 'icon-192.png', size: 192, fullBleed: false },
  { name: 'icon-512.png', size: 512, fullBleed: false },
  { name: 'maskable-512.png', size: 512, fullBleed: true },
];

// The glyph fills 62% of the square and stays inside the circle a maskable icon keeps.
function svg(size: number, fullBleed: boolean): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${String(size)}" height="${String(size)}" viewBox="0 0 512 512" style="display:block">
  <linearGradient id="bg" x2="0" y2="1"><stop offset="0" stop-color="#2f6fb0"/><stop offset="1" stop-color="#1b3f66"/></linearGradient>
  <rect width="512" height="512" rx="${fullBleed ? '0' : '112'}" fill="url(#bg)"/>
  <path transform="translate(97 97) scale(0.62)" fill="#efe9dc" d="${ICONS.app.path}"/>
</svg>`;
}

await mkdir(target, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage();
for (const { name, size, fullBleed } of IMAGES) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<body style="margin:0">${svg(size, fullBleed)}</body>`);
  await page.screenshot({ path: fileURLToPath(new URL(name, target)), omitBackground: true });
}
await browser.close();
