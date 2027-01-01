import { expect, test } from '@playwright/test';
import { endTurn, giveOrder, newGame } from '@strategist/core';
import type { GameState, Order } from '@strategist/core';

import { garrison, openGame, openTab, pick, world } from './map-page.ts';

const start = newGame(world, 'CSK', 1);

/** Czechoslovakia in the first turn of a war with Austria, both strong on their border. */
const war: GameState = {
  ...start,
  turn: 4,
  wars: [{ sides: ['AUT', 'CSK'], calmSince: 4 }],
  army: { ...start.army, bohemia: 80_000, 'upper-austria': 30_000 },
};

/** The turn the core makes of `state` with `order`, which the page has to show. */
const played = (state: GameState, order: Order) => endTurn(giveOrder(state, world, order), world);

const count = (soldiers: number) => soldiers.toLocaleString('en');

test('fights for a region over two turns, reinforced in the second, and withdraws in the third', async ({
  page,
  isMobile,
}) => {
  const attack = { from: 'bohemia', to: 'upper-austria' };
  const first = played(war, { ...attack, size: 40_000 });
  const second = played(first.state, { ...attack, size: 20_000 });
  const abroad = second.state.abroad['upper-austria']?.['CSK'] ?? 0;
  const third = played(second.state, { from: 'upper-austria', to: 'bohemia', size: abroad });
  // Or the test would prove less than it claims.
  for (const { battles } of [first, second]) {
    expect(battles).toContainEqual(
      expect.objectContaining({ region: 'upper-austria', attacker: 'CSK', goesOn: true }),
    );
  }

  const panel = page.locator('app-region-panel');
  const dialog = page.getByRole('dialog');
  const report = page.locator('app-turn-report');
  const nextTurn = page.locator('app-turn-bar').getByRole('button', { name: 'Next turn' });
  // The panel may lie over the region to pick next.
  const closePanel = async () => {
    if (await panel.isVisible()) {
      await panel.getByRole('button', { name: 'Close the region panel' }).click();
    }
  };
  /** Marches from one region to another by the panel and the dialog, headed as given. */
  const march = async (from: string, action: string, to: string, heading: string) => {
    await closePanel();
    await pick(page, from, isMobile);
    await panel.getByRole('button', { name: action }).click();
    await pick(page, to, isMobile);
    await expect(dialog.getByRole('heading')).toHaveText(heading);
    await dialog.getByRole('button', { name: 'Send' }).click();
  };
  // Austria may attack elsewhere in the same turn.
  const goesOn = report.locator('[data-outcome="goesOn"] li', { hasText: 'Upper Austria' });
  const readBattle = async ({ battles }: typeof first) => {
    const battle = battles.find(({ region }) => region === 'upper-austria');
    await goesOn.getByRole('button', { name: /^Upper Austria/ }).click();
    await expect(goesOn).toContainText(
      `Left fighting: ours ${count(battle?.attackersLeft ?? 0)}, ` +
        `theirs ${count(battle?.defendersLeft ?? 0)}`,
    );
    await report.getByRole('button', { name: 'Close the report' }).click();
    await expect(report).toBeHidden();
  };

  await openGame(page, war);
  await march('bohemia', 'Move', 'upper-austria', 'Attack Upper Austria');
  await nextTurn.click();
  await readBattle(first);

  // Both armies stand in the region, and the player sees each of them.
  await closePanel();
  await pick(page, 'upper-austria', isMobile);
  await openTab(page, 'army');
  await expect(panel.locator('.region')).toHaveText('Upper Austria');
  expect(await garrison(page)).toBe(first.state.army['upper-austria']);
  await expect(panel.locator('.abroad')).toContainText('Czechoslovakia');
  await expect(panel.locator('.abroad dd')).toHaveText(
    count(first.state.abroad['upper-austria']?.['CSK'] ?? 0),
  );
  await expect(panel.locator('.forces')).toBeVisible();

  await march('bohemia', 'Move', 'upper-austria', 'Reinforce the battle for Upper Austria');
  await nextTurn.click();
  await readBattle(second);

  await march('upper-austria', 'Withdraw', 'bohemia', 'Send soldiers to Bohemia');
  await expect(panel.locator('.order')).toContainText(count(abroad));
  await nextTurn.click();
  await expect(report).toBeVisible();
  await expect(goesOn).toHaveCount(0);
  await report.getByRole('button', { name: 'Close the report' }).click();
  await expect(report).toBeHidden();
  await closePanel();
  await pick(page, 'bohemia', isMobile);
  await expect(panel.locator('.region')).toHaveText('Bohemia');
  expect(await garrison(page)).toBe(third.state.army['bohemia']);
});

test('keeps a battle through a reload, the fort of its region unable to rise', async ({
  page,
  isMobile,
}) => {
  const besieged: GameState = {
    ...war,
    countries: Object.fromEntries(
      Object.entries(war.countries).map(([country, values]) => [
        country,
        { ...values, treasury: 50_000_000 },
      ]),
    ),
    abroad: { bohemia: { AUT: 90_000 } },
  };
  const panel = page.locator('app-region-panel');

  await openGame(page, besieged);
  for (const reloaded of [false, true]) {
    if (reloaded) {
      await page.reload();
      await expect(page.locator('app-map-host[data-map-ready]')).toBeAttached({ timeout: 30_000 });
    }
    await pick(page, 'bohemia', isMobile);
    await openTab(page, 'army');
    await expect(panel.locator('.abroad')).toContainText('Austria');
    await expect(panel.locator('.abroad dd')).toHaveText('90,000');
    await expect(panel.locator('.unquiet')).toBeVisible();
    await expect(panel.getByRole('button', { name: 'Recruit' })).toBeVisible();
    await expect(panel.locator('.fortify')).toHaveCount(0);
  }
});
