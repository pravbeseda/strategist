import { expect, test } from '@playwright/test';
import { fromRecord, newGame, replay } from '@strategist/core';

import { openGame, shareRecord, world } from './map-page.ts';

test('shares the record of the game in progress from the menu, and it replays', async ({
  page,
}) => {
  // A seed whose first turn has a war to report.
  await openGame(page, newGame(world, 'CSK', 154));
  await page.locator('app-turn-bar').getByRole('button', { name: 'Next turn' }).click();
  await page.locator('app-turn-report').getByRole('button', { name: 'Close the report' }).click();

  await page.getByRole('button', { name: 'Menu' }).click();
  const { name, record } = await shareRecord(
    page,
    page.getByRole('button', { name: 'Share game record' }),
  );

  expect(name).toBe('strategist-CSK-turn-2.json');
  const [part, ...others] = fromRecord(world, record)?.parts ?? [];
  expect(others).toEqual([]);
  expect(part?.commit).toBe('dev');
  expect(part?.start.turn).toBe(1);
  const turns = part ? [...replay(world, part)] : [];
  expect(turns.map(({ turn }) => turn.state.turn)).toEqual([2]);
});
