import { expect, test } from '@playwright/test';
import { newGame } from '@strategist/core';
import type { GameState } from '@strategist/core';

import { openGame, openSettings, pick, world } from './map-page.ts';

/** Czechoslovakia at turn 41, so close to Austria that it is certain to agree to an alliance. */
const friends: GameState = {
  ...newGame(world, 'CSK', 1),
  turn: 41,
  relations: [
    {
      sides: ['AUT', 'CSK'],
      peaceSince: 1,
      grievance: 0,
      sharedEnemy: 50,
      gratitude: 0,
      missions: [0, 0],
    },
  ],
};

test('offers a friend an alliance, signs it as the turn ends, and leaves it', async ({
  page,
  isMobile,
}) => {
  await openGame(page, friends);
  const panel = page.locator('app-region-panel');
  await pick(page, 'lower-austria', isMobile);
  await panel.getByRole('button', { name: 'Offer an alliance' }).click();
  await expect(panel.getByRole('button', { name: 'Withdraw the offer of alliance' })).toBeVisible();

  await page.locator('app-turn-bar').getByRole('button', { name: 'Next turn' }).click();
  const report = page.locator('app-turn-report');
  await expect(report.locator('.news li', { hasText: 'allies with us' })).toContainText('Austria');
  await report.getByRole('button', { name: 'Close the report' }).click();
  await expect(panel.locator('.alliance')).toContainText('in force');

  await panel.getByRole('button', { name: 'Leave the alliance' }).click();
  const question = page.getByRole('dialog');
  await expect(question).toContainText('Leave the alliance with Austria?');
  await question.getByRole('button', { name: 'Leave' }).click();
  await expect(panel.locator('.alliance-pause')).toContainText('8');
});

test.describe('on a narrow phone', () => {
  test.use({ viewport: { width: 320, height: 640 } });

  test('fits the offer of an alliance beside the other buttons', async ({ page, isMobile }) => {
    await openGame(page, friends);
    const settings = await openSettings(page);
    await settings.locator('[data-language="ru"]').click();
    await settings.getByRole('button', { name: 'Закрыть' }).click();
    await pick(page, 'lower-austria', isMobile);
    const panel = page.locator('app-region-panel');
    await expect(panel.getByRole('button', { name: 'Предложить союз' })).toBeVisible();

    expect(await panel.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(
      true,
    );
  });
});
