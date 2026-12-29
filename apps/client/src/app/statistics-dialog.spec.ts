import { ApplicationRef } from '@angular/core';
import type { Provider } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';
import { endTurn, newGame, recordTurn, startHistory, startRecord, toSave } from '@strategist/core';
import { describe, expect, it } from 'vitest';

import en from '../../public/i18n/en.json';
import { GameStore } from './game';
import { ICONS } from './icons';
import { SEEK_PAST } from './past';
import type { SeekPast } from './past';
import { Preferences } from './preferences';
import { StatisticsDialog } from './statistics-dialog';
import {
  loadTestWorld,
  MemoryGameStorage,
  MemoryHistoryStorage,
  MemoryRecordStorage,
  playTestGame,
  setShare,
  stubDialogs,
  TEST_DEVICE,
  TEST_TRANSLOCO,
  TEST_WORLD,
} from './testing';

/** The words of `element`, those of its parts told apart as their boxes are on the screen. */
function textOf(element: Element | null | undefined): string {
  return [...(element?.childNodes ?? [])]
    .map((node) =>
      node instanceof Element ? textOf(node) : node instanceof Text ? node.data.trim() : '',
    )
    .filter((words) => words !== '')
    .join(' ')
    .replace(/\s+/g, ' ');
}

/** The window over a game of France, or the one `begin` opens, and what the player does in it. */
async function render(begin = playTestGame, providers: Provider[] = []) {
  stubDialogs();
  TestBed.configureTestingModule({
    imports: [StatisticsDialog, TEST_TRANSLOCO],
    providers: [...TEST_DEVICE, ...providers],
  });
  await begin();
  const fixture = TestBed.createComponent(StatisticsDialog);
  await fixture.whenStable();
  const element = fixture.nativeElement as HTMLElement;
  const openBudget = async () => {
    fixture.componentInstance.open();
    await fixture.whenStable();
  };
  const click = async (selector: string) => {
    const button = element.querySelector<HTMLButtonElement>(selector);
    if (!button) throw new Error(`no button "${selector}"`);
    button.click();
    await fixture.whenStable();
  };
  const pick = (stat: string) => click(`.tabs [data-stat="${stat}"]`);
  const cells = (row: Element) =>
    ['.place', '.name', '.moved', '.value']
      .map((cell) => textOf(row.querySelector(cell)))
      .filter((words) => words !== '');
  return {
    fixture,
    element,
    openBudget,
    /** Opens the window on the population, or on the indicator picked last. */
    open: async () => {
      await openBudget();
      if (element.querySelector('.tabs [data-stat="budget"][aria-pressed="true"]')) {
        await pick('population');
      }
    },
    click,
    game: TestBed.inject(GameStore),
    pick,
    rows: () => [...element.querySelectorAll('ol .row')].map(cells),
    caption: () => textOf(element.querySelector('.caption')),
    drawn: () =>
      [...element.querySelectorAll<HTMLElement>('ol [aria-pressed="true"]')].map(
        (row) => row.dataset['country'],
      ),
    dialog: () => element.querySelector('dialog'),
  };
}

