import { readFileSync } from 'node:fs';

import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const map = JSON.parse(
  readFileSync(new URL('../../../data/maps/europe/map.json', import.meta.url), 'utf8'),
) as { regions: unknown[] };

interface Point {
  x: number;
  y: number;
}

declare global {
  interface Window {
    strategistMap?: {
      regionScreenPoint(region: string): Point | undefined;
      hoveredRegion(): string | undefined;
      visibleMarkers(): string[];
    };
  }
}

async function pick(page: Page, region: string, isMobile: boolean): Promise<void> {
  const point = await page.evaluate((id) => window.strategistMap?.regionScreenPoint(id), region);
  if (!point) throw new Error(`region ${region} has no point on screen`);
  if (isMobile) await page.touchscreen.tap(point.x, point.y);
  else await page.mouse.click(point.x, point.y);
}

async function visibleMarkers(page: Page): Promise<string[]> {
  return page.evaluate(() => window.strategistMap?.visibleMarkers() ?? []);
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('app-map-host[data-map-ready]')).toBeAttached({ timeout: 30_000 });
});

test('draws every region and selects the one under a click or tap', async ({ page, isMobile }) => {
  await expect(page.locator('app-map-host')).toHaveAttribute(
    'data-region-count',
    String(map.regions.length),
  );

  // Bohemia lies near the map's centre, so it is on screen in the starting view on any device.
  await pick(page, 'bohemia', isMobile);

  await expect(page.locator('app-region-panel')).toContainText('Bohemia');
  await expect(page.locator('app-region-panel')).toContainText('Czechoslovakia');
  await expect(page.locator('app-region-panel .army')).toHaveText(/^Army: [\d,]+$/);
});

test("shows no armies in the starting overview but the selected region's", async ({
  page,
  isMobile,
}) => {
  expect(await visibleMarkers(page)).toEqual([]);

  await pick(page, 'alsace', isMobile);

  await expect(page.locator('app-region-panel')).toContainText('Alsace');
  expect(await visibleMarkers(page)).toEqual(['alsace']);
});

test('shows the armies of regions with room once the map is zoomed in', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'the wheel zooms with a mouse only, and Playwright has no pinch');
  const point = await page.evaluate(() => window.strategistMap?.regionScreenPoint('bohemia'));
  if (!point) throw new Error('Bohemia has no point on screen');

  await page.mouse.move(point.x, point.y);
  for (let step = 0; step < 5; step++) await page.mouse.wheel(0, -300);

  // Bohemia now has room for its plate; the Faroe Islands, much smaller, still have not.
  await expect.poll(() => visibleMarkers(page)).toContain('bohemia');
  expect(await visibleMarkers(page)).not.toContain('faroe-islands');
});

test('switches the language and the theme', async ({ page, isMobile }) => {
  await pick(page, 'bohemia', isMobile);

  await page.locator('[data-language="ru"]').click();
  await expect(page.locator('app-region-panel')).toContainText('Богемия');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ru');

  await page.locator('[data-theme-choice="dark"]').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  // The switch restyles the one map instead of creating another.
  await expect(page.locator('app-map-host canvas')).toHaveCount(1);
});

test('ends a turn and grows the population', async ({ page, isMobile }) => {
  await pick(page, 'bohemia', isMobile);
  const population = page.locator('app-region-panel .population');
  const people = async () => Number((await population.textContent())?.replace(/\D/g, ''));
  const before = await people();
  const turnBar = page.locator('app-turn-bar');
  await expect(turnBar).toContainText('Turn 1');

  await turnBar.getByRole('button', { name: 'Next turn' }).click();

  await expect(turnBar).toContainText('Turn 2');
  expect(await people()).toBeGreaterThan(before);
});

test('hides the region panel when the selected region is picked again', async ({
  page,
  isMobile,
}) => {
  const panel = page.locator('app-region-panel');
  await pick(page, 'bohemia', isMobile);
  await expect(panel).toContainText('Bohemia');

  await pick(page, 'bohemia', isMobile);

  await expect(panel).toBeHidden();
});

test.describe('on a wide screen', () => {
  test.use({ viewport: { width: 3000, height: 1200 } });

  test('starts with the overview, without armies', async ({ page }) => {
    expect(await visibleMarkers(page)).toEqual([]);
  });
});

test.describe('on a narrow phone', () => {
  test.use({ viewport: { width: 320, height: 640 } });

  test('keeps the region panel whole and clear of the turn bar', async ({ page, isMobile }) => {
    await page.locator('[data-language="ru"]').click();
    await pick(page, 'bohemia', isMobile);
    const panel = page.locator('app-region-panel');
    await expect(panel).toContainText('Чехословакия');

    expect(await panel.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(
      true,
    );
    const [a, b] = await Promise.all([
      panel.boundingBox(),
      page.locator('app-turn-bar').boundingBox(),
    ]);
    if (!a || !b) throw new Error('the panels are not on screen');
    const overlap =
      a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
    expect(overlap).toBe(false);
  });
});

test('resumes the saved game after a reload', async ({ page }) => {
  const turnBar = page.locator('app-turn-bar');
  await turnBar.getByRole('button', { name: 'Next turn' }).click();
  await expect(turnBar).toContainText('Turn 2');

  await page.reload();

  await expect(turnBar).toContainText('Turn 2');
});

test('starts a new game from the menu once confirmed', async ({ page }) => {
  const turnBar = page.locator('app-turn-bar');
  await turnBar.getByRole('button', { name: 'Next turn' }).click();
  const dialog = page.getByRole('dialog', { name: 'Start a new game?' });

  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('button', { name: 'New game' }).click();
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(dialog).toBeHidden();
  await expect(turnBar).toContainText('Turn 2');

  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('button', { name: 'New game' }).click();
  await dialog.getByRole('button', { name: 'Start new game' }).click();
  await expect(turnBar).toContainText('Turn 1');
});

test('hovers no region under the controls above the map', async ({ page, isMobile }) => {
  test.skip(isMobile, 'touch has no hover');
  const hovered = () => page.evaluate(() => window.strategistMap?.hoveredRegion());
  const point = await page.evaluate(() => window.strategistMap?.regionScreenPoint('bohemia'));
  if (!point) throw new Error('Bohemia is not on screen');
  await page.mouse.move(point.x, point.y);
  await expect.poll(hovered).toBe('bohemia');

  // The language switch in the top-right corner lies over land.
  const button = await page.locator('[data-language="en"]').boundingBox();
  if (!button) throw new Error('the language switch is not on screen');
  await page.mouse.move(button.x + button.width / 2, button.y + button.height / 2);

  await expect.poll(hovered).toBeUndefined();
});
