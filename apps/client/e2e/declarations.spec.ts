import { expect, test } from '@playwright/test';
import { newGame } from '@strategist/core';

import { openGame, openTab, pick, world } from './map-page.ts';

/**
 * Czechoslovakia at the start, where half of Polish Silesia outnumbers Czech Silesia at its
 * strength, under a seed under which Poland alone declares war in the first turn, and for that region.
 */
const threatened = newGame(world, 'CSK', 559);

/** Czechoslovakia at the start, under a seed under which Austria alone declares war, on Yugoslavia. */
const watching = newGame(world, 'CSK', 154);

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
  await expect(report).toContainText('Poland: declares war on us');
  await report.getByRole('button', { name: 'Close the report' }).click();

  await pick(page, 'czech-silesia', isMobile);
  await expect(panel.locator('.region')).toHaveText('Czech Silesia');
  await openTab(page, 'defence');
  await expect(panel.locator('.fort')).toHaveCount(0);
  await expect(panel.locator('.strength dd')).toHaveText('×1.88');
  const fortify = panel.getByRole('button', { name: 'Fortify' });
  await expect(fortify).toContainText('1M → ×2.5');
  await fortify.click();
  await expect(panel.locator('.fortifying')).toContainText('Fortifying to level 1');
  await panel.getByRole('button', { name: 'Recruit' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('slider').fill('6000');
  await dialog.getByRole('button', { name: 'Recruit' }).click();
  await nextTurn.click();

  // Half of Polish Silesia's 46,624, at the 0.98 Poland's declaration left it, is worth less than the
  // 5,730 and 6,000 recruits at 2 × 1.25 behind the fort, and both fight on.
  const battle = report.locator('[data-outcome="goesOn"]');
  await battle.getByRole('button', { name: /^Czech Silesia .*Poland$/ }).click();
  await expect(report).toContainText(
    'Ours: 11,730 ×2.5 · enemy: 23,312 ×0.98 · fort 1 · survived: 9,121',
  );
  await expect(battle).toContainText('Left fighting: ours 9,121, theirs 16,657');
  await report.getByRole('button', { name: 'Close the report' }).click();
  await expect(panel.locator('.fort dd')).toHaveText('1 of 3');
  await expect(panel.locator('.factor dd')).toHaveText(['×2', '×1.25']);
  await expect(panel.locator('.strength dd')).toHaveText('×2.5');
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
  await expect(panel.locator('.wars dd')).toHaveText('Yugoslavia');
});
