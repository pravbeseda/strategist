import { expect, test } from '@playwright/test';

import { openMap, pick } from './map-page.ts';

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
  const onScreen = (regions: string[]) =>
    page.evaluate(
      (ids) =>
        ids.every((id) => {
          const point = window.strategistMap?.regionScreenPoint(id);
          return (
            point !== undefined &&
            point.x >= 0 &&
            point.y >= 0 &&
            point.x <= window.innerWidth &&
            point.y <= window.innerHeight
          );
        }),
      regions,
    );
  // Portugal is the 41st of the scenario's 51 countries; on a phone it starts off screen.
  await page.evaluate(() => {
    Math.random = () => 40.5 / 51;
  });

  await page.locator('app-country-picker').getByRole('button', { name: 'Random' }).click();

  await expect(page.locator('app-country-picker')).toContainText('Portugal');
  expect(await onScreen(portugal)).toBe(true);
});
