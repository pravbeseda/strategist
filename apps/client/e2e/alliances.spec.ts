import { expect, test } from '@playwright/test';
import { newGame } from '@strategist/core';
import type { GameState } from '@strategist/core';

import { garrison, openGame, openSettings, openTab, pick, world } from './map-page.ts';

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

test('guards the region of an ally, then goes into its battle with the war told before', async ({
  page,
  isMobile,
}) => {
  const [pair] = friends.relations;
  if (!pair) throw new Error('the two are friends');
  const allies: GameState = {
    ...friends,
    relations: [{ ...pair, alliance: { kind: 'standing', since: 5 } }],
  };
  const panel = page.locator('app-region-panel');
  const dialog = page.getByRole('dialog');
  const report = page.locator('app-turn-report');
  const march = async (heading: string) => {
    await pick(page, 'moravia', isMobile);
    await panel.getByRole('button', { name: 'Move' }).click();
    await pick(page, 'lower-austria', isMobile);
    await expect(dialog.getByRole('heading')).toHaveText(heading);
  };

  await openGame(page, allies);
  await march('Send soldiers to our ally: Lower Austria');
  await expect(dialog.locator('.wars')).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Send' }).click();
  await page.locator('app-turn-bar').getByRole('button', { name: 'Next turn' }).click();
  await report.getByRole('button', { name: 'Close the report' }).click();
  await expect(report).toBeHidden();
  await panel.getByRole('button', { name: 'Close the region panel' }).click();
  await pick(page, 'lower-austria', isMobile);
  await openTab(page, 'army');
  await expect(panel.locator('.others')).toHaveText('On guard');
  await expect(panel.locator('.abroad')).toContainText('Czechoslovakia');
  expect(await garrison(page)).toBeGreaterThan(0);

  await openGame(page, {
    ...allies,
    wars: [{ sides: ['AUT', 'HUN'], calmSince: 41 }],
    // Strong enough to fight on and not withdraw.
    abroad: { 'lower-austria': { HUN: 60_000 } },
  });
  await march('Send soldiers to our ally: Lower Austria');
  await expect(dialog.locator('.wars')).toHaveText('Begins a war with: Hungary');
  await dialog.getByRole('button', { name: 'Send' }).click();
  await page.locator('app-turn-bar').getByRole('button', { name: 'Next turn' }).click();
  await expect(report.locator('li', { hasText: 'Lower Austria' }).first()).toBeVisible();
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
