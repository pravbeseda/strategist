import { readFileSync } from 'node:fs';

import { expect, test } from '@playwright/test';
import type { Locator } from '@playwright/test';
import {
  ARMY,
  endTurn,
  fromSave,
  giveOrder,
  newGame,
  recordTurn,
  startRecord,
  uprising,
} from '@strategist/core';
import type { GameState } from '@strategist/core';

import {
  expectCanvas,
  flick,
  garrison,
  onScreen,
  openGame,
  openMap,
  openSettings,
  openTab,
  passTurn,
  pick,
  playCzechoslovakia,
  visibleMarkers,
  world,
} from './map-page.ts';

const map = JSON.parse(
  readFileSync(new URL('../../../data/maps/europe/map.json', import.meta.url), 'utf8'),
) as { regions: unknown[] };

test.beforeEach(async ({ page, isMobile }) => {
  // One seed for every game, 175, under which no country declares war in the turns these tests
  // play, and Austria leaves the garrison of Upper Austria as the scenario has it.
  await page.addInitScript(() => {
    Math.random = () => 175 / 2 ** 32;
  });
  await openMap(page);
  await playCzechoslovakia(page, isMobile);
});

test('draws every region and selects the one under a click or tap', async ({ page, isMobile }) => {
  await expect(page.locator('app-map-host')).toHaveAttribute(
    'data-region-count',
    String(map.regions.length),
  );

  // Bohemia lies near the map's centre, so it is on screen in the starting view on any device.
  await pick(page, 'bohemia', isMobile);

  await expect(page.locator('app-region-panel')).toContainText('Bohemia');
  await expect(page.locator('app-region-panel')).toContainText('Czechoslovakia');
  await expect(page.locator('app-region-panel [data-tab="army"] b')).toHaveText(/^[\d,]+$/);
});

test("shows no armies in the starting overview but the selected region's, where it fits", async ({
  page,
  isMobile,
}) => {
  const panel = page.locator('app-region-panel');
  expect(await visibleMarkers(page)).toEqual([]);

  await pick(page, 'bohemia', isMobile);
  await expect(panel).toContainText('Bohemia');
  expect(await visibleMarkers(page)).toEqual(['bohemia']);

  // Alsace is too small for its plate in the overview.
  await pick(page, 'alsace', isMobile);
  await expect(panel).toContainText('Alsace');
  expect(await visibleMarkers(page)).toEqual([]);
});

test('shows the armies of regions with room once the map is zoomed in', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'the wheel zooms with a mouse only, and Playwright has no pinch');
  const point = await page.evaluate(() => window.strategistMap?.regionScreenPoint('bohemia'));
  if (!point) throw new Error('Bohemia has no point on screen');

  await page.mouse.move(point.x, point.y);
  for (let step = 0; step < 5; step++) await page.mouse.wheel(0, -300);

  // Bohemia now has room for its plate; the Faroe Islands, much smaller, still have not.
  await expect.poll(() => visibleMarkers(page)).toContain('bohemia');
  expect(await visibleMarkers(page)).not.toContain('faroe-islands');
});

test('closes the menu on a press on the map, and sends no click after a tap to what it may open', async ({
  page,
  isMobile,
}) => {
  const settings = page.getByRole('button', { name: 'Settings' });
  await page.getByRole('button', { name: 'Menu' }).click();
  await expect(settings).toBeVisible();
  await page.evaluate(() => {
    document.addEventListener('click', () => (document.body.dataset['clicked'] = 'yes'), true);
  });

  await pick(page, 'moravia', isMobile);
  await expect(page.locator('app-region-panel .region')).toHaveText('Moravia');
  await expect(settings).toBeHidden();
  const body = page.locator('body');
  if (isMobile) await expect(body).not.toHaveAttribute('data-clicked');
  else await expect(body).toHaveAttribute('data-clicked', 'yes');
});

test('drags the edge of the map to the middle of the screen, where the first tap selects', async ({
  page,
  isMobile,
}) => {
  const screen = page.viewportSize();
  if (!screen) throw new Error('The page has no viewport');
  const laplandBelowMiddle = async () => {
    const point = await page.evaluate(() => window.strategistMap?.regionScreenPoint('lapland'));
    if (!point) throw new Error('Lapland has no point on the map');
    return point.y - screen.height / 2;
  };
  // Lapland lies just under the map's top edge, which the starting view has at the screen's top,
  // and in the middle of its width, so it is on screen on any device.
  expect(await laplandBelowMiddle()).toBeLessThan(0);

  // Further down than the map goes, down the right of the screen, which the controls leave free.
  const x = screen.width * 0.75;
  await flick(page, { x, y: screen.height * 0.05 }, { x, y: screen.height * 0.9 });
  // The glide the flick leaves ends at the limit in the map's next frame.
  await page.evaluate(() => new Promise(requestAnimationFrame));

  // The edge stops at the middle, so Lapland ends below it and far from the screen's bottom.
  expect(await laplandBelowMiddle()).toBeGreaterThan(0);
  expect(await laplandBelowMiddle()).toBeLessThan(screen.height / 4);

  // A press during a glide only stops it, so this tap selects only if the glide has ended.
  await pick(page, 'lapland', isMobile);
  await expect(page.locator('app-region-panel')).toContainText('Lapland');
});

test("highlights the player's country from the menu, wherever the map is", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'the wheel zooms with a mouse only, and Playwright has no pinch');
  const menu = page.getByRole('button', { name: 'Menu' });
  const showCountry = page.getByRole('button', { name: 'My country on the map' });
  const czechoslovakia = [
    'bohemia',
    'moravia',
    'czech-silesia',
    'western-slovakia',
    'eastern-slovakia',
  ];
  const lisbon = await page.evaluate(() => window.strategistMap?.regionScreenPoint('lisbon'));
  if (!lisbon) throw new Error('Lisbon has no point on screen');
  await page.mouse.move(lisbon.x, lisbon.y);
  for (let step = 0; step < 5; step++) await page.mouse.wheel(0, -300);
  expect(await onScreen(page, czechoslovakia)).toBe(false);

  await menu.click();
  await showCountry.click();

  await expect(showCountry).toBeHidden();
  expect(await onScreen(page, czechoslovakia)).toBe(true);
  await menu.click();
  await expect(showCountry).toHaveAttribute('aria-pressed', 'true');
  await menu.click();

  await pick(page, 'bohemia', isMobile);
  await menu.click();
  await expect(showCountry).toHaveAttribute('aria-pressed', 'false');
});