describe('StatisticsDialog', () => {
  it('opens under its title and closes with its ✕', async () => {
    const { element, open, click, dialog } = await render();
    expect(dialog()?.open).toBe(false);

    await open();
    expect(dialog()?.open).toBe(true);
    expect(textOf(element.querySelector('h2'))).toBe(en.statistics.title);
    expect(element.querySelector('.close')?.getAttribute('aria-label')).toBe(en.statistics.close);

    await click('.close');
    expect(dialog()?.open).toBe(false);
  });

  it('lists the countries only while open', async () => {
    const { open, click, rows } = await render();
    expect(rows()).toEqual([]);

    await open();
    expect(rows()).toHaveLength(3);

    await click('.close');
    expect(rows()).toEqual([]);
  });

  it('opens on the budget of the turn being played, as the player has set it', async () => {
    const { fixture, element, openBudget, caption } = await render();
    const lines = () => [...element.querySelectorAll('app-budget-table tr')].map(textOf);

    await openBudget();

    expect(caption()).toBe('Budget turn 1 6.86M');
    expect(textOf(element.querySelector('.none'))).toBe(en.statistics.noChart);
    expect(lines()).toEqual([
      'Income 6.86M',
      'Trade 2% 157K',
      'Taxes 98% 6.7M',
      'Spending 6.86M',
      'Army upkeep 4% 268K',
      'Welfare 6% 395K',
      'To the treasury 90% 6.19M',
    ]);

    setShare('culture', 50);
    await fixture.whenStable();
    expect(lines()).toContain('Culture 48% 3.29M');
  });

  it('charts the budgets of the turns played and tells that of the one pointed at', async () => {
    const { fixture, element, openBudget, caption, game } = await render();
    setShare('culture', 100);
    game.endTurn();
    setShare('culture', 0);
    game.endTurn();
    await openBudget();
    expect(element.querySelector('.none')).toBeNull();
    expect(caption()).toMatch(/^Budget turn 3 /);
    const culture = () => textOf(element.querySelector('app-budget-table [data-line="culture"]'));
    expect(culture()).toBe('Culture 0% 0');

    const chart = element.querySelector('app-budget-chart');
    chart?.dispatchEvent(new MouseEvent('pointermove', { clientX: 0 }));
    await fixture.whenStable();
    expect(caption()).toMatch(/^Budget turn 1 /);
    expect(culture()).toMatch(/^Culture 96% 6.\d+M$/);

    chart?.dispatchEvent(new MouseEvent('pointerleave'));
    await fixture.whenStable();
    expect(caption()).toMatch(/^Budget turn 3 /);
  });

  it('charts the budget from the first turn its history has one of', async () => {
    const { element, openBudget, game } = await render();
    for (let turn = 1; turn <= 104; turn++) game.endTurn();
    await openBudget();
    const turns = () => [...element.querySelectorAll('app-budget-chart .turn')].map(textOf);
    expect(turns()).toEqual(['turn 1', '53', '105']);

    element.querySelector<HTMLButtonElement>('[data-period="last100"]')?.click();
    await TestBed.inject(ApplicationRef).whenStable();
    expect(turns()).toEqual(['turn 6', '56', '105']);
  });

  it('tells how far the past turns of the budget are restored', async () => {
    const seek: SeekPast = (_, onPercent) => {
      onPercent(40);
      return new Promise(() => undefined);
    };
    const { fixture, element, openBudget, game } = await render(async () => {
      const state = newGame(TEST_WORLD, 'FRA', 3);
      const turn = endTurn(state, TEST_WORLD);
      TestBed.inject(MemoryGameStorage).saved = toSave(turn.state);
      TestBed.inject(MemoryRecordStorage).saved = recordTurn(
        startRecord(state, 'dev'),
        state,
        turn.state,
      );
      TestBed.inject(MemoryHistoryStorage).saved = startHistory(turn.state);
      await loadTestWorld();
    }, [{ provide: SEEK_PAST, useValue: seek }]);

    await openBudget();

    expect(textOf(element.querySelector('.none'))).toBe('Restoring past turns: 40%');

    // The chart begins without waiting for them.
    game.endTurn();
    await fixture.whenStable();
    expect(textOf(element.querySelector('.note'))).toBe('Restoring past turns: 40%');
    expect(element.querySelector('app-budget-chart')).not.toBeNull();
    expect(element.querySelector('.none')).toBeNull();
  });

  it("has a tab for the budget and one for each indicator with its icon, its name and the player's place", async () => {
    const { element, open } = await render();

    await open();

    const tabs = [...element.querySelectorAll('.tabs button')];
    expect(tabs.map(textOf)).toEqual([
      en.statistics.budget,
      `${en.country.treasury} #2`,
      `${en.country.population} #2`,
      `${en.country.army} #3`,
      `${en.country.welfare} #1`,
      `${en.country.culture} #1`,
      `${en.country.espionage} #1`,
      `${en.country.reputation} #1`,
    ]);
    expect(tabs.map((tab) => tab.querySelector('path')?.getAttribute('d'))).toEqual(
      (
        [
          'budget',
          'treasury',
          'population',
          'army',
          'welfare',
          'culture',
          'espionage',
          'reputation',
        ] as const
      ).map((stat) => ICONS[stat].path),
    );
    expect(
      tabs.flatMap((tab, index) => (tab.getAttribute('aria-pressed') === 'true' ? [index] : [])),
    ).toEqual([2]);
  });

  it('ranks the countries by population, each by its flag and with its people, the player marked', async () => {
    const { element, open, rows, caption } = await render();

    await open();

    expect(rows()).toEqual([
      ['1', 'Germany', '13M'],
      ['2', 'France', '6.7M'],
      ['3', 'Austria', '760K'],
    ]);
    expect(caption()).toBe('Population place 2 6.7M');
    expect(textOf(element.querySelector('.note'))).toBe(en.statistics.choose);
    expect(
      [...element.querySelectorAll('ol app-country-flag img')].map((flag) =>
        flag.getAttribute('src'),
      ),
    ).toEqual([
      'data/scenarios/europe-modern/flags/DEU.svg',
      'data/scenarios/europe-modern/flags/FRA.svg',
      'data/scenarios/europe-modern/flags/AUT.svg',
    ]);
    expect([...element.querySelectorAll('.player')].map(textOf)).toEqual([
      expect.stringContaining('France'),
    ]);
  });

  it('gives of a secret indicator the places, and the value of the player alone', async () => {
    const { fixture, element, open, pick, rows, caption, game } = await render();
    await open();

    await pick('army');
    expect(rows()).toEqual([
      ['1', 'Germany'],
      ['2', 'Austria'],
      ['3', 'France'],
    ]);
    expect(caption()).toBe('Army place 3 27K');
    expect(textOf(element.querySelector('.note'))).toBe(en.statistics.placesOnly);

    await pick('treasury');
    expect(rows()).toEqual([
      ['1', 'Germany'],
      ['2', 'France'],
      ['3', 'Austria'],
    ]);
    // As the country bar tells it, less the 5M of the recruits ordered.
    expect(caption()).toBe('Treasury place 2 6.2M');
    game.recruit('brittany', 5_000);
    await fixture.whenStable();
    expect(caption()).toBe('Treasury place 2 1.2M');
  });

  it('ranks the countries by the level of their spies', async () => {
    const { open, pick, rows, caption, game } = await render();
    // France spends a tenth of its 6,589,452 coins; Germany and Austria start at a hundredth of
    // theirs, and Germany's are more.
    setShare('espionage', 10);
    game.endTurn();

    await open();
    await pick('espionage');

    expect(rows().map(([place, name]) => [place, name])).toEqual([
      ['1', 'France'],
      ['2', 'Germany'],
      ['3', 'Austria'],
    ]);
    expect(caption()).toContain('3.3');
  });

  it('gives equal values one place', async () => {
    const { open, pick, rows, game } = await render();
    // France's attack on Bavaria starts a war, which costs its reputation 10.
    game.order({ from: 'normandy', to: 'bavaria', size: 1_000 });
    game.endTurn();

    await open();
    await pick('reputation');

    expect(rows()).toEqual([
      ['1', 'Austria', '0'],
      ['1', 'Germany', '0'],
      ['3', 'France', '−10'],
    ]);
  });

  it('tells how the places moved, from the first turn that told them apart', async () => {
    const { open, click, pick, rows, caption, game } = await render();
    setShare('culture', 100);
    game.endTurn();
    await open();
    await pick('culture');
    // All three began without culture and shared the first place, which is nothing to fall from.
    expect(rows().map((row) => row.slice(0, 2))).toEqual([
      ['1', 'France'],
      ['2', 'Germany'],
      ['3', 'Austria'],
    ]);
    expect(rows().map((row) => row.length)).toEqual([3, 3, 3]);
    await click('.close');

    setShare('culture', 0);
    // Untrained, France would fall before its culture has worn.
    setShare('training', 30);
    for (let turn = 0; turn < 40; turn++) game.endTurn();
    await open();

    expect(rows().map((row) => row.slice(0, 3))).toEqual([
      ['1', 'Austria', '▲2 up 2'],
      ['2', 'Germany', expect.any(String)],
      ['3', 'France', '▼2 down 2'],
    ]);
    expect(caption()).toMatch(/^Culture place 3 ▼2 down 2 \S+$/);
  });

  it('charts the turns played, once there are two', async () => {
    const { element, open, game, fixture } = await render();
    await open();
    expect(element.querySelector('app-statistics-chart')).toBeNull();
    expect(textOf(element.querySelector('.none'))).toBe(en.statistics.noChart);

    game.endTurn();
    await fixture.whenStable();

    expect(element.querySelector('.none')).toBeNull();
    expect(element.querySelector('app-statistics-chart svg')?.getAttribute('aria-label')).toBe(
      'Population by turns',
    );
  });

  it('draws the leader beside the player until the player picks another', async () => {
    const { element, open, click, pick, drawn, game } = await render();
    game.endTurn();
    await open();
    const lines = () => element.querySelectorAll('app-statistics-chart .line').length;
    expect(drawn()).toEqual(['DEU']);
    expect(lines()).toBe(2);

    // Nobody lives better than anybody else, and Austria comes first by its id.
    await pick('reputation');
    expect(drawn()).toEqual(['AUT']);

    await pick('population');
    await click('[data-country="AUT"]');
    expect(drawn()).toEqual(['DEU', 'AUT']);
    expect(lines()).toBe(3);

    await click('[data-country="DEU"]');
    expect(drawn()).toEqual(['AUT']);
    // The choice stays from tab to tab, an empty one too.
    await click('[data-country="AUT"]');
    await pick('welfare');
    expect(drawn()).toEqual([]);
    expect(lines()).toBe(1);
  });

  it('charts the period the player picks', async () => {
    const { element, open, click, game } = await render();
    for (let turn = 1; turn <= 104; turn++) game.endTurn();
    await open();
    const turns = () =>
      [...element.querySelectorAll('app-statistics-chart text[text-anchor]')].map(textOf);
    expect(turns()).toEqual(['turn 1', '53', '105']);

    await click('[data-period="last100"]');

    expect(element.querySelector('[data-period="last100"]')?.getAttribute('aria-pressed')).toBe(
      'true',
    );
    expect(turns()).toEqual(['turn 6', '56', '105']);
  });

  it('names the countries and the places in the language chosen', async () => {
    const { fixture, element, open, rows } = await render();
    TestBed.inject(Preferences).setLanguage('ru');
    await fixture.whenStable();

    await open();

    expect(rows().map(([, name]) => name)).toEqual(['Германия', 'Франция', 'Австрия']);
    // The test shell leaves the translations of the page to a switch of its own.
    TestBed.inject(TranslocoService).setActiveLang('ru');
    await fixture.whenStable();
    expect(textOf(element.querySelector('[data-stat="army"]'))).toBe('Армия 3-е');
    expect(textOf(element.querySelector('.caption'))).toBe('Население 2-е место 6,7 млн');
  });
});
