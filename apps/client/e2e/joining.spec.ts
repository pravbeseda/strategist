import { expect, test } from '@playwright/test';
import { newGame } from '@strategist/core';
import type { GameState } from '@strategist/core';

import { openGame, openSettings, pick, world } from './map-page.ts';

const start = newGame(world, 'CSK', 1);
const austrian = Object.keys(start.ownership).filter((region) => start.ownership[region] === 'AUT');

/** Austria, at war with Hungary, asks to join Czechoslovakia on turn 41, strong enough to last it. */
const asked: GameState = {
  ...start,
  turn: 41,
  wars: [{ sides: ['AUT', 'HUN'], calmSince: 41, attack: { by: 'HUN', turn: 41 } }],
  army: {
    ...start.army,
    ...Object.fromEntries(austrian.map((region) => [region, 60_000])),
  },
  petitions: [{ country: 'AUT', since: 41, agreed: false }],
};

test('takes a country in after a look at what it brings, with its wars', async ({
  page,
  isMobile,
}) => {
  await openGame(page, asked);
  const bar = page.locator('app-turn-bar');
  const panel = page.locator('app-region-panel');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(bar.locator('.requests')).toHaveText('1');

  await pick(page, 'lower-austria', isMobile);
  const request = panel.locator('.call');
  await expect(request).toContainText('Asks to join us');
  await expect(request).toContainText('Its wars become ours: Hungary');
  await request.getByRole('button', { name: 'Take in' }).click();
  const question = page.getByRole('dialog');
  await expect(question).toContainText('It joins us as the turn ends');
  await question.getByRole('button', { name: 'Take in' }).click();
  await expect(request).toContainText('Joins us as the turn ends');
  await expect(bar.locator('.requests')).toHaveCount(0);
  await panel.getByRole('button', { name: 'Close the region panel' }).click();

  await bar.getByRole('button', { name: 'Next turn' }).click();
  const report = page.locator('app-turn-report');
  await expect(report.locator('.news li', { hasText: 'joins us' })).toContainText(
    `regions: ${String(austrian.length)}. Its wars are ours now: Hungary`,
  );
  await report.getByRole('button', { name: 'Close the report' }).click();
  await expect(report).toBeHidden();
  await pick(page, 'lower-austria', isMobile);
  await expect(panel).toContainText('Czechoslovakia');
  await expect(panel.getByRole('button', { name: 'Move' })).toBeVisible();
});

test.describe('on a narrow phone', () => {
  test.use({ viewport: { width: 320, height: 640 } });

  test('fits a petition and its buttons in the panel', async ({ page, isMobile }) => {
    await openGame(page, asked);
    const settings = await openSettings(page);
    await settings.locator('[data-language="ru"]').click();
    await settings.getByRole('button', { name: 'Закрыть' }).click();
    await pick(page, 'lower-austria', isMobile);
    const panel = page.locator('app-region-panel');
    await expect(panel.getByRole('button', { name: 'Принять' })).toBeVisible();

    expect(await panel.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(
      true,
    );
    const box = await panel.boundingBox();
    if (!box) throw new Error('the panel is not on screen');
    expect(box.y).toBeGreaterThanOrEqual(0);
  });
});