test("lists the country's soldiers by region in the army card", async ({ page, isMobile }) => {
  const card = page.locator('app-country-bar .details');
  await pick(page, 'bohemia', isMobile);
  const soldiers = (await garrison(page)).toLocaleString('en');

  await page
    .locator('app-country-bar')
    .getByRole('button', { name: /^Army: / })
    .click();

  await expect(card.locator('.region')).toHaveCount(5);
  await expect(card.locator('.region', { hasText: 'Bohemia' })).toContainText(soldiers);

  await pick(page, 'moravia', isMobile);
  await expect(card).toBeHidden();
});

test('fills the treasury by the income its card showed at the end of the turn', async ({
  page,
}) => {
  const bar = page.locator('app-country-bar');
  const treasury = bar.getByRole('button', { name: /^Treasury: / });
  const coins = (text: string | null) => Number(text?.replace(/[^\d-]/g, '') ?? NaN);
  const before = coins(await treasury.getAttribute('aria-label'));

  await treasury.click();
  const income = coins(await bar.locator('.details [data-line="income"] .number').textContent());
  await passTurn(page);

  // The game starts with the first turn's income already collected.
  expect(before).toBe(income);
  await expect(page.locator('app-turn-bar')).toContainText('Turn 2');
  // What the other countries recruit in the turn leaves their taxes, and so a little of the trade.
  const after = coins(await treasury.getAttribute('aria-label'));
  expect(Math.abs(after - before - income)).toBeLessThan(income / 10_000);
});

test('signs a treaty of open borders from the panel, which the report and the panel then tell', async ({
  page,
  isMobile,
}) => {
  const start = newGame(world, 'CSK', 175);
  // Friends agree for certain.
  const friends: GameState = {
    ...start,
    turn: 2,
    relations: [
      {
        ...{ sides: ['CSK', 'DEU'], peaceSince: 1, grievance: 0, gratitude: 0 },
        ...{ sharedEnemy: 50, missions: [0, 0] },
      },
    ],
  };
  await openGame(page, friends);
  const panel = page.locator('app-region-panel');
  await pick(page, 'saxony', isMobile);
  await expect(panel.locator('.borders')).toHaveCount(0);
  await panel.getByRole('button', { name: 'Open borders' }).click();
  await page.locator('app-turn-bar').getByRole('button', { name: 'Next turn' }).click();

  const report = page.locator('app-turn-report');
  await expect(report).toContainText('Germany: opens its borders with us');
  await report.getByRole('button', { name: 'Close the report' }).click();
  await expect(panel.locator('.borders dd')).toHaveText('open');
  await expect(panel.getByRole('button', { name: 'Close the borders' })).toBeVisible();
});

test('turns the map to the influence of the player, with its legend, and back', async ({
  page,
}) => {
  const legend = page.locator('app-influence-legend');
  const button = page.locator('app-turn-bar').getByRole('button', { name: 'Influence map' });
  // A part of the map clear of the controls, whose looks change under the pointer.
  const map = () => page.screenshot({ clip: { x: 60, y: 120, width: 200, height: 160 } });
  const countries = await map();

  await button.click();
  await expect(legend).toContainText('How the people like us');
  await expect.poll(async () => (await map()).equals(countries)).toBe(false);
  // Beside the legend, where the wider bar leaves room, the map is still in reach.
  const [box, bar] = [await legend.boundingBox(), await page.locator('app-turn-bar').boundingBox()];
  if (!box || !bar) throw new Error('the legend stands above the turn bar');
  expect(bar.x).toBeLessThan(box.x - 4);
  const beside = { x: (bar.x + box.x) / 2, y: box.y + box.height / 2 };
  const under = ({ x, y }: typeof beside) => document.elementFromPoint(x, y)?.tagName;
  expect(await page.evaluate(under, beside)).toBe('CANVAS');

  await button.click();
  await expect(legend).toHaveCount(0);
  await expect.poll(async () => (await map()).equals(countries)).toBe(true);
});

test('draws the map again once the browser restores its lost graphics', async ({ page }) => {
  const before = await page.locator('app-map-host canvas').screenshot();

  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        const canvas = document.querySelector<HTMLCanvasElement>('app-map-host canvas');
        const gl = canvas?.getContext('webgl2') ?? canvas?.getContext('webgl');
        const loss = gl?.getExtension('WEBGL_lose_context');
        if (!canvas || !loss) throw new Error('the map has no WebGL context to lose');
        const restore = () => {
          loss.restoreContext();
        };
        canvas.addEventListener('webglcontextlost', () => setTimeout(restore), { once: true });
        canvas.addEventListener(
          'webglcontextrestored',
          () => {
            resolve();
          },
          { once: true },
        );
        loss.loseContext();
      }),
  );

  await expectCanvas(page, before);
});

test('queues half of a garrison for a neighbour, which it joins at the end of the turn', async ({
  page,
  isMobile,
}) => {
  const panel = page.locator('app-region-panel');
  const region = panel.locator('.region');
  await pick(page, 'moravia', isMobile);
  await expect(region).toHaveText('Moravia');
  const moravia = await garrison(page);
  await pick(page, 'bohemia', isMobile);
  await expect(region).toHaveText('Bohemia');
  const bohemia = await garrison(page);
  const half = Math.ceil(bohemia / 2);

  await panel.getByRole('button', { name: 'Move' }).click();
  await pick(page, 'moravia', isMobile);
  await page.getByRole('dialog').getByRole('button', { name: 'Send' }).click();

  await expect(panel.locator('[data-tab="army"] .badge')).toHaveText('orders given: 1');
  await openTab(page, 'army');
  await expect(panel.locator('.order')).toContainText('→ Moravia');
  await expect(panel.locator('.ordered-out dd')).toHaveText(half.toLocaleString('en'));
  expect(await garrison(page)).toBe(bohemia);

  await passTurn(page);
  await expect(panel.locator('.ordered-out')).toHaveCount(0);
  expect(await garrison(page)).toBe(bohemia - half);
  await pick(page, 'moravia', isMobile);
  await expect(region).toHaveText('Moravia');
  expect(await garrison(page)).toBe(moravia + half);
});

