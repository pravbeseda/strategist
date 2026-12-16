import { expect, test } from '@playwright/test';
import { newGame } from '@strategist/core';

import { openGame, pick, world } from './map-page.ts';

/**
 * Czechoslovakia at the start, where half of Polish Silesia outnumbers Czech Silesia at its
 * strength, under a seed under which Poland alone declares war in the first turn.
 */
const threatened = newGame(world, 'CSK', 111);

/** Czechoslovakia at the start, under a seed under which Austria alone declares war, on Yugoslavia. */
const watching = newGame(world, 'CSK', 120);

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
  await expect(panel.locator('.fort')).toHaveText('No fort');
  await expect(panel.locator('.strength')).toHaveText(
    "A defender's strength: 1.88 · no fort ×1.5 · own land ×1.25",
  );
  await expect(panel.locator('.next-fort')).toHaveText(
    "Level 1 for 1,000,000 · a defender's strength: 2.5",
  );
  await panel.getByRole('button', { name: 'Fortify' }).click();
  await expect(panel.locator('.fortifying')).toContainText('Fortifying to level 1');
  await panel.getByRole('button', { name: 'Recruit' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('slider').fill('6000');
  await dialog.getByRole('button', { name: 'Recruit' }).click();
  await nextTurn.click();

  // Half of Polish Silesia's 46,624, at the 0.95 Poland's declaration left it, falls short of the 5,730
  // and 6,000 recruits at 2 × 1.25 behind the fort, and would have taken the region from them at
  // the 1.5 × 1.25 of none.
  await expect(report).toContainText('Czech Silesia held against Poland');
  await expect(report).toContainText(
    'Ours: 11,730 ×2.5 · enemy: 23,312 ×0.95 · fort 1 · survived: 2,872',
  );
  await report.getByRole('button', { name: 'Close the report' }).click();
  await expect(panel.locator('.fort')).toHaveText('Fort: level 1');
  await expect(panel.locator('.strength')).toHaveText(
    "A defender's strength: 2.5 · fort ×2 · own land ×1.25",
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
