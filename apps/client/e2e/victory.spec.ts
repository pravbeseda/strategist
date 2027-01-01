import { expect, test } from '@playwright/test';
import { fromRecord, isVictorious, newGame, replay } from '@strategist/core';

import { openGame, pick, shareRecord, world } from './map-page.ts';

/**
 * Czechoslovakia at turn 30, holding every region but Upper Austria, the last of Austria's, with
 * 150,000 soldiers next to it.
 */
const start = newGame(world, 'CSK', 7);
const lastStand = {
  ...start,
  turn: 30,
  army: { ...start.army, bohemia: 150_000 },
  ownership: Object.fromEntries(
    [...world.regions.keys()].map((region) => [region, region === 'upper-austria' ? 'AUT' : 'CSK']),
  ),
};

test('reports the last country destroyed, then the victory, shares its record and ends no more turns', async ({
  page,
  isMobile,
}) => {
  const panel = page.locator('app-region-panel');
  const report = page.locator('app-turn-report');
  const nextTurn = page.locator('app-turn-bar').getByRole('button', { name: 'Next turn' });
  await openGame(page, lastStand);
  await expect(page.locator('app-turn-bar')).toContainText('Turn 30');

  // Austria raises a fort in Upper Austria as the turn ends, and its 6,270 are worth 2.5 attackers
  // each behind it. With nowhere to go they fight to the end, which so many bring in one turn.
  await pick(page, 'bohemia', isMobile);
  await expect(panel.locator('.region')).toHaveText('Bohemia');
  await panel.getByRole('button', { name: 'Move' }).click();
  await pick(page, 'upper-austria', isMobile);
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('slider').fill('150000');
  await dialog.getByRole('button', { name: 'Send' }).click();
  await nextTurn.click();

  await expect(report.locator('[data-outcome="captured"] .name')).toHaveText('Upper Austria');
  await expect(report).toContainText('Austria is destroyed');
  await report.getByRole('button', { name: 'Close the report' }).click();

  const victory = page.locator('app-game-over-dialog dialog');
  await expect(victory).toContainText('Czechoslovakia is victorious');
  await expect(victory).toContainText('Every other country is destroyed in 30 turns.');
  await expect(nextTurn).toHaveCount(0);

  await victory.getByRole('button', { name: 'Turn report' }).click();
  await expect(victory).toBeHidden();
  await expect(report).toContainText('Austria is destroyed');
  await report.getByRole('button', { name: 'Close the report' }).click();
  await expect(victory).toBeVisible();

  const { name, record } = await shareRecord(
    page,
    victory.getByRole('button', { name: 'Share game record' }),
  );
  expect(name).toBe('strategist-CSK-turn-31.json');
  const part = fromRecord(world, record)?.parts.at(-1);
  const won = part ? [...replay(world, part)].at(-1)?.turn.state : undefined;
  expect(won && isVictorious(won)).toBe(true);
  await expect(victory).toBeVisible();
});