test('captures a neighbour whose garrison it far outweighs, holds it against its partisans, and keeps it after a reload', async ({
  page,
  isMobile,
}) => {
  const panel = page.locator('app-region-panel');
  const region = panel.locator('.region');
  const fresh = newGame(world, 'CSK', 1);
  const strong: GameState = { ...fresh, army: { ...fresh.army, bohemia: 120_000 } };
  const captured = endTurn(
    giveOrder(strong, world, { from: 'bohemia', to: 'upper-austria', size: 60_000 }),
    world,
  );
  expect(captured.battles).toMatchObject([{ region: 'upper-austria', captured: true }]);
  await openGame(page, strong);
  await pick(page, 'upper-austria', isMobile);
  await expect(region).toHaveText('Upper Austria');
  await expect(panel.locator('.country dd')).toHaveText('Austria');
  await pick(page, 'bohemia', isMobile);
  await expect(region).toHaveText('Bohemia');

  await panel.getByRole('button', { name: 'Move' }).click();
  await pick(page, 'upper-austria', isMobile);
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('heading')).toHaveText('Attack Upper Austria');
  await expect(dialog).toContainText('Defenders: unknown');
  await expect(dialog).toContainText('Capture: reputation −2');
  await dialog.getByRole('button', { name: 'Send' }).click();
  await passTurn(page);

  // Bohemia's panel, its attitudes mixed by the turn, reaches over Upper Austria on a phone.
  await pick(page, 'bohemia', isMobile);
  await expect(region).toHaveCount(0);
  await pick(page, 'upper-austria', isMobile);
  await expect(region).toHaveText('Upper Austria');
  await expect(panel.locator('.country dd')).toHaveText('Czechoslovakia');
  // The battle drove its garrison out, and then its partisans struck those who took it.
  expect(captured.risings).toMatchObject([{ region: 'upper-austria', captured: false }]);
  expect(await garrison(page)).toBe(captured.state.army['upper-austria']);
  // Next turn's rise for Austria, the only country liked there while none has any culture yet.
  const saved = await page.evaluate(() => localStorage.getItem('strategist.game'));
  const next = saved ? fromSave(world, JSON.parse(saved)) : undefined;
  const rising = next && uprising(next, 'upper-austria');
  expect(rising?.partisans).toBeGreaterThan(0);
  await expect(panel.locator('.unrest')).toHaveText(
    `Partisans: ${(rising?.partisans ?? 0).toLocaleString('en')} a turn · turns left: 3`,
  );

  await page.reload();
  await expect(page.locator('app-map-host[data-map-ready]')).toBeAttached({ timeout: 30_000 });
  await pick(page, 'upper-austria', isMobile);
  await expect(panel.locator('.country dd')).toHaveText('Czechoslovakia');

  const report = page.locator('app-turn-report');
  await expect(report).toBeHidden();
  await page.locator('app-turn-bar').getByRole('button', { name: 'Turn report' }).click();
  await expect(report.locator('[data-outcome="captured"] .name')).toHaveText('Upper Austria');

  // Its row leads to the region, which closes the report and moves it to the middle of the map.
  await report.getByRole('button', { name: /^Upper Austria/ }).click();
  await report.getByRole('button', { name: 'Show on the map' }).click();
  await expect(report).toBeHidden();
  const offCentre = () =>
    page.evaluate(() => {
      const point = window.strategistMap?.regionScreenPoint('upper-austria');
      if (!point) return Infinity;
      return Math.hypot(point.x - window.innerWidth / 2, point.y - window.innerHeight / 2);
    });
  await expect.poll(offCentre).toBeLessThan(20);
});

