import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';

import en from '../../public/i18n/en.json';
import { GameStore } from './game';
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
  const pick = async (stat: string) => {
    const select = element.querySelector('select');
    if (!select) throw new Error('no indicator to pick');
    select.value = stat;
    select.dispatchEvent(new Event('change'));
    await fixture.whenStable();
  };
  const rows = () =>
    [...element.querySelectorAll('tbody tr')].map((row) =>
      [...row.querySelectorAll('td')].map((cell) => cell.textContent.trim()),
    );
  return {
    fixture,
    element,
    open,
    click,
    pick,
    rows,
    dialog: () => element.querySelector('dialog'),
  };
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

    const select = element.querySelector('select');
    expect(select?.getAttribute('aria-label')).toBe(en.statistics.indicator);
    expect(select?.value).toBe('treasury');
    expect([...(select?.options ?? [])].map((option) => option.textContent.trim())).toEqual([
      en.country.treasury,
      en.country.population,
      en.country.army,
      en.country.welfare,
      en.country.culture,
      en.country.espionage,
      en.country.reputation,
    ]);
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
    const { open, pick, rows } = await render();

    await open();
    await pick('population');

    expect(rows()).toEqual([
      ['1', 'Germany', '13M'],
      ['2', 'France', '6.7M'],
      ['3', 'Austria', '760K'],
    ]);
  });

  it('ranks the countries by army without the soldiers', async () => {
    const { open, pick, rows } = await render();

    await open();
    await pick('army');

    expect(rows()).toEqual([
      ['1', 'Germany'],
      ['2', 'Austria'],
      ['3', 'France'],
    ]);
  });

  it('ranks the countries by what their spies were paid as the last turn ended, without the coins', async () => {
    const { open, pick, rows } = await render();
    const game = TestBed.inject(GameStore);
    // France spends a tenth of its 6,589,452 coins; Germany and Austria start at a hundredth of
    // theirs, and Germany's are more.
    game.setShare('espionage', 10);
    game.endTurn();

    await open();
    await pick('espionage');

    expect(rows()).toEqual([
      ['1', 'France'],
      ['2', 'Germany'],
      ['3', 'Austria'],
    ]);
  });

  it('ranks the countries by welfare from the best off, each with its welfare', async () => {
    const { open, pick, rows } = await render();
    const game = TestBed.inject(GameStore);
    game.setShare('welfare', 50);
    game.endTurn();

    await open();
    await pick('welfare');

    expect(rows()[0]).toEqual(['1', 'France', '64']);
    expect(
      rows()
        .slice(1)
        .map(([, , value]) => value),
    ).toEqual(['63', '63']);
  });

  it('ranks the countries by culture from the most, each with its culture', async () => {
    const { open, pick, rows } = await render();
    const game = TestBed.inject(GameStore);
    game.setShare('culture', 100);
    game.endTurn();

    await open();
    await pick('culture');

    expect(rows()[0]).toEqual(['1', 'France', '4.9']);
  });

  it('ranks the countries by reputation from the cleanest, each with its reputation', async () => {
    const { open, pick, rows } = await render();
    const game = TestBed.inject(GameStore);
    // France's attack on Bavaria starts a war, which costs its reputation 10.
    game.order({ from: 'normandy', to: 'bavaria', size: 1_000 });
    game.endTurn();

    await open();
    await pick('reputation');

    expect(rows()).toEqual([
      ['1', 'Austria', '0'],
      ['2', 'Germany', '0'],
      ['3', 'France', '−10'],
    ]);
  });

  it('names the columns for a screen reader, the values where the ranking gives them', async () => {
    const { element, open, pick } = await render();
    const headers = () =>
      [...element.querySelectorAll('thead th[scope="col"]')].map((header) =>
        header.textContent.trim(),
      );

    await open();
    expect(headers()).toEqual([en.statistics.place, en.statistics.country]);

    await pick('population');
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
