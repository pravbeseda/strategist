import { TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';
import { growthPerTurn, newGame, toSave } from '@strategist/core';
import { describe, expect, it } from 'vitest';

import en from '../../public/i18n/en.json';
import { CountryBar } from './country-bar';
import { GameStore } from './game';
import { ICONS } from './icons';
import { Preferences } from './preferences';
import {
  loadTestWorld,
  MemoryGameStorage,
  playTestGame,
  stubDialogs,
  TEST_DEVICE,
  TEST_SEED,
  TEST_TRANSLOCO,
  TEST_WORLD,
} from './testing';

async function render({
  started = true,
  army,
  treasury,
}: { started?: boolean; army?: Readonly<Record<string, number>>; treasury?: number } = {}) {
  stubDialogs();
  TestBed.configureTestingModule({ imports: [CountryBar, TEST_TRANSLOCO], providers: TEST_DEVICE });
  if (army || treasury !== undefined) {
    const fresh = newGame(TEST_WORLD, 'FRA', TEST_SEED);
    TestBed.inject(MemoryGameStorage).saved = toSave({
      ...fresh,
      countries:
        treasury === undefined ? fresh.countries : { ...fresh.countries, FRA: { treasury } },
      army: { ...fresh.army, ...army },
    });
    await loadTestWorld();
  } else if (started) {
    await playTestGame();
  } else {
    await loadTestWorld();
  }
  const fixture = TestBed.createComponent(CountryBar);
  await fixture.whenStable();
  const element = fixture.nativeElement as HTMLElement;
  const stat = (name: string) => element.querySelector<HTMLButtonElement>(`[data-stat="${name}"]`);
  const click = async (button: HTMLElement | null | undefined) => {
    if (!button) throw new Error('no button');
    button.click();
    await fixture.whenStable();
  };
  return {
    fixture,
    element,
    stat,
    click,
    card: () => element.querySelector<HTMLElement>('.details'),
    /** The lines above the regions: what each counts, and how much. */
    lines: () =>
      [...element.querySelectorAll('.details [data-line]')].map((row) =>
        [...row.querySelectorAll('td')].map((cell) => cell.textContent.replace(/\s+/g, ' ').trim()),
      ),
    rows: () =>
      [...element.querySelectorAll('.details .region')].map((row) =>
        [...row.querySelectorAll('td')].map((cell) => cell.textContent.trim()),
      ),
  };
}

describe('CountryBar', () => {
  it("shows the player's treasury, population and army in compact notation, named whole", async () => {
    const { element, stat } = await render({ treasury: 15_603_456.4 });

    expect(
      [...element.querySelectorAll<HTMLElement>('[data-stat]')].map((s) => s.dataset['stat']),
    ).toEqual(['treasury', 'population', 'army']);
    expect(stat('treasury')?.textContent).toContain('16M');
    expect(stat('treasury')?.getAttribute('aria-label')).toBe('Treasury: 15,603,456');
    expect(stat('population')?.textContent).toContain('6.7M');
    expect(stat('population')?.getAttribute('aria-label')).toBe('Population: 6,700,000');
    expect(stat('army')?.textContent).toContain('27K');
    expect(stat('army')?.getAttribute('aria-label')).toBe('Army: 26,800');
  });

  it('draws the icon of each number', async () => {
    const { stat } = await render();

    expect(stat('treasury')?.querySelector('svg path')?.getAttribute('d')).toBe(
      ICONS.treasury.path,
    );
    expect(stat('population')?.querySelector('svg path')?.getAttribute('d')).toBe(
      ICONS.population.path,
    );
    expect(stat('army')?.querySelector('svg path')?.getAttribute('d')).toBe(ICONS.army.path);
  });

  it('holds only the menu before a game', async () => {
    const { element } = await render({ started: false });

    expect(element.querySelector('app-game-menu')).not.toBeNull();
    expect(element.querySelectorAll('[data-stat]')).toHaveLength(0);
    expect(element.querySelector('.statistics')).toBeNull();
  });

  it('opens the statistics from the button right of the army, which closes the card', async () => {
    const { element, stat, click, card } = await render();
    const button = element.querySelector<HTMLButtonElement>('.statistics');
    await click(stat('army'));

    await click(button);

    expect(stat('army')?.nextElementSibling).toBe(button);
    expect(button?.getAttribute('aria-label')).toBe(en.statistics.title);
    expect(button?.querySelector('svg path')?.getAttribute('d')).toBe(ICONS.statistics.path);
    expect(element.querySelector<HTMLDialogElement>('app-statistics-dialog dialog')?.open).toBe(
      true,
    );
    expect(card()).toBeNull();
  });

  it('opens the treasury card with the taxes, the army upkeep and the income per turn', async () => {
    const { stat, click, card, lines, rows } = await render({ treasury: 1_234.6 });

    await click(stat('treasury'));

    expect(card()?.querySelector('h2')?.textContent).toContain(en.country.treasury);
    expect(card()?.querySelector('.total')?.textContent.trim()).toBe('1,235');
    expect(lines()).toEqual([
      ['Taxes People: 6,700,000 × 1', '+6,700,000'],
      ['Army upkeep Soldiers: 26,800 × 10', '-268,000'],
      ['Income per turn', '+6,432,000'],
    ]);
    expect(rows()).toEqual([]);
    expect(card()?.textContent).not.toContain(en.country.byRegion);
  });

  it('opens the population card with the total, the growth per turn and the regions', async () => {
    const { stat, click, card, lines, rows } = await render();

    await click(stat('population'));

    expect(stat('population')?.getAttribute('aria-expanded')).toBe('true');
    expect(card()?.querySelector('h2')?.textContent).toContain(en.country.population);
    expect(card()?.querySelector('.total')?.textContent.trim()).toBe('6,700,000');
    expect(lines()).toEqual([
      [
        'Growth per turn 0.5% a year',
        `+${Math.round(growthPerTurn(6_700_000)).toLocaleString('en')}`,
      ],
    ]);
    expect(rows()).toEqual([
      ['Brittany', '3,400,000'],
      ['Normandy', '3,300,000'],
    ]);
  });

  it('opens the army card with its upkeep per turn and the regions, largest first', async () => {
    const { stat, click, card, lines, rows } = await render({ army: { brittany: 5_000 } });

    await click(stat('army'));

    expect(card()?.querySelector('.total')?.textContent.trim()).toBe('18,200');
    expect(lines()).toEqual([['Upkeep per turn 10 a soldier', '-182,000']]);
    expect(rows()).toEqual([
      ['Normandy', '13,200'],
      ['Brittany', '5,000'],
    ]);
  });

  it('shows the treasury less the recruitment, and the recruits in the treasury and army cards', async () => {
    const { fixture, stat, click, card, lines } = await render();
    TestBed.inject(GameStore).recruit('brittany', 1_000);
    await fixture.whenStable();

    expect(stat('treasury')?.getAttribute('aria-label')).toBe('Treasury: 5,432,000');
    await click(stat('treasury'));
    expect(card()?.querySelector('.total')?.textContent.trim()).toBe('5,432,000');
    expect(lines()).toEqual([
      ['Taxes People: 6,699,000 × 1', '+6,699,000'],
      ['Army upkeep Soldiers: 27,800 × 10', '-278,000'],
      ['Income per turn', '+6,421,000'],
      ['Recruitment Recruits: 1,000 × 1,000', '-1,000,000'],
    ]);

    await click(stat('army'));
    expect(card()?.querySelector('.total')?.textContent.trim()).toBe('26,800');
    expect(lines()).toEqual([
      ['Recruits', '+1,000'],
      ['Upkeep per turn 10 a soldier', '-278,000'],
    ]);

    TestBed.inject(Preferences).setLanguage('ru');
    TestBed.inject(TranslocoService).setActiveLang('ru');
    await fixture.whenStable();
    expect(lines()[0]?.[0]).toBe('Рекруты');
    await click(stat('treasury'));
    expect(lines()[3]?.[0]).toBe('Набор Рекрутов: 1 000 × 1 000');
  });

  it('shows no sign on an upkeep of 0', async () => {
    const { stat, click, lines } = await render({ army: { brittany: 0, normandy: 0 } });

    await click(stat('army'));

    expect(lines()).toEqual([['Upkeep per turn 10 a soldier', '0']]);
  });

  it('closes the card on a second click, on ✕ and on Escape', async () => {
    const { fixture, stat, click, card } = await render();

    await click(stat('army'));
    await click(stat('army'));
    expect(card()).toBeNull();

    await click(stat('army'));
    await click(card()?.querySelector<HTMLElement>('.close'));
    expect(card()).toBeNull();

    await click(stat('army'));
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await fixture.whenStable();
    expect(card()).toBeNull();
    expect(stat('army')?.getAttribute('aria-expanded')).toBe('false');
  });

  it('switches the card to another number', async () => {
    const { stat, click, card } = await render();

    await click(stat('population'));
    await click(stat('army'));

    expect(card()?.querySelector('h2')?.textContent).toContain(en.country.army);
    expect(stat('population')?.getAttribute('aria-expanded')).toBe('false');
  });

  it('speaks the chosen language', async () => {
    const { fixture, stat, click, lines } = await render();

    TestBed.inject(Preferences).setLanguage('ru');
    TestBed.inject(TranslocoService).setActiveLang('ru');
    await fixture.whenStable();
    await click(stat('population'));

    expect(stat('population')?.textContent).toMatch(/6,7\s*млн/);
    expect(stat('population')?.getAttribute('aria-label')).toMatch(/^Население: 6\s700\s000$/);
    expect(stat('treasury')?.getAttribute('aria-label')).toMatch(/^Казна: 6\s432\s000$/);
    expect(lines()[0]?.[0]).toMatch(/^Прирост за ход 0,5\s*% в год$/);

    await click(stat('treasury'));
    expect(lines().map(([label]) => label)).toEqual([
      'Налоги Жителей: 6 700 000 × 1',
      'Содержание армии Солдат: 26 800 × 10',
      'Доход за ход',
    ]);

    await click(stat('army'));
    expect(lines()).toEqual([['Содержание за ход по 10 на солдата', '-268 000']]);
  });
});