test('answers an attack with a war, and reports the battles of each turn', async ({
  page,
  isMobile,
}) => {
  const panel = page.locator('app-region-panel');
  const report = page.locator('app-turn-report');
  const nextTurn = page.locator('app-turn-bar').getByRole('button', { name: 'Next turn' });
  const fresh = newGame(world, 'CSK', 1);
  const weak: GameState = { ...fresh, army: { ...fresh.army, bohemia: 16_000 } };
  await openGame(page, weak);
  await pick(page, 'saxony', isMobile);
  await expect(panel.locator('[data-tab="army"] b')).toHaveText('?');
  await expect(panel.locator('.relations dd')).toHaveText('neutral 0');
  await pick(page, 'bohemia', isMobile);
  await expect(panel.locator('.region')).toHaveText('Bohemia');

  await panel.getByRole('button', { name: 'Move' }).click();
  await pick(page, 'saxony', isMobile);
  await page.getByRole('dialog').getByRole('button', { name: 'Send' }).click();
  await nextTurn.click();
  const repelled = report.locator('[data-outcome="repelled"]');
  await expect(repelled.locator('.name')).toHaveText('Saxony');
  await expect(repelled.locator('.fight')).toHaveCount(0);
  await repelled.getByRole('button', { name: /^Saxony/ }).click();
  // Each of Saxony's defenders is worth 1.5 × 1.25 attackers on German land: outweighed more than
  // three times after a turn, those left of the attackers go home.
  await expect(report).toContainText('Ours: 8,000 · enemy: 15,104 ×1.88 · survived: 3,460');
  await expect(repelled).toContainText('Got away: 3,460');
  await expect(report.locator('.fight .ours')).toHaveText('8,000');
  await expect(report.locator('.fight .foes')).toHaveText('15,104 ×1.88');
  // The open menu lies over the report, its items within reach.
  const menu = page.locator('app-game-menu');
  await menu.getByRole('button', { name: 'Menu' }).click();
  await menu.getByRole('button', { name: 'New game' }).click({ trial: true });
  await menu.getByRole('button', { name: 'Menu' }).click();
  await report.getByRole('button', { name: 'Close the report' }).click();
  await expect(report).toBeHidden();
  const readAgain = page.locator('app-turn-bar').getByRole('button', { name: 'Turn report' });
  await readAgain.click();
  await expect(repelled.locator('.name')).toHaveText('Saxony');
  await readAgain.click();
  await expect(report).toBeHidden();
  await pick(page, 'saxony', isMobile);
  await expect(panel.locator('.war')).toHaveText('At war');
  await expect(panel.locator('.peace')).toHaveText('They refuse peace for now');
  // The war the attack started took 40 from the relations.
  await expect(panel.locator('.relations dd')).toHaveText('hostile −40');
  // It cost Czechoslovakia's reputation 10, and Germany's nothing.
  await expect(panel.locator('.reputation dd')).toHaveText('0');
  await pick(page, 'bohemia', isMobile);
  await expect(panel.locator('.reputation dd')).toHaveText('−10');
  // Which withholds a tenth of its taxes and trade.
  const treasury = page.locator('app-country-bar').getByRole('button', { name: /^Treasury: / });
  await treasury.click();
  await expect(page.locator('app-country-bar [data-line="sanctions"]')).toContainText(
    'Reputation -10: 10% of the taxes and trade',
  );
  await treasury.click();
  await pick(page, 'saxony', isMobile);
  // The battle cost both sides a worth of 4,540: 2,422 of the 15,104 defenders.
  await openTab(page, 'army');
  await expect(panel.locator('.garrison dd')).toHaveText('12,682');
  await expect(panel.locator('.sighted dd')).toHaveText('turn 1');
  await openTab(page, 'defence');
  await expect(panel.locator('.factor dd')).toHaveText(['×1.5', '×1.25']);
  await expect(panel.locator('.strength dd')).toHaveText('×1.88');

  // Germany answers, and Bohemia falls in the turn the core says.
  let game = endTurn(giveOrder(weak, world, { from: 'bohemia', to: 'saxony', size: 8_000 }), world);
  let turns = 0;
  while (game.state.ownership['bohemia'] === 'CSK' && turns++ < 10) {
    game = endTurn(game.state, world);
    await nextTurn.click();
  }
  expect(game.state.ownership['bohemia']).toBe('DEU');
  await expect(report.locator('[data-outcome="lost"] .name')).toContainText(['Bohemia']);
});

test('switches the language and the theme in the settings', async ({ page, isMobile }) => {
  await pick(page, 'bohemia', isMobile);
  const settings = await openSettings(page);

  await settings.locator('[data-language="ru"]').click();
  await expect(page.locator('app-region-panel')).toContainText('Богемия');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ru');

  await settings.locator('[data-theme-choice="dark"]').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  // The switch restyles the one map instead of creating another.
  await expect(page.locator('app-map-host canvas')).toHaveCount(1);

  await settings.getByRole('button', { name: 'Закрыть' }).click();
  await expect(settings).toBeHidden();
});

test('charts the budget in the statistics, and tells its lines', async ({ page }) => {
  await passTurn(page);
  await expect(page.locator('app-turn-bar')).toContainText('Turn 2');
  await page.getByRole('button', { name: 'Statistics' }).click();
  const statistics = page.locator('app-statistics-dialog dialog');
  const chart = statistics.locator('app-budget-chart');

  await expect(chart.locator('[data-band="taxes"]')).toBeVisible();
  await expect(chart.locator('[data-band="upkeep"]')).toBeVisible();
  await expect(statistics.locator('.caption')).toContainText('turn 2');
  await expect(statistics.getByRole('row', { name: /^Taxes \d+% / })).toBeVisible();

  // The turn under the pointer is told in place of the one being played.
  const box = await chart.boundingBox();
  if (!box) throw new Error('the chart is not on screen');
  await page.mouse.move(box.x + 60, box.y + box.height / 2);
  await expect(statistics.locator('.caption')).toContainText('turn 1');
  await page.mouse.move(box.x + box.width - 5, box.y + box.height / 2);
  await expect(statistics.locator('.caption')).toContainText('turn 2');
  // The turn pressed is told again once the pointer has left the chart.
  await page.mouse.click(box.x + 60, box.y + box.height / 2);
  await page.mouse.move(box.x + box.width - 5, box.y + box.height / 2);
  await expect(statistics.locator('.caption')).toContainText('turn 2');
  await page.mouse.move(box.x + 60, box.y - 60);
  await expect(statistics.locator('.caption')).toContainText('turn 1');
  // The keyboard goes along the turns too, from under a pointer left on the chart.
  await page.mouse.move(box.x + 60, box.y + box.height / 2);
  await chart.getByRole('slider').focus();
  await page.keyboard.press('ArrowRight');
  await expect(statistics.locator('.caption')).toContainText('turn 2');
});

test('restores the past turns of the budget of a game begun before the history kept them', async ({
  page,
}) => {
  let state = newGame(world, 'CSK', 96);
  let record = startRecord(state, 'dev');
  for (let played = 0; played < 6; played++) {
    const turn = endTurn(state, world);
    record = recordTurn(record, state, turn.state);
    state = turn.state;
  }
  await page.addInitScript((stored) => {
    localStorage.setItem('strategist.record', stored);
  }, JSON.stringify(record));
  await openGame(page, state);

  await page.getByRole('button', { name: 'Statistics' }).click();

  const chart = page.locator('app-budget-chart');
  await expect(chart.locator('.turn')).toHaveText(['turn 1', '4', '7']);
  await expect(chart.locator('[data-band="taxes"]')).toBeVisible();
});

