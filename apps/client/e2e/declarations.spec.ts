import { expect, test } from '@playwright/test';
import { newGame } from '@strategist/core';

import { openGame, pick, world } from './map-page.ts';

/**
 * Czechoslovakia at the start, where half of Poland's Silesia outnumbers Czech Silesia at its
 * strength, under a seed under which Poland alone declares war in the first turn.
 */
const threatened = newGame(world, 'CSK', 180);

/** Czechoslovakia at the start, under a seed under which Austria alone declares war, on Yugoslavia. */
const watching = newGame(world, 'CSK', 37);

test('reports a declaration of war, a turn before the region it threatens is attacked, and holds it behind a fort', async ({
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
  await expect(panel.locator('.fort')).toHaveText('No fort · a defender is worth 1.5 attackers');
  await expect(panel.locator('.next-fort')).toHaveText(
    'Level 1 for 1,000,000: a defender worth 2 attackers',
  );
  await panel.getByRole('button', { name: 'Fortify' }).click();
  await expect(panel.locator('.fortifying')).toContainText('Fortifying to level 1');
  await panel.getByRole('button', { name: 'Recruit' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('slider').fill('6000');
  await dialog.getByRole('button', { name: 'Recruit' }).click();
  await nextTurn.click();

  // Half of Silesia's 46,624 falls short of the 5,730 and 6,000 recruits at the 2 of the fort, and
  // would have taken the region from them at the 1.5 of none.
  await expect(report).toContainText('Czech Silesia held against Poland');
  await expect(report).toContainText('Ours: 11,730 · enemy: 23,312 · fort 1 · survived: 74');
  await report.getByRole('button', { name: 'Close the report' }).click();
  await expect(panel.locator('.fort')).toHaveText(
    'Fort: level 1 · a defender is worth 2 attackers',
  );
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
