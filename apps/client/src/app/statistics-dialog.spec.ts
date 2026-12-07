import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';

import en from '../../public/i18n/en.json';
import { Preferences } from './preferences';
import { StatisticsDialog } from './statistics-dialog';
import { playTestGame, stubDialogs, TEST_DEVICE, TEST_TRANSLOCO } from './testing';

async function render() {
  stubDialogs();
  TestBed.configureTestingModule({
    imports: [StatisticsDialog, TEST_TRANSLOCO],
    providers: TEST_DEVICE,
  });
  await playTestGame();
  const fixture = TestBed.createComponent(StatisticsDialog);
  await fixture.whenStable();
  const element = fixture.nativeElement as HTMLElement;
  const open = async () => {
    fixture.componentInstance.open();
    await fixture.whenStable();
  };
  const click = async (selector: string) => {
    const button = element.querySelector<HTMLButtonElement>(selector);
    if (!button) throw new Error(`no button "${selector}"`);
    button.click();
    await fixture.whenStable();
  };
  const rows = () =>
    [...element.querySelectorAll('tbody tr')].map((row) =>
      [...row.querySelectorAll('td')].map((cell) => cell.textContent.trim()),
    );
  return { fixture, element, open, click, rows, dialog: () => element.querySelector('dialog') };
}

describe('StatisticsDialog', () => {
  it('opens under its title and closes', async () => {
    const { element, open, click, dialog } = await render();
    expect(dialog()?.open).toBe(false);

    await open();
    expect(dialog()?.open).toBe(true);
    expect(element.querySelector('h2')?.textContent.trim()).toBe(en.statistics.title);

    await click('.actions button');
    expect(dialog()?.open).toBe(false);
  });

  it('lists the countries only while open', async () => {
    const { open, click, rows } = await render();
    expect(rows()).toEqual([]);

    await open();
    expect(rows()).toHaveLength(3);

    await click('.actions button');
    expect(rows()).toEqual([]);
  });

  it('ranks the countries by treasury without the coins, each by its flag, the player marked', async () => {
    const { element, open, rows } = await render();

    await open();

    expect(element.querySelector('[data-stat="treasury"]')?.getAttribute('aria-pressed')).toBe(
      'true',
    );
    expect(rows()).toEqual([
      ['1', 'Germany'],
      ['2', 'France'],
      ['3', 'Austria'],
    ]);
    expect(
      [...element.querySelectorAll('tbody img')].map((flag) => flag.getAttribute('src')),
    ).toEqual([
      'data/scenarios/europe-modern/flags/DEU.svg',
      'data/scenarios/europe-modern/flags/FRA.svg',
      'data/scenarios/europe-modern/flags/AUT.svg',
    ]);
    expect([...element.querySelectorAll('tr.player')].map((row) => row.textContent)).toEqual([
      expect.stringContaining('France'),
    ]);
  });

  it('ranks the countries by population, each with its people', async () => {
    const { open, click, rows } = await render();

    await open();
    await click('[data-stat="population"]');

    expect(rows()).toEqual([
      ['1', 'Germany', '13M'],
      ['2', 'France', '6.7M'],
      ['3', 'Austria', '760K'],
    ]);
  });

  it('ranks the countries by army without the soldiers', async () => {
    const { open, click, rows } = await render();

    await open();
    await click('[data-stat="army"]');

    expect(rows()).toEqual([
      ['1', 'Germany'],
      ['2', 'Austria'],
      ['3', 'France'],
    ]);
  });

  it('names the columns for a screen reader, the values where the ranking gives them', async () => {
    const { element, open, click } = await render();
    const headers = () =>
      [...element.querySelectorAll('thead th[scope="col"]')].map((header) =>
        header.textContent.trim(),
      );

    await open();
    expect(headers()).toEqual([en.statistics.place, en.statistics.country]);

    await click('[data-stat="population"]');
    expect(headers()).toEqual([en.statistics.place, en.statistics.country, en.country.population]);
  });

  it('names the countries in the language chosen', async () => {
    const { fixture, open, rows } = await render();
    TestBed.inject(Preferences).setLanguage('ru');
    await fixture.whenStable();

    await open();

    expect(rows().map(([, name]) => name)).toEqual(['Германия', 'Франция', 'Австрия']);
  });
});
