import { readFileSync } from 'node:fs';

import { expect, test } from '@playwright/test';

import { expectCanvas, onScreen, openMap, pick, pickBetween } from './map-page.ts';

const scenario = JSON.parse(
  readFileSync(
    new URL('../../../data/scenarios/europe-modern/scenario.json', import.meta.url),
    'utf8',
  ),
) as { ownership: Record<string, string> };
/** The countries Random chooses among, in its order. */
const owners = [...new Set(Object.values(scenario.ownership))];

test.beforeEach(async ({ page }) => {
  await openMap(page);
});

test('chooses a country on the map and keeps it after a reload', async ({ page, isMobile }) => {
  const picker = page.locator('app-country-picker');
  const play = picker.getByRole('button', { name: 'Play' });
  const menuCountry = async () => {
    await page.getByRole('button', { name: 'Menu' }).click();
    return page.locator('app-game-menu .country');
  };
  await expect(picker).toContainText('Choose your country');
  await expect(play).toBeDisabled();

  await pick(page, 'bohemia', isMobile);
  await expect(picker).toContainText('Czechoslovakia');
  const flag = picker.locator('app-country-flag img');
  await expect(flag).toHaveAttribute('src', /\/flags\/CSK\.svg$/);
  await expect.poll(() => flag.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(512);
  await play.click();

  await expect(page.locator('app-turn-bar')).toContainText('Turn 1');
  await expect(await menuCountry()).toHaveText('Czechoslovakia');

  await page.reload();

  await expect(page.locator('app-turn-bar')).toContainText('Turn 1');
  await expect(await menuCountry()).toHaveText('Czechoslovakia');
});

test('plays a country chosen at random', async ({ page }) => {
  const picker = page.locator('app-country-picker');

  await picker.getByRole('button', { name: 'Random' }).click();
  const chosen = (await picker.locator('.country').textContent())?.trim();
  expect(chosen).toBeTruthy();
  await picker.getByRole('button', { name: 'Play' }).click();

  await expect(page.locator('app-turn-bar')).toContainText('Turn 1');
  await page.getByRole('button', { name: 'Menu' }).click();
  await expect(page.locator('app-game-menu .country')).toHaveText(chosen ?? '');
});

test('brings a country chosen at random on screen', async ({ page }) => {
  const portugal = ['northern-portugal', 'beira', 'lisbon', 'alentejo'];
  // On a phone Portugal starts off screen.
  await page.evaluate(
    (chance) => {
      Math.random = () => chance;
    },
    (owners.indexOf('PRT') + 0.5) / owners.length,
  );

  await page.locator('app-country-picker').getByRole('button', { name: 'Random' }).click();

  await expect(page.locator('app-country-picker')).toContainText('Portugal');
  expect(await onScreen(page, portugal)).toBe(true);
});

test('lifts the dimming once the choice is dropped', async ({ page, isMobile }) => {
  const picker = page.locator('app-country-picker');
  const before = await page.locator('app-map-host canvas').screenshot();
  await pick(page, 'bohemia', isMobile);
  await expect(picker).toContainText('Czechoslovakia');

  await pickBetween(page, ['sardinia', 'balearic-islands'], isMobile);

  await expect(picker.locator('.country')).toBeHidden();
  await expectCanvas(page, before);
});

test('selects no text, so that a tap on it is not taken for a search', async ({ page }) => {
  await page.locator('app-country-picker').getByText('Choose your country').dblclick();

  expect(await page.evaluate(() => getSelection()?.toString())).toBe('');
});
