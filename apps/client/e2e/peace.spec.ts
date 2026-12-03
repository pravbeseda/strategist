import { readFileSync } from 'node:fs';

import { expect, test } from '@playwright/test';
import { loadWorld, newGame, toSave } from '@strategist/core';

import { openMap, openSettings, pick } from './map-page.ts';

const read = (path: string): unknown =>
  JSON.parse(readFileSync(new URL(`../../../data/${path}`, import.meta.url), 'utf8'));
const world = loadWorld(
  read('maps/europe/map.json'),
  read('scenarios/europe-modern/scenario.json'),
);
/** Czechoslovakia at turn 4 of a war with Hungary, which has taken none of its regions since. */
const calm = toSave({
  ...newGame(world, 'CSK', 1),
  turn: 4,
  wars: [{ country: 'HUN', calmSince: 2 }],
});

test.beforeEach(async ({ page }) => {
  await page.addInitScript((save) => {
    localStorage.setItem('strategist.game', save);
  }, JSON.stringify(calm));
  await openMap(page);
  await expect(page.locator('app-turn-bar')).toContainText('Turn 4');
});

test('makes peace with a country calm for two turns, from its region panel', async ({
  page,
  isMobile,
}) => {
  const panel = page.locator('app-region-panel');
  await pick(page, 'central-hungary', isMobile);
  await expect(panel.locator('.war')).toHaveText('At war');

  await panel.getByRole('button', { name: 'Make peace' }).click();
  const question = page.getByRole('dialog');
  await expect(question).toContainText('Make peace with Hungary?');
  await question.getByRole('button', { name: 'Make peace' }).click();

  await expect(panel.locator('.war')).toHaveCount(0);
  await expect(panel.getByRole('button', { name: 'Make peace' })).toHaveCount(0);
});

test.describe('on a narrow phone', () => {
  test.use({ viewport: { width: 320, height: 640 } });

  test('keeps the region panel with its Make peace 12 px clear of the screen edges', async ({
    page,
    isMobile,
  }) => {
    const settings = await openSettings(page);
    await settings.locator('[data-language="ru"]').click();
    await settings.getByRole('button', { name: 'Закрыть' }).click();
    await pick(page, 'central-hungary', isMobile);
    const panel = page.locator('app-region-panel');
    await expect(panel.getByRole('button', { name: 'Заключить мир' })).toBeVisible();

    expect(await panel.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(
      true,
    );
    const box = await panel.boundingBox();
    if (!box) throw new Error('the panel is not on screen');
    expect(box.x).toBeGreaterThanOrEqual(12);
    expect(box.x + box.width).toBeLessThanOrEqual(320 - 12);
  });
});