test('charts the countries in the statistics, and ranks them with values where they are public', async ({
  page,
}) => {
  await passTurn(page);
  await expect(page.locator('app-turn-bar')).toContainText('Turn 2');
  await page.getByRole('button', { name: 'Statistics' }).click();
  const statistics = page.locator('app-statistics-dialog dialog');
  const rows = statistics.locator('ol .row');
  const lines = statistics.locator('app-statistics-chart .line');
  await statistics.getByRole('button', { name: /^Population/ }).click();

  await expect(rows).toHaveCount(51);
  await expect(statistics.locator('.player')).toContainText('Czechoslovakia');
  await expect(statistics.locator('.value')).toHaveCount(51);
  await expect(statistics.locator('.player .value')).toHaveText(/\d/);
  // The player's line and the leader's; a country pressed gets one too.
  await expect(lines).toHaveCount(2);
  await rows.getByText('Poland').click();
  await expect(lines).toHaveCount(3);

  for (const placesOnly of ['Army', 'Espionage']) {
    await statistics.getByRole('button', { name: new RegExp(`^${placesOnly}`) }).click();
    await expect(rows).toHaveCount(51);
    await expect(statistics.locator('.value')).toHaveCount(0);
  }

  await statistics.getByRole('button', { name: 'Close' }).click();
  await expect(statistics).toBeHidden();
});

test('closes the statistics and the settings on a press beside them', async ({ page }) => {
  await page.getByRole('button', { name: 'Statistics' }).click();
  const statistics = page.locator('app-statistics-dialog dialog');
  // On its edge first, where the window has nothing to press.
  const box = await statistics.boundingBox();
  if (!box) throw new Error('the statistics are not on screen');
  await page.mouse.click(box.x + 5, box.y + 5);
  await expect(statistics).toBeVisible();
  await page.mouse.click(5, 5);
  await expect(statistics).toBeHidden();

  const settings = await openSettings(page);
  await expect(settings).toBeVisible();
  await page.mouse.click(5, 5);
  await expect(settings).toBeHidden();
});

test('scrolls the tabs of the statistics sideways, since there are more than seven', async ({
  page,
}) => {
  await page.getByRole('button', { name: 'Statistics' }).click();
  const tabs = page.locator('app-statistics-dialog .tabs');
  await expect(tabs.getByRole('button')).toHaveCount(8);
  await expect(tabs).toHaveClass(/after/);
  // Half of the eighth is in sight.
  const seen = await tabs.evaluate((row) => {
    const eighth = row.children[7]?.getBoundingClientRect();
    const right = row.getBoundingClientRect().right;
    return eighth ? (right - eighth.left) / eighth.width : 0;
  });
  expect(seen).toBeGreaterThan(0.3);
  expect(seen).toBeLessThan(0.7);

  await tabs.getByRole('button').nth(6).click();
  await expect(tabs).toHaveClass(/before/);
});

test('builds more spies a border than a neighbour and sees its garrison', async ({
  page,
  isMobile,
}) => {
  const panel = page.locator('app-region-panel');
  const bar = page.locator('app-country-bar');
  await pick(page, 'saxony', isMobile);
  await openTab(page, 'army');
  await expect(panel.locator('.garrison dd')).toHaveText('unknown');

  // Czechoslovakia has nine borders; Germany starts at a hundredth of its budget over its fifteen.
  const treasury = bar.getByRole('button', { name: /^Treasury: / });
  await treasury.click();
  await bar.getByRole('slider', { name: 'Espionage: share of the budget' }).fill('30');
  await expect(bar.locator('[data-line="espionage"]')).toContainText(/Borders: 9 × 0.*30%/);

  await passTurn(page);
  await expect(page.locator('app-turn-bar')).toContainText('Turn 2');
  await expect(panel.locator('.garrison dd')).toHaveText('15,104');
  await expect(panel.locator('.sighted')).toHaveCount(0);
  await treasury.click();
  await expect(bar.locator('[data-line="espionage"]')).toContainText(/Borders: 9 × [\d.]*[1-9]/);

  // The spies that see the garrison also tell how likely a war is.
  await treasury.click();
  await openTab(page, 'country');
  await expect(panel.locator('.war-chance dd')).toHaveText(/^\d+(\.\d+)?% a turn$/);
});

test('raises the welfare of the country by its share of the budget, the others keeping theirs', async ({
  page,
  isMobile,
}) => {
  const welfare = page.locator('app-region-panel .welfare dd');
  const bar = page.locator('app-country-bar');
  await pick(page, 'bohemia', isMobile);
  // Czechoslovakia starts with the 6 % that hold its welfare.
  await expect(welfare).toHaveText('68');

  await bar.getByRole('button', { name: /^Treasury: / }).click();
  const slider = (line: string) =>
    bar.getByRole('slider', { name: `${line}: share of the budget` });
  await slider('Culture').fill('30');
  await slider('Welfare').fill('50');
  await expect(slider('Culture')).toHaveValue('30');
  await expect(bar.locator('[data-line="welfare"]')).toContainText(/holds 96.*50%/);
  await expect(welfare).toHaveText('68 (+0.7 a turn)');

  await passTurn(page);
  await expect(page.locator('app-turn-bar')).toContainText('Turn 2');
  await expect(welfare).toHaveText('69 (+0.7 a turn)');
});

test('moves a share of the budget by its buttons, pressed or held, the others keeping theirs, and back', async ({
  page,
  isMobile,
}) => {
  const bar = page.locator('app-country-bar');
  await pick(page, 'bohemia', isMobile);
  await bar.getByRole('button', { name: /^Treasury: / }).click();
  const percent = (line: string) => bar.locator(`[data-line="${line}"] .percent`);
  const press = async (name: string) => {
    const button = bar.getByRole('button', { name });
    await (isMobile ? button.tap() : button.click());
  };
  await bar.getByRole('slider', { name: 'Culture: share of the budget' }).fill('94');
  await expect(percent('income')).toHaveText('0%');

  // The bar only shows the share: a touch on it moves nothing.
  const box = await bar.locator('[data-line="espionage"] .bar').boundingBox();
  if (!box) throw new Error('the bar is not on screen');
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(percent('espionage')).toHaveText('0%');

  await press('Culture: less');
  await press('Espionage: more');
  await expect(percent('espionage')).toHaveText('1%');
  await expect(percent('culture')).toHaveText('93%');
  await expect(percent('income')).toHaveText('0%');

  await bar.getByRole('button', { name: 'Espionage: more' }).hover();
  await page.mouse.down();
  await expect(percent('espionage')).toHaveText(/^\d\d%$/);
  await page.mouse.up();
  await expect(percent('welfare')).toHaveText('6%');
  await expect(percent('culture')).toHaveText('93%');
  await expect(percent('income')).toHaveText(/^-\d+%$/);
  await expect(bar.locator('[data-line="culture"] .was')).toHaveText('was 0');

  await press('Back to the start of the turn');
  await expect(percent('culture')).toHaveText('0%');
  await expect(percent('income')).toHaveText('94%');
});

