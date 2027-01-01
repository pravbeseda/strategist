import { expect, test } from '@playwright/test';
import { newGame } from '@strategist/core';
import type { GameState } from '@strategist/core';

import { openGame, openSettings, pick, world } from './map-page.ts';

const start = newGame(world, 'CSK', 1);

/** Austria, a friend of Czechoslovakia, which Hungary has attacked, calls it for help on turn 41. */
const called: GameState = {
  ...start,
  turn: 41,
  wars: [{ sides: ['AUT', 'HUN'], calmSince: 41, attack: { by: 'HUN', turn: 41 } }],
  relations: [
    {
      ...{ sides: ['AUT', 'CSK'], peaceSince: 1, grievance: 0, sharedEnemy: 50, gratitude: 0 },
      missions: [0, 0],
    },
  ],
  calls: [{ country: 'AUT', enemy: 'HUN', since: 41, obliged: false }],
};

test('looks at the map before it answers a call for help, and may march at once then', async ({
  page,
  isMobile,
}) => {
  await openGame(page, called);
  const bar = page.locator('app-turn-bar');
  const panel = page.locator('app-region-panel');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(bar.locator('.requests')).toHaveText('1');

  await pick(page, 'lower-austria', isMobile);
  await expect(panel.locator('.call')).toContainText('Calls us for help against Hungary');
  await panel.getByRole('button', { name: 'Help', exact: true }).click();
  const question = page.getByRole('dialog');
  await expect(question).toContainText('Within 3 turns we have to declare war on Hungary');
  await question.getByRole('button', { name: 'Help' }).click();
  await expect(panel.locator('.alliance')).toContainText('in force');
  await expect(panel.locator('.call')).toContainText('Turns left: 3');
  await expect(bar.locator('.requests')).toHaveCount(0);

  await panel.getByRole('button', { name: 'Close the region panel' }).click();
  await pick(page, 'moravia', isMobile);
  await panel.getByRole('button', { name: 'Move' }).click();
  await pick(page, 'lower-austria', isMobile);
  await expect(question.getByRole('heading')).toHaveText(
    'Send soldiers to our ally: Lower Austria',
  );
  await question.getByRole('button', { name: 'Send' }).click();
  await bar.getByRole('button', { name: 'Next turn' }).click();
  // The army in Austria is the help: nothing is owed any more.
  const report = page.locator('app-turn-report');
  await expect(report).toBeVisible();
  await expect(report.locator('.news li', { hasText: 'promised' })).toHaveCount(0);
});

test('calls a friend to its own help, who comes as the turn ends', async ({ page, isMobile }) => {
  await openGame(page, {
    ...called,
    wars: [{ sides: ['CSK', 'HUN'], calmSince: 41, attack: { by: 'HUN', turn: 41 } }],
    calls: [],
  });
  const panel = page.locator('app-region-panel');
  await pick(page, 'lower-austria', isMobile);
  const call = panel.locator('app-call-button button');
  await expect(call).toContainText('against Hungary, chance: 100%');
  await call.click();
  await expect(call).toContainText('Withdraw the call');

  await page.locator('app-turn-bar').getByRole('button', { name: 'Next turn' }).click();
  const report = page.locator('app-turn-report');
  await expect(
    report.locator('.news li', { hasText: 'comes to our help against Hungary' }),
  ).toContainText('Austria');
  await report.getByRole('button', { name: 'Close the report' }).click();
  await expect(panel.locator('.alliance')).toContainText('in force');
  await expect(panel.locator('.wars')).toContainText('Hungary');
});

test.describe('on a narrow phone', () => {
  test.use({ viewport: { width: 320, height: 640 } });

  test('fits a call for help and its buttons in the panel', async ({ page, isMobile }) => {
    await openGame(page, called);
    const settings = await openSettings(page);
    await settings.locator('[data-language="ru"]').click();
    await settings.getByRole('button', { name: 'Закрыть' }).click();
    await pick(page, 'lower-austria', isMobile);
    const panel = page.locator('app-region-panel');
    await expect(panel.getByRole('button', { name: 'Помочь' })).toBeVisible();

    expect(await panel.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(
      true,
    );
    const box = await panel.boundingBox();
    if (!box) throw new Error('the panel is not on screen');
    expect(box.y).toBeGreaterThanOrEqual(0);
  });
});
