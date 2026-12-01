import { TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';
import { growthPerTurn, newGame, toSave } from '@strategist/core';
import { describe, expect, it } from 'vitest';

import en from '../../public/i18n/en.json';
import { CountryBar } from './country-bar';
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
}: { started?: boolean; army?: Readonly<Record<string, number>> } = {}) {
  stubDialogs();
  TestBed.configureTestingModule({ imports: [CountryBar, TEST_TRANSLOCO], providers: TEST_DEVICE });
  if (army) {
    const fresh = newGame(TEST_WORLD, 'FRA', TEST_SEED);
    TestBed.inject(MemoryGameStorage).saved = toSave({
      ...fresh,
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
    rows: () =>
      [...element.querySelectorAll('.details .region')].map((row) =>
        [...row.querySelectorAll('td')].map((cell) => cell.textContent.trim()),
      ),
  };
}

describe('CountryBar', () => {
  it("shows the player's population and army in compact notation, named whole", async () => {
    const { stat } = await render();

    expect(stat('population')?.textContent).toContain('6.7M');
    expect(stat('population')?.getAttribute('aria-label')).toBe('Population: 6,700,000');
    expect(stat('army')?.textContent).toContain('27K');
    expect(stat('army')?.getAttribute('aria-label')).toBe('Army: 26,800');
  });

  it('draws the icon of each number', async () => {
    const { stat } = await render();

    expect(stat('population')?.querySelector('svg path')?.getAttribute('d')).toBe(
      ICONS.population.path,
    );
    expect(stat('army')?.querySelector('svg path')?.getAttribute('d')).toBe(ICONS.army.path);
  });

  it('holds only the menu before a game', async () => {
    const { element } = await render({ started: false });

    expect(element.querySelector('app-game-menu')).not.toBeNull();
    expect(element.querySelectorAll('[data-stat]')).toHaveLength(0);
  });

  it('opens the population card with the total, the growth per turn and the regions', async () => {
    const { stat, click, card, rows } = await render();

    await click(stat('population'));

    expect(stat('population')?.getAttribute('aria-expanded')).toBe('true');
    expect(card()?.querySelector('h2')?.textContent).toContain(en.country.population);
    expect(card()?.querySelector('.total')?.textContent.trim()).toBe('6,700,000');
    expect(card()?.querySelector('.growth')?.textContent).toContain(
      `+${Math.round(growthPerTurn(6_700_000)).toLocaleString('en')}`,
    );
    expect(card()?.querySelector('.growth')?.textContent).toContain('0.5% a year');
    expect(rows()).toEqual([
      ['Brittany', '3,400,000'],
      ['Normandy', '3,300,000'],
    ]);
  });

  it('lists the army of every region of the country, largest first', async () => {
    const { stat, click, card, rows } = await render({ army: { brittany: 5_000 } });

    await click(stat('army'));

    expect(card()?.querySelector('.total')?.textContent.trim()).toBe('18,200');
    expect(card()?.querySelector('.growth')).toBeNull();
    expect(rows()).toEqual([
      ['Normandy', '13,200'],
      ['Brittany', '5,000'],
    ]);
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
    const { fixture, stat, click, card } = await render();

    TestBed.inject(Preferences).setLanguage('ru');
    TestBed.inject(TranslocoService).setActiveLang('ru');
    await fixture.whenStable();
    await click(stat('population'));

    expect(stat('population')?.textContent).toMatch(/6,7\s*млн/);
    expect(stat('population')?.getAttribute('aria-label')).toMatch(/^Население: 6\s700\s000$/);
    expect(card()?.querySelector('.growth')?.textContent).toMatch(/0,5\s*% в год/);
  });
});
