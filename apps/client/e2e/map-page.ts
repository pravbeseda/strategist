import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';

import { expect } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import { loadWorld, toSave } from '@strategist/core';
import type { GameState } from '@strategist/core';

const read = (path: string): unknown =>
  JSON.parse(readFileSync(new URL(`../../../data/${path}`, import.meta.url), 'utf8'));

/** The world the app loads, for building the games the tests start from. */
export const world = loadWorld(
  read('maps/europe/map.json'),
  read('scenarios/europe-modern/scenario.json'),
);

interface Point {
  x: number;
  y: number;
}

declare global {
  interface Window {
    strategistMap?: {
      regionScreenPoint(region: string): Point | undefined;
      hoveredRegion(): string | undefined;
      visibleMarkers(): string[];
    };
  }
}

/**
 * Opens the app and waits for the map's first frame. The browser's share sheet is taken away, so
 * that a game record is shared as a download in every browser the tests run.
 */
export async function openMap(page: Page): Promise<void> {
  await page.addInitScript(() => {
    Reflect.deleteProperty(Navigator.prototype, 'share');
    Reflect.deleteProperty(Navigator.prototype, 'canShare');
  });
  await page.goto('/');
  await expect(page.locator('app-map-host[data-map-ready]')).toBeAttached({ timeout: 30_000 });
}

/**
 * Opens the app on a saved game, as a player who comes back to it. A later load of the page goes on
 * with what the app has saved since.
 */
export async function openGame(page: Page, game: GameState): Promise<void> {
  await page.addInitScript(
    ({ save, opened }) => {
      if (sessionStorage.getItem(opened)) return;
      sessionStorage.setItem(opened, 'true');
      localStorage.setItem('strategist.game', save);
    },
    { save: JSON.stringify(toSave(game)), opened: randomUUID() },
  );
  await openMap(page);
}

/** Ends the turn and closes its report, which lies over the map. */
export async function passTurn(page: Page): Promise<void> {
  await page.locator('app-turn-bar').getByRole('button', { name: 'Next turn' }).click();
  const report = page.locator('app-turn-report');
  await report.getByRole('button', { name: 'Close the report' }).click();
  // Or the next pick on the map would land on it.
  await expect(report).toBeHidden();
}

/** Shares the game record with `button`, and gives the name and the content of the file. */
export async function shareRecord(
  page: Page,
  button: Locator,
): Promise<{ name: string; record: unknown }> {
  const downloading = page.waitForEvent('download');
  await button.click();
  const download = await downloading;
  const record: unknown = JSON.parse(readFileSync(await download.path(), 'utf8'));
  return { name: download.suggestedFilename(), record };
}

async function regionPoint(page: Page, region: string): Promise<Point> {
  const point = await page.evaluate((id) => window.strategistMap?.regionScreenPoint(id), region);
  if (!point) throw new Error(`region ${region} has no point on screen`);
  return point;
}

async function tap(page: Page, { x, y }: Point, isMobile: boolean): Promise<void> {
  if (isMobile) await page.touchscreen.tap(x, y);
  else await page.mouse.click(x, y);
}

export async function pick(page: Page, region: string, isMobile: boolean): Promise<void> {
  await tap(page, await regionPoint(page, region), isMobile);
}

/**
 * Flicks the map: a drag from one point to another in 40 ms, which leaves it gliding. The events
 * are made in the page and spaced by its own clock, since the browser hands a test's mouse moves
 * over a frame at a time, too slowly for a glide where frames are slow.
 */
export async function flick(page: Page, from: Point, to: Point): Promise<void> {
  await page.evaluate(
    ({ from, to }) => {
      const canvas = document.querySelector('app-map-host canvas');
      if (!canvas) throw new Error('the map has no canvas');
      const fire = (type: string, { x, y }: { x: number; y: number }) =>
        canvas.dispatchEvent(
          new PointerEvent(type, {
            clientX: x,
            clientY: y,
            pointerType: 'mouse',
            isPrimary: true,
            buttons: type === 'pointerup' ? 0 : 1,
            bubbles: true,
          }),
        );
      const steps = 5;
      fire('pointerdown', from);
      for (let step = 1; step <= steps; step++) {
        // Yielding to the page between the moves would let a slow frame in.
        const next = performance.now() + 8;
        while (performance.now() < next);
        fire('pointermove', {
          x: from.x + ((to.x - from.x) * step) / steps,
          y: from.y + ((to.y - from.y) * step) / steps,
        });
      }
      fire('pointerup', to);
    },
    { from, to },
  );
}

/** Picks the point halfway between two regions, for a pick at sea between them. */
export async function pickBetween(
  page: Page,
  regions: readonly [string, string],
  isMobile: boolean,
): Promise<void> {
  const [a, b] = await Promise.all(regions.map((region) => regionPoint(page, region)));
  if (!a || !b) throw new Error('the regions have no points on screen');
  await tap(page, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, isMobile);
}

/** Opens a tab of the region panel, and gives the panel. */
export async function openTab(
  page: Page,
  tab: 'country' | 'people' | 'army' | 'defence',
): Promise<Locator> {
  const panel = page.locator('app-region-panel');
  await panel.locator(`[data-tab="${tab}"]`).click();
  return panel;
}

/** The selected region's garrison, which its tab shows whichever tab is open. */
export async function garrison(page: Page): Promise<number> {
  const number = await page.locator('app-region-panel [data-tab="army"] b').textContent();
  return Number(number?.replace(/\D/g, ''));
}

/** Waits until the map's canvas shows exactly what it showed in `earlier`. */
export async function expectCanvas(page: Page, earlier: Buffer): Promise<void> {
  const canvas = page.locator('app-map-host canvas');
  await expect.poll(async () => (await canvas.screenshot()).equals(earlier)).toBe(true);
}

/** Chooses Czechoslovakia through Bohemia, near the map's centre, and starts the game. */
export async function playCzechoslovakia(page: Page, isMobile: boolean): Promise<void> {
  await pick(page, 'bohemia', isMobile);
  await page.locator('app-country-picker').getByRole('button', { name: 'Play' }).click();
  await expect(page.locator('app-turn-bar')).toContainText('Turn 1');
}

/** Opens the settings from the menu; the dialog is found in any language. */
export async function openSettings(page: Page): Promise<Locator> {
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('button', { name: 'Settings' }).click();
  return page.locator('app-settings-dialog dialog');
}

export async function visibleMarkers(page: Page): Promise<string[]> {
  return page.evaluate(() => window.strategistMap?.visibleMarkers() ?? []);
}

/** Whether every one of the regions has its interior point on screen. */
export async function onScreen(page: Page, regions: readonly string[]): Promise<boolean> {
  return page.evaluate(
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
}