test('pays for shares beyond the budget until the treasury runs out, then lowers them and tells it', async ({
  page,
  isMobile,
}) => {
  const bar = page.locator('app-country-bar');
  await pick(page, 'bohemia', isMobile);
  const treasury = bar.getByRole('button', { name: /^Treasury: / });
  await treasury.click();
  const percent = (line: string) => bar.locator(`[data-line="${line}"] .percent`);
  const spend = (line: string, share: string) =>
    bar.getByRole('slider', { name: `${line}: share of the budget` }).fill(share);
  const endTurn = async (turn: string) => {
    await page.locator('app-turn-bar').getByRole('button', { name: 'Next turn' }).click();
    await expect(page.locator('app-turn-bar')).toContainText(turn);
  };

  // Czechoslovakia starts with 94 % of a budget in its treasury.
  await spend('Culture', '94');
  await spend('Espionage', '45');
  await spend('Army training', '45');
  await expect(percent('income')).toHaveText('-90%');
  await endTurn('Turn 2');
  const cuts = page.locator('app-turn-report .news li', { hasText: 'The treasury is empty' });
  await expect(cuts).toHaveCount(0);

  await endTurn('Turn 3');
  await expect(cuts).toHaveText([/6% → 0%/, /45% → 0%/, /94% → 55%/]);
  await treasury.click();
  await expect(percent('welfare')).toHaveText('0%');
  await expect(percent('espionage')).toHaveText('0%');
  await expect(percent('culture')).toHaveText('55%');
  await expect(percent('training')).toHaveText('45%');
  await expect(percent('income')).toHaveText('0%');
});

test('builds up the culture of the country by its share of the budget', async ({
  page,
  isMobile,
}) => {
  const culture = page.locator('app-region-panel .culture dd');
  const bar = page.locator('app-country-bar');
  await pick(page, 'bohemia', isMobile);
  await expect(culture).toHaveText('0');

  await bar.getByRole('button', { name: /^Treasury: / }).click();
  await bar.getByRole('slider', { name: 'Culture: share of the budget' }).fill('60');
  await expect(bar.locator('[data-line="culture"]')).toContainText(/holds \d+.*60%/);
  await expect(culture).toHaveText(/^0 \(\+\d(\.\d)? a turn\)$/);

  await passTurn(page);
  await expect(page.locator('app-turn-bar')).toContainText('Turn 2');
  await expect(culture).toHaveText(/^[1-9] \(\+\d(\.\d)? a turn\)$/);
});

test('trains the army of the country by its share of the budget', async ({ page, isMobile }) => {
  const training = page.locator('app-region-panel .training dd');
  const bar = page.locator('app-country-bar');
  await pick(page, 'bohemia', isMobile);
  await openTab(page, 'army');
  await expect(training).toHaveText('0');

  await bar.getByRole('button', { name: /^Treasury: / }).click();
  await bar.getByRole('slider', { name: 'Army training: share of the budget' }).fill('40');
  await expect(bar.locator('[data-line="training"]')).toContainText(/holds \d+.*40%/);
  await expect(training).toHaveText(/^0 \(\+\d(\.\d)? a turn\)$/);

  await passTurn(page);
  await expect(page.locator('app-turn-bar')).toContainText('Turn 2');
  await expect(training).toHaveText(/^[1-9] \(\+\d(\.\d)? a turn\)$/);
});

test('sends a mission to a neighbour, which the next turn counts in the relations and the treasury card', async ({
  page,
  isMobile,
}) => {
  const panel = page.locator('app-region-panel');
  await pick(page, 'saxony', isMobile);
  await panel.getByRole('button', { name: 'Send a mission' }).click();
  await expect(panel.getByRole('button', { name: 'Recall the mission' })).toBeVisible();
  await passTurn(page);
  await expect(page.locator('app-turn-bar')).toContainText('Turn 2');

  await expect(panel.locator('.reason')).toHaveText(/Your mission\s*\+1/);
  await page
    .locator('app-country-bar')
    .getByRole('button', { name: /^Treasury: / })
    .click();
  await expect(page.locator('app-country-bar [data-line="mission"]')).toContainText(
    'Germany: 2% of what is collected',
  );
});

test('ends a turn and grows the population', async ({ page, isMobile }) => {
  await pick(page, 'bohemia', isMobile);
  const population = (await openTab(page, 'people')).locator('.population dd');
  const people = async () => Number((await population.textContent())?.replace(/\D/g, ''));
  const before = await people();
  const turnBar = page.locator('app-turn-bar');
  await expect(turnBar).toContainText('Turn 1');

  await turnBar.getByRole('button', { name: 'Next turn' }).click();

  await expect(turnBar).toContainText('Turn 2');
  expect(await people()).toBeGreaterThan(before);
});

test('tells after every turn what it changed, and keeps a tile open for the next', async ({
  page,
}) => {
  const report = page.locator('app-turn-report');
  const nextTurn = page.locator('app-turn-bar').getByRole('button', { name: 'Next turn' });
  const people = report.getByRole('button', { name: /^Population/ });
  const growth = report.locator('.causes li', { hasText: 'growth' });
  await expect(report).toBeHidden();

  await nextTurn.click();
  await expect(people).toHaveAttribute('aria-expanded', 'false');
  await people.click();
  await expect(growth).toContainText(/\+\d/);

  await nextTurn.click();
  await expect(page.locator('app-turn-bar')).toContainText('Turn 3');
  await expect(growth).toContainText(/\+\d/);

  await page.reload();
  await page.locator('app-turn-bar').getByRole('button', { name: 'Turn report' }).click();
  await expect(people).toHaveAttribute('aria-expanded', 'true');
});

