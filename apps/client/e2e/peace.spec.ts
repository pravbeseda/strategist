import { expect, test } from '@playwright/test';
import { newGame } from '@strategist/core';
import type { GameState } from '@strategist/core';

import { openGame, openSettings, pick, world } from './map-page.ts';

/** Czechoslovakia at turn 4 of a war with Hungary, which has taken none of its regions since. */
const calm: GameState = {
  ...newGame(world, 'CSK', 1),
  turn: 4,
  wars: [{ sides: ['CSK', 'HUN'], calmSince: 2 }],
};

test.beforeEach(async ({ page }) => {
  await openGame(page, calm);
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

test('makes the peace an enemy offers in the turn report', async ({ page }) => {
  await openGame(page, { ...calm, turn: 3 });
  await page.locator('app-turn-bar').getByRole('button', { name: 'Next turn' }).click();
  const report = page.locator('app-turn-report');
  const offer = report.locator('.news li', { hasText: 'offers peace' });
  await expect(offer).toContainText('Hungary');
  await expect(offer).toContainText(/With peace welfare would hold at \d+, now at \d+/);

  await offer.getByRole('button', { name: 'Make peace' }).click();
  const question = page.getByRole('dialog');
  await expect(question).toContainText('Make peace with Hungary?');
  await question.getByRole('button', { name: 'Make peace' }).click();

  await expect(offer).toBeVisible();
  await expect(offer.getByRole('button')).toHaveCount(0);
});

test.describe('on a narrow phone', () => {
  test.use({ viewport: { width: 320, height: 640 } });

  test('fits the offer of peace in the turn report', async ({ page }) => {
    await openGame(page, { ...calm, turn: 3 });
    const settings = await openSettings(page);
    await settings.locator('[data-language="ru"]').click();
    await settings.getByRole('button', { name: 'Закрыть' }).click();
    await page.locator('app-turn-bar').getByRole('button', { name: 'Следующий ход' }).click();
    const report = page.locator('app-turn-report');
    await expect(report.getByRole('button', { name: 'Заключить мир' })).toBeVisible();

    const parts = report.locator('.parts');
    expect(await parts.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(
      true,
    );
  });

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
