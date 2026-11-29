import { expect } from '@playwright/test';
import type { Page } from '@playwright/test';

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

/** Opens the app and waits for the map's first frame. */
export async function openMap(page: Page): Promise<void> {
  await page.goto('/');
  await expect(page.locator('app-map-host[data-map-ready]')).toBeAttached({ timeout: 30_000 });
}

export async function pick(page: Page, region: string, isMobile: boolean): Promise<void> {
  const point = await page.evaluate((id) => window.strategistMap?.regionScreenPoint(id), region);
  if (!point) throw new Error(`region ${region} has no point on screen`);
  if (isMobile) await page.touchscreen.tap(point.x, point.y);
  else await page.mouse.click(point.x, point.y);
}

/** Chooses Czechoslovakia through Bohemia, near the map's centre, and starts the game. */
export async function playCzechoslovakia(page: Page, isMobile: boolean): Promise<void> {
  await pick(page, 'bohemia', isMobile);
  await page.locator('app-country-picker').getByRole('button', { name: 'Play' }).click();
  await expect(page.locator('app-turn-bar')).toContainText('Turn 1');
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