test('hides the region panel when the selected region is picked again', async ({
  page,
  isMobile,
}) => {
  const panel = page.locator('app-region-panel');
  await pick(page, 'bohemia', isMobile);
  await expect(panel).toContainText('Bohemia');

  await pick(page, 'bohemia', isMobile);

  await expect(panel).toBeHidden();
});

test('recruits soldiers in a region, who join its garrison at the end of the turn', async ({
  page,
  isMobile,
}) => {
  const panel = page.locator('app-region-panel');
  const treasury = page.locator('app-country-bar').getByRole('button', { name: /^Treasury: / });
  const count = (text: string | null) => Number(text?.replace(/[^\d-]/g, '') ?? NaN);
  await pick(page, 'bohemia', isMobile);
  await expect(panel.locator('.region')).toHaveText('Bohemia');
  const before = await garrison(page);
  const coins = count(await treasury.getAttribute('aria-label'));

  await panel.getByRole('button', { name: 'Recruit' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('slider').fill('5000');
  await dialog.getByRole('button', { name: 'Recruit' }).click();

  await openTab(page, 'army');
  await expect(panel.locator('.recruiting b')).toHaveText((5_000).toLocaleString('en'));
  await expect(treasury).toHaveAttribute(
    'aria-label',
    `Treasury: ${(coins - 5_000 * ARMY.recruitPrice).toLocaleString('en')}`,
  );

  await passTurn(page);
  await expect(panel.locator('.recruiting')).toHaveCount(0);
  expect(await garrison(page)).toBe(before + 5_000);
});

test('disbands soldiers of a region, who go home at the end of the turn', async ({
  page,
  isMobile,
}) => {
  const panel = page.locator('app-region-panel');
  await pick(page, 'bohemia', isMobile);
  await expect(panel.locator('.region')).toHaveText('Bohemia');
  const before = await garrison(page);

  await panel.getByRole('button', { name: 'Disband' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('slider').fill('2000');
  await dialog.getByRole('button', { name: 'Disband' }).click();

  await openTab(page, 'army');
  await expect(panel.locator('.disbanding b')).toHaveText((2_000).toLocaleString('en'));

  await passTurn(page);
  await expect(panel.locator('.disbanding')).toHaveCount(0);
  expect(await garrison(page)).toBe(before - 2_000);
});

test.describe('on a wide screen', () => {
  test.use({ viewport: { width: 3000, height: 1200 } });

  test('starts with the overview, without armies', async ({ page }) => {
    expect(await visibleMarkers(page)).toEqual([]);
  });
});

test.describe('on a narrow phone', () => {
  test.use({ viewport: { width: 320, height: 640 } });

  test('keeps the region panel with its Move and Recruit whole and clear of the turn bar', async ({
    page,
    isMobile,
  }) => {
    const settings = await openSettings(page);
    await settings.locator('[data-language="ru"]').click();
    await settings.getByRole('button', { name: 'Закрыть' }).click();
    await pick(page, 'bohemia', isMobile);
    const panel = page.locator('app-region-panel');
    await expect(panel).toContainText('Чехословакия');
    await expect(panel.getByRole('button', { name: 'Набрать' })).toBeVisible();

    for (const tab of ['people', 'army', 'defence', 'country'] as const) {
      await openTab(page, tab);
      // The panel, its rows of buttons and the buttons, whose words do not wrap.
      const cut = await panel.evaluate((element) =>
        [element, ...element.querySelectorAll('.tabs, .actions, button')]
          .filter(({ scrollWidth, clientWidth }) => scrollWidth > clientWidth)
          .map(({ textContent }) => textContent),
      );
      expect(cut).toEqual([]);
    }
    const [a, b] = await Promise.all([
      panel.boundingBox(),
      page.locator('app-turn-bar').boundingBox(),
    ]);
    if (!a || !b) throw new Error('the panels are not on screen');
    expect(a.x).toBeGreaterThanOrEqual(12);
    expect(a.x + a.width).toBeLessThanOrEqual(320 - 12);
    const overlap =
      a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
    expect(overlap).toBe(false);
  });

  test('keeps the country bar and its card 12 px clear of the screen edges', async ({ page }) => {
    // Iceland begins with the bar's widest numbers in Russian: thousands in all three.
    await openGame(page, newGame(world, 'ISL', 96));
    const settings = await openSettings(page);
    await settings.locator('[data-language="ru"]').click();
    await settings.getByRole('button', { name: 'Закрыть' }).click();
    const bar = page.locator('app-country-bar');

    await bar.getByRole('button', { name: /^Население: / }).click();

    const card = bar.locator('.details');
    await expect(card).toContainText('По регионам');
    const clear = async (parts: readonly Locator[]) => {
      for (const box of await Promise.all(parts.map((part) => part.boundingBox()))) {
        if (!box) throw new Error('the bar or its card is not on screen');
        expect(box.x).toBeGreaterThanOrEqual(12);
        expect(box.x + box.width).toBeLessThanOrEqual(320 - 12);
      }
    };
    await clear([bar.locator('.bar'), card]);

    // The treasury's card holds the widest line, and the tiles of the shares.
    await bar.getByRole('button', { name: /^Казна: / }).click();
    await expect(card).toContainText('Шпионаж');
    await clear([card, ...(await card.locator('app-share-tile button').all())]);
    expect(await card.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
  });

  test('leaves the next turn in reach under the shares of the budget', async ({ page }) => {
    await page
      .locator('app-country-bar')
      .getByRole('button', { name: /^Treasury: / })
      .click();
    const card = page.locator('app-country-bar .details');
    await expect(card).toContainText('What is left of the budget');

    const [above, below] = await Promise.all([
      card.boundingBox(),
      page.locator('app-turn-bar').boundingBox(),
    ]);
    if (!above || !below) throw new Error('the card or the turn bar is not on screen');
    expect(above.y + above.height).toBeLessThanOrEqual(below.y - 8);

    await page.locator('app-turn-bar').getByRole('button', { name: 'Next turn' }).click();
    await expect(page.locator('app-turn-bar')).toContainText('Turn 2');
  });

  test('fits the statistics on the screen, the list scrolling under the chart', async ({
    page,
  }) => {
    const settings = await openSettings(page);
    await settings.locator('[data-language="ru"]').click();
    await settings.getByRole('button', { name: 'Закрыть' }).click();
    await page.getByRole('button', { name: 'Статистика' }).click();
    const statistics = page.locator('app-statistics-dialog dialog');
    const fits = (part: string) =>
      statistics.locator(part).evaluate((element) => element.scrollWidth <= element.clientWidth);
    expect(await fits('.caption')).toBe(true);
    expect(await fits('app-budget-table')).toBe(true);

    // The longest name an indicator has.
    await statistics.getByRole('button', { name: /^Благосостояние/ }).click();
    await expect(statistics.locator('ol .row')).toHaveCount(51);

    // Nothing sticks out of the window or its list, and only the list scrolls down.
    expect(await fits('.caption')).toBe(true);
    expect(await fits('ol')).toBe(true);
    expect(
      await statistics.evaluate(
        (element) =>
          element.scrollWidth <= element.clientWidth &&
          element.scrollHeight <= element.clientHeight,
      ),
    ).toBe(true);
    const box = await statistics.boundingBox();
    if (!box) throw new Error('the statistics are not on screen');
    expect(box.y + box.height).toBeLessThanOrEqual(640);
    await expect(statistics.getByRole('button', { name: 'Закрыть' })).toBeInViewport();
  });

  test('keeps the turn report 12 px clear of the screen edges and below the country bar', async ({
    page,
  }) => {
    // The order is given before the game opens: on this screen the panel of Bohemia covers Saxony.
    await openGame(
      page,
      giveOrder(newGame(world, 'CSK', 96), world, { from: 'bohemia', to: 'saxony', size: 13_251 }),
    );
    await page.locator('app-turn-bar').getByRole('button', { name: 'Next turn' }).click();

    const card = page.locator('app-turn-report');
    await expect(card.locator('[data-outcome="goesOn"] .name')).toHaveText('Saxony');
    const [report, bar] = await Promise.all([
      card.boundingBox(),
      page.locator('app-country-bar .bar').boundingBox(),
    ]);
    if (!report || !bar) throw new Error('the report or the country bar is not on screen');
    expect(report.x).toBeGreaterThanOrEqual(12);
    expect(report.x + report.width).toBeLessThanOrEqual(320 - 12);
    expect(report.y).toBeGreaterThan(bar.y + bar.height);

    // The browsers of these tests hide the scrollbar, so its room is taken from the list by hand.
    await page.addStyleTag({
      content: 'app-turn-report .parts { padding-right: 21px !important }',
    });
    await card.getByRole('button', { name: /^Saxony/ }).click();
    for (const part of ['.parts', '.tile', '.level', '.row', '.fight', '.ends']) {
      // The measuring waits for nothing, and would find no part of a row still opening.
      await expect(card.locator(part).first()).toBeVisible();
      const cuts = await card
        .locator(part)
        .evaluateAll((found) => found.map((element) => element.scrollWidth - element.clientWidth));
      expect(Math.max(...cuts), part).toBeLessThanOrEqual(0);
    }
  });
});

test.describe('on a short phone', () => {
  test.use({ viewport: { width: 320, height: 360 } });

  test('lets the country card reach the bottom of the screen before it scrolls', async ({
    page,
  }) => {
    const card = page.locator('app-country-bar .details');
    const scrolls = () => card.evaluate((element) => element.scrollHeight > element.clientHeight);
    const bottom = async () => {
      const box = await card.boundingBox();
      if (!box) throw new Error('the card is not on screen');
      return box.y + box.height;
    };

    await page
      .locator('app-country-bar')
      .getByRole('button', { name: /^Population: / })
      .click();

    await expect(card).toContainText('By region');
    expect(await scrolls()).toBe(false);
    expect(await bottom()).toBeLessThanOrEqual(360 - 12);

    await page.setViewportSize({ width: 320, height: 300 });

    await expect.poll(scrolls).toBe(true);
    expect(await bottom()).toBeLessThanOrEqual(300 - 12);
  });
});

test('resumes the saved game after a reload', async ({ page }) => {
  const turnBar = page.locator('app-turn-bar');
  await turnBar.getByRole('button', { name: 'Next turn' }).click();
  await expect(turnBar).toContainText('Turn 2');

  await page.reload();

  await expect(turnBar).toContainText('Turn 2');
});

test('starts a new game from the menu once confirmed', async ({ page, isMobile }) => {
  const turnBar = page.locator('app-turn-bar');
  await turnBar.getByRole('button', { name: 'Next turn' }).click();
  const dialog = page.getByRole('dialog', { name: 'Start a new game?' });

  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('button', { name: 'New game' }).click();
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(dialog).toBeHidden();
  await expect(turnBar).toContainText('Turn 2');

  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('button', { name: 'New game' }).click();
  await dialog.getByRole('button', { name: 'Start new game' }).click();
  await expect(page.locator('app-country-picker')).toContainText('Choose your country');
  await expect(turnBar).toBeHidden();

  await playCzechoslovakia(page, isMobile);
});

test('hovers no region under the controls above the map', async ({ page, isMobile }) => {
  test.skip(isMobile, 'touch has no hover');
  const hovered = () => page.evaluate(() => window.strategistMap?.hoveredRegion());
  const point = await page.evaluate(() => window.strategistMap?.regionScreenPoint('bohemia'));
  if (!point) throw new Error('Bohemia is not on screen');
  await page.mouse.move(point.x, point.y);
  await expect.poll(hovered).toBe('bohemia');

  // The turn bar in the bottom-right corner lies over land.
  const bar = await page.locator('app-turn-bar').boundingBox();
  if (!bar) throw new Error('the turn bar is not on screen');
  await page.mouse.move(bar.x + bar.width / 2, bar.y + bar.height / 2);

  await expect.poll(hovered).toBeUndefined();
});
