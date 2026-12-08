import { expect, test } from '@playwright/test';
import { newGame } from '@strategist/core';

import { openGame, pick, world } from './map-page.ts';

/**
 * Czechoslovakia at the start, where half of Poland's Silesia outnumbers Czech Silesia twice over,
 * under a seed under which Poland alone declares war in the first turn.
 */
const threatened = newGame(world, 'CSK', 24);

/** Czechoslovakia at the start, under a seed under which Austria alone declares war, on Yugoslavia. */
const watching = newGame(world, 'CSK', 0);

test('reports a declaration of war, a turn before the region it threatens is attacked', async ({
  page,
  isMobile,
}) => {
  const report = page.locator('app-turn-report');
  const panel = page.locator('app-region-panel');
  const nextTurn = page.locator('app-turn-bar').getByRole('button', { name: 'Next turn' });
  await openGame(page, threatened);
  await expect(page.locator('app-turn-bar')).toContainText('Turn 1');

  await nextTurn.click();
  await expect(report).toContainText('Poland declares war');
  await report.getByRole('button', { name: 'Close the report' }).click();

  await pick(page, 'czech-silesia', isMobile);
  await expect(panel.locator('.region')).toHaveText('Czech Silesia');
  await panel.getByRole('button', { name: 'Recruit' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('slider').fill('6000');
  await dialog.getByRole('button', { name: 'Recruit' }).click();
  await nextTurn.click();

  // Half of Silesia's 46,624 falls short of twice the 5,730 and 6,000 recruits it attacks.
  await expect(report).toContainText('Czech Silesia held against Poland');
  await expect(report).toContainText('Ours: 11,730 · enemy: 23,312 · survived: 74');
});

test('reports a war between two other countries, which the panel of either lists', async ({
  page,
  isMobile,
}) => {
  const report = page.locator('app-turn-report');
  const panel = page.locator('app-region-panel');
  await openGame(page, watching);
  await expect(page.locator('app-turn-bar')).toContainText('Turn 1');

  await page.locator('app-turn-bar').getByRole('button', { name: 'Next turn' }).click();
  await expect(report).toContainText('War: Austria – Yugoslavia');
  await report.getByRole('button', { name: 'Close the report' }).click();

  await pick(page, 'upper-austria', isMobile);
  await expect(panel.locator('.region')).toHaveText('Upper Austria');
  await expect(panel.locator('.wars')).toHaveText('Wars: Yugoslavia');
});
