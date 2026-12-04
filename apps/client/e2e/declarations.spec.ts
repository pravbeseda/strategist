import { readFileSync } from 'node:fs';

import { expect, test } from '@playwright/test';
import { loadWorld, newGame, toSave } from '@strategist/core';

import { openMap, pick } from './map-page.ts';

const read = (path: string): unknown =>
  JSON.parse(readFileSync(new URL(`../../../data/${path}`, import.meta.url), 'utf8'));
const world = loadWorld(
  read('maps/europe/map.json'),
  read('scenarios/europe-modern/scenario.json'),
);
/**
 * Czechoslovakia at the start, where half of Poland's Silesia outnumbers Czech Silesia twice over,
 * under a seed whose first draw makes Poland declare war.
 */
const threatened = toSave(newGame(world, 'CSK', 7));

test.beforeEach(async ({ page }) => {
  await page.addInitScript((save) => {
    localStorage.setItem('strategist.game', save);
  }, JSON.stringify(threatened));
  await openMap(page);
  await expect(page.locator('app-turn-bar')).toContainText('Turn 1');
});

test('reports a declaration of war, a turn before the region it threatens is attacked', async ({
  page,
  isMobile,
}) => {
  const report = page.locator('app-turn-report');
  const panel = page.locator('app-region-panel');
  const nextTurn = page.locator('app-turn-bar').getByRole('button', { name: 'Next turn' });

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
