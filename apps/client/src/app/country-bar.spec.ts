import { TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';
import { growthPerTurn, loadWorld, newGame, toSave } from '@strategist/core';
import type { Relation, War } from '@strategist/core';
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
  squaresInARow,
  stubDialogs,
  TEST_DEVICE,
  TEST_SEED,
  TEST_TRANSLOCO,
  TEST_WORLD,
} from './testing';
import { WorldStore } from './world';

/** The rows of the partners under the trade. */
const partners = (element: HTMLElement) =>
  [...element.querySelectorAll('.partner')].map((row) =>
    [...row.querySelectorAll('td')].map((cell) => cell.textContent.replace(/\s+/g, ' ').trim()),
  );

async function render({
  started = true,
  army,
  treasury,
  reputation = 0,
  welfare = 63,
  relations = [],
  wars = [],
}: {
  started?: boolean;
  army?: Readonly<Record<string, number>>;
  treasury?: number;
  reputation?: number;
  welfare?: number;
  relations?: Relation[];
  wars?: War[];
} = {}) {
  stubDialogs();
  TestBed.configureTestingModule({ imports: [CountryBar, TEST_TRANSLOCO], providers: TEST_DEVICE });
  if (army || treasury !== undefined) {
    const fresh = newGame(TEST_WORLD, 'FRA', TEST_SEED);
    TestBed.inject(MemoryGameStorage).saved = toSave({
      ...fresh,
      // A reputation, a welfare, relations and a war first move as a turn ends.
      turn:
        reputation < 0 || welfare !== 63 || relations.length > 0 || wars.length > 0
          ? 2
          : fresh.turn,
      relations,
      wars,
      countries:
        treasury === undefined
          ? fresh.countries
          : {
              ...fresh.countries,
              FRA: {
                treasury,
                espionage: 0,
                espionagePaid: 0,
                reputation,
                culture: 0,
                welfare,
                welfareShare: 0,
              },
            },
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
    /** The slider of the spies, or of another `setting`. */
    slider: (setting: 'welfare' | 'espionage' | 'culture' = 'espionage') =>
      element.querySelector<HTMLInputElement>(`[data-slider="${setting}"] input`),
    /** Moves the slider of `setting` to `value`, and lets it go when `released`. */
    slide: async (
      value: number,
      released: boolean,
      setting: 'welfare' | 'espionage' | 'culture' = 'espionage',
    ) => {
      const slider = element.querySelector<HTMLInputElement>(`[data-slider="${setting}"] input`);
      if (!slider) throw new Error('no slider');
      slider.value = String(value);
      slider.dispatchEvent(new Event(released ? 'change' : 'input'));
      await fixture.whenStable();
    },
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

  it('opens the treasury card with the taxes, the trade, the welfare, the army upkeep, the espionage, the culture and the income per turn', async () => {
    const { stat, click, card, lines, rows } = await render({ treasury: 1_234.6 });

    await click(stat('treasury'));

    expect(card()?.querySelector('h2')?.textContent).toContain(en.country.treasury);
    expect(card()?.querySelector('.total')?.textContent.trim()).toBe('1,235');
    expect(lines()).toEqual([
      ['Taxes People: 6,700,000 × 1 (welfare 63)', '+6,700,000'],
      ['Trade', '+157,452'],
      ['Welfare 0% of what is collected, holds 1', '0'],
      ['Army upkeep Soldiers: 26,800 × 10', '-268,000'],
      ['Espionage Borders: 1 × 0 (0% of the budget)', '0'],
      ['Culture 0% of the income', '0'],
      ['Income per turn', '+6,589,452'],
    ]);
    expect(rows()).toEqual([]);
    expect(card()?.textContent).not.toContain(en.country.byRegion);
  });

  it('shows under the trade what the reputation withholds from it and the taxes, in the chosen language', async () => {
    const { fixture, stat, click, lines } = await render({ treasury: 0, reputation: -40 });

    await click(stat('treasury'));

    expect(lines()).toEqual([
      ['Taxes People: 6,700,000 × 1 (welfare 63)', '+6,700,000'],
      ['Trade', '+159,027'],
      ['Sanctions Reputation -40: 40% of the taxes and trade', '-2,743,611'],
      ['Welfare 0% of what is collected, holds 1', '0'],
      ['Army upkeep Soldiers: 26,800 × 10', '-268,000'],
      ['Espionage Borders: 1 × 0 (0% of the budget)', '0'],
      ['Culture 0% of the income', '0'],
      ['Income per turn', '+3,847,416'],
    ]);

    TestBed.inject(Preferences).setLanguage('ru');
    TestBed.inject(TranslocoService).setActiveLang('ru');
    await fixture.whenStable();
    expect(lines()[2]).toEqual(['Санкции Репутация -40: 40 % налогов и торговли', '-2 743 611']);
  });

  it('lists under the trade what each partner brings, the most first, and why a friend or an enemy differs, in the chosen language', async () => {
    const sides = ['DEU', 'FRA'] as const;
    const friends = await render({
      treasury: 0,
      relations: [
        { sides, peaceSince: 2, grievance: 0, sharedEnemy: 40, gratitude: 0, missions: [0, 0] },
      ],
    });
    await friends.click(friends.stat('treasury'));

    expect(friends.lines()[1]).toEqual(['Trade', '+298,150']);
    expect(partners(friends.element)).toEqual([
      ['Germany (friendly ×2)', '+281,057'],
      ['Austria', '+17,093'],
    ]);
    expect(friends.element.querySelector('.partner img')?.getAttribute('src')).toContain('DEU');

    TestBed.inject(Preferences).setLanguage('ru');
    TestBed.inject(TranslocoService).setActiveLang('ru');
    await friends.fixture.whenStable();
    expect(partners(friends.element)).toEqual([
      ['Германия (дружба ×2)', '+281 057'],
      ['Австрия', '+17 093'],
    ]);

    TestBed.resetTestingModule();
    const enemies = await render({ treasury: 0, wars: [{ sides, calmSince: 2 }] });
    await enemies.click(enemies.stat('treasury'));

    expect(enemies.lines()[1]).toEqual(['Trade', '+17,093']);
    expect(partners(enemies.element)).toEqual([
      ['Austria', '+17,093'],
      ['Germany (hostile)', '0'],
    ]);

    TestBed.inject(Preferences).setLanguage('ru');
    TestBed.inject(TranslocoService).setActiveLang('ru');
    await enemies.fixture.whenStable();
    expect(partners(enemies.element)).toEqual([
      ['Австрия', '+17 093'],
      ['Германия (вражда)', '0'],
    ]);
  });

  it('sums up the partners after the five that bring the most, in the chosen language', async () => {
    stubDialogs();
    TestBed.configureTestingModule({
      imports: [CountryBar, TEST_TRANSLOCO],
      providers: TEST_DEVICE,
    });
    const ids = ['FRA', 'DEU', 'AUT', 'CHE', 'ITA', 'ESP', 'PRT', 'BEL'];
    const lands = ids.map((id) => id.toLowerCase());
    const each = (of: string[], value: number) => Object.fromEntries(of.map((id) => [id, value]));
    const names = (id: string) => ({ en: id, ru: id });
    TestBed.inject(GameStore);
    TestBed.inject(WorldStore).loaded.set({
      world: loadWorld(
        {
          regions: lands.map((id) => ({ id, names: names(id) })),
          // A row of countries, each further one's trade a half of the one before.
          neighbours: Object.fromEntries(
            lands.map((id, i) => [
              id,
              each(
                lands.filter((_, j) => Math.abs(i - j) === 1),
                100,
              ),
            ]),
          ),
        },
        {
          countries: ids.map((id) => ({
            id,
            names: names(id),
            nation: names(id),
            color: '#7fa8d1',
          })),
          ownership: Object.fromEntries(ids.map((id) => [id.toLowerCase(), id])),
          population: each(lands, 1_000_000),
          army: each(lands, 1_000),
          welfare: each(ids, 63),
        },
      ),
      topology: squaresInARow(lands),
    });
    TestBed.inject(GameStore).start('FRA');
    const fixture = TestBed.createComponent(CountryBar);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    element.querySelector<HTMLButtonElement>('[data-stat="treasury"]')?.click();
    await fixture.whenStable();

    expect(partners(element)).toEqual([
      ['DEU', '+15,000'],
      ['AUT', '+7,500'],
      ['CHE', '+3,750'],
      ['ITA', '+1,875'],
      ['ESP', '+938'],
      ['Others: 2', '+703'],
    ]);

    TestBed.inject(Preferences).setLanguage('ru');
    TestBed.inject(TranslocoService).setActiveLang('ru');
    await fixture.whenStable();
    expect(partners(element).at(-1)).toEqual(['Остальные: 2', '+703']);
  });

  it('counts the mission between the sanctions and the upkeep, naming its country, in the chosen language', async () => {
    const { fixture, stat, click, lines } = await render({ treasury: 0 });
    TestBed.inject(GameStore).setMission('DEU');
    await fixture.whenStable();
    await click(stat('treasury'));

    expect(lines()[2]).toEqual(['Mission Germany: 2% of what is collected', '-137,149']);
    expect(lines().at(-1)).toEqual(['Income per turn', '+6,452,303']);

    TestBed.inject(Preferences).setLanguage('ru');
    TestBed.inject(TranslocoService).setActiveLang('ru');
    await fixture.whenStable();
    expect(lines()[2]).toEqual(['Миссия Германия: 2 % собранного', '-137 149']);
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

    expect(stat('treasury')?.getAttribute('aria-label')).toBe('Treasury: 5,246,579');
    await click(stat('treasury'));
    expect(card()?.querySelector('.total')?.textContent.trim()).toBe('5,246,579');
    expect(lines()).toEqual([
      ['Taxes People: 6,699,000 × 1 (welfare 63)', '+6,699,000'],
      ['Trade', '+157,441'],
      ['Welfare 5% of what is collected, holds 60', '-342,822'],
      ['Army upkeep Soldiers: 27,800 × 10', '-278,000'],
      ['Espionage Borders: 1 × 0 (0% of the budget)', '0'],
      ['Culture 0% of the income', '0'],
      ['Income per turn', '+6,235,619'],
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
    expect(lines()[7]?.[0]).toBe('Набор Рекрутов: 1 000 × 1 000');
  });

  it('shows the treasury less the forts ordered, and their levels in the treasury card', async () => {
    const { fixture, stat, click, card, lines } = await render();
    const game = TestBed.inject(GameStore);
    game.fortify('brittany');
    game.fortify('normandy');
    await fixture.whenStable();

    expect(stat('treasury')?.getAttribute('aria-label')).toBe('Treasury: 4,246,579');
    await click(stat('treasury'));
    expect(card()?.querySelector('.total')?.textContent.trim()).toBe('4,246,579');
    expect(lines().at(-1)).toEqual(['Forts Levels: 2', '-2,000,000']);

    TestBed.inject(Preferences).setLanguage('ru');
    TestBed.inject(TranslocoService).setActiveLang('ru');
    await fixture.whenStable();
    expect(lines().at(-1)?.[0]).toBe('Укрепления Уровней: 2');
  });

  it('sets the coins for the spies on each border with a slider, the numbers following it as it moves', async () => {
    const { stat, click, slider, slide, lines } = await render();
    const game = TestBed.inject(GameStore);
    await click(stat('treasury'));

    // France's budget of 6,246,579 coins may all go to its one border, Bavaria.
    expect([slider()?.min, slider()?.max, slider()?.step, slider()?.value]).toEqual([
      '0',
      '6246579',
      '100000',
      '0',
    ]);
    expect(slider()?.getAttribute('aria-label')).toBe(en.country.espionageSum);

    await slide(600_000, false);
    expect(lines().slice(4, 7)).toEqual([
      ['Espionage Borders: 1 × 600,000 (10% of the budget)', '-600,000'],
      ['Culture 0% of the income', '0'],
      ['Income per turn', '+5,646,579'],
    ]);
    expect(game.state()?.countries['FRA']?.espionage).toBe(0);

    await slide(600_000, true);
    expect(game.state()?.countries['FRA']?.espionage).toBe(600_000);
    expect(lines()[4]).toEqual(['Espionage Borders: 1 × 600,000 (10% of the budget)', '-600,000']);
    expect(slider()?.value).toBe('600000');
  });

  it('drops a sum the slider was not let go at once the card closes', async () => {
    const { stat, click, slide, slider, lines } = await render();
    await click(stat('treasury'));
    await slide(600_000, false);

    await click(stat('treasury'));
    await click(stat('treasury'));

    expect(lines()[4]).toEqual(['Espionage Borders: 1 × 0 (0% of the budget)', '0']);
    expect(slider()?.value).toBe('0');
  });

  it('shows what the budget pays of a sum set past it', async () => {
    const { fixture, stat, click, slider, lines } = await render();
    TestBed.inject(GameStore).setEspionage(9_000_000);
    await fixture.whenStable();

    await click(stat('treasury'));

    // What is left is a part of a coin.
    expect(lines().slice(4, 7)).toEqual([
      ['Espionage Borders: 1 × 6,246,579 (100% of the budget)', '-6,246,579'],
      ['Culture 0% of the income', '0'],
      ['Income per turn', '0'],
    ]);
    expect(slider()?.max).toBe('6246579');
  });

  it('offers no slider for the spies while the army costs all the taxes and the trade', async () => {
    const { stat, click, slider, lines } = await render({ army: { normandy: 1_000_000 } });

    await click(stat('treasury'));

    expect(slider()).toBeNull();
    expect(lines()[4]).toEqual(['Espionage Borders: 1 × 0 (0% of the budget)', '0']);
    expect(slider('culture')).not.toBeNull();
    expect(lines()[5]).toEqual(['Culture 0% of the income', '0']);
  });

  it('sets the share of the income for culture with a slider of whole percents, after the spies', async () => {
    const { fixture, stat, click, slider, slide, lines } = await render();
    const game = TestBed.inject(GameStore);
    game.setEspionage(246_579);
    await fixture.whenStable();
    await click(stat('treasury'));

    expect([
      slider('culture')?.min,
      slider('culture')?.max,
      slider('culture')?.step,
      slider('culture')?.value,
    ]).toEqual(['0', '100', '1', '0']);
    expect(slider('culture')?.getAttribute('aria-label')).toBe(en.country.cultureShare);

    // The spies leave 6,000,000 coins, a quarter of which goes to culture.
    await slide(25, false, 'culture');
    expect(lines().slice(5, 7)).toEqual([
      ['Culture 25% of the income', '-1,500,000'],
      ['Income per turn', '+4,500,000'],
    ]);
    expect(game.state()?.countries['FRA']?.culture).toBe(0);

    await slide(25, true, 'culture');
    expect(game.state()?.countries['FRA']?.culture).toBe(25);
    expect(slider('culture')?.value).toBe('25');

    TestBed.inject(Preferences).setLanguage('ru');
    TestBed.inject(TranslocoService).setActiveLang('ru');
    await fixture.whenStable();
    expect(lines()[5]).toEqual(['Культура 25 % дохода', '-1 500 000']);
  });

  it('sets the share of the taxes and the trade for welfare with a slider, telling what it holds', async () => {
    const { fixture, stat, click, slider, slide, lines } = await render();
    const game = TestBed.inject(GameStore);
    await click(stat('treasury'));

    expect([
      slider('welfare')?.min,
      slider('welfare')?.max,
      slider('welfare')?.step,
      slider('welfare')?.value,
    ]).toEqual(['0', '50', '1', '5']);
    expect(slider('welfare')?.getAttribute('aria-label')).toBe(en.country.welfareShare);

    // A fifth of 6,857,452 coins, and the income without it.
    await slide(20, false, 'welfare');
    expect(lines()[2]).toEqual(['Welfare 20% of what is collected, holds 90', '-1,371,490']);
    expect(lines().at(-1)).toEqual(['Income per turn', '+5,217,962']);
    expect(game.state()?.countries['FRA']?.welfareShare).toBe(5);

    await slide(20, true, 'welfare');
    expect(game.state()?.countries['FRA']?.welfareShare).toBe(20);
    expect(slider('welfare')?.value).toBe('20');

    TestBed.inject(Preferences).setLanguage('ru');
    TestBed.inject(TranslocoService).setActiveLang('ru');
    await fixture.whenStable();
    expect(lines()[2]).toEqual(['Благосостояние 20 % собранного, удержит 90', '-1 371 490']);
  });

  it('tells how little a share for welfare holds at war', async () => {
    const wars: War[] = [{ sides: ['DEU', 'FRA'], calmSince: 2 }];
    const { stat, click, slide, lines } = await render({ treasury: 0, wars });
    await click(stat('treasury'));

    await slide(10, true, 'welfare');

    expect(lines()[2]?.[0]).toBe('Welfare 10% of what is collected, holds 30');
  });

  it('counts the spies by the share for welfare the slider stands at while it moves', async () => {
    const { fixture, stat, click, slide, slider, lines } = await render({ treasury: 0 });
    TestBed.inject(GameStore).setEspionage(9_000_000);
    await fixture.whenStable();
    await click(stat('treasury'));
    expect(lines()[4]?.[1]).toBe('-6,589,452');

    // Half of 6,857,452 coins, less the 268,000 of the army.
    await slide(50, false, 'welfare');

    expect(lines()[4]).toEqual([
      'Espionage Borders: 1 × 3,160,726 (100% of the budget)',
      '-3,160,726',
    ]);
    expect(lines().at(-1)).toEqual(['Income per turn', '0']);
    expect(slider()?.max).toBe('3160726');
  });

  it('tells the tax of a person where it is a small part of a coin', async () => {
    const { stat, click, lines } = await render({ treasury: 0, welfare: 1 });

    await click(stat('treasury'));

    expect(lines()[0]?.[0]).toBe('Taxes People: 6,700,000 × 0.00025 (welfare 1)');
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
    expect(stat('treasury')?.getAttribute('aria-label')).toMatch(/^Казна: 6\s246\s579$/);
    expect(lines()[0]?.[0]).toMatch(/^Прирост за ход 0,5\s*% в год$/);

    await click(stat('treasury'));
    expect(lines().map(([label]) => label)).toEqual([
      'Налоги Жителей: 6 700 000 × 1 (благосостояние 63)',
      'Торговля',
      'Благосостояние 5 % собранного, удержит 60',
      'Содержание армии Солдат: 26 800 × 10',
      'Шпионаж Границ: 1 × 0 (0 % бюджета)',
      'Культура 0 % дохода',
      'Доход за ход',
    ]);

    await click(stat('army'));
    expect(lines()).toEqual([['Содержание за ход по 10 на солдата', '-268 000']]);
  });
});
