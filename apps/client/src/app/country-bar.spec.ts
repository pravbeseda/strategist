import { TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';
import { ARMY, growthPerTurn, loadWorld, newGame, NO_SHARES, toSave } from '@strategist/core';
import type { Relation, SharedLine, War } from '@strategist/core';
import { afterEach, describe, expect, it, vi } from 'vitest';

import en from '../../public/i18n/en.json';
import { CountryBar } from './country-bar';
import { GameStore } from './game';
import { ICONS } from './icons';
import { Preferences } from './preferences';
import {
  ARMY_IN_TESTS,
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
  training = 0,
  relations = [],
  wars = [],
}: {
  started?: boolean;
  army?: Readonly<Record<string, number>>;
  treasury?: number;
  reputation?: number;
  welfare?: number;
  training?: number;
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
        reputation < 0 || welfare !== 63 || training > 0 || relations.length > 0 || wars.length > 0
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
                shares: NO_SHARES,
                espionage: 0,
                reputation,
                culture: 0,
                welfare,
                training,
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
    slider: (line: SharedLine) =>
      element.querySelector<HTMLInputElement>(`[data-line="${line}"] input`),
    /** Moves the slider of `line` to `value` by the keyboard, and lets it go when `released`. */
    slide: async (line: SharedLine, value: number, released: boolean) => {
      const slider = element.querySelector<HTMLInputElement>(`[data-line="${line}"] input`);
      if (!slider) throw new Error('no slider');
      slider.value = String(value);
      slider.dispatchEvent(new Event(released ? 'change' : 'input'));
      await fixture.whenStable();
    },
    tile: (share: SharedLine | 'income', part: string) =>
      element.querySelector<HTMLElement>(`[data-line="${share}"] ${part}`),
    /** The percents of the shares, what goes to the treasury last. */
    percents: () =>
      [...element.querySelectorAll('.percent')].map((share) => parseInt(share.textContent, 10)),
    /** The lines above the regions: what each counts, and how much. */
    lines: () =>
      [...element.querySelectorAll('.details [data-line]')].map((row) =>
        [...row.querySelectorAll('td, .what, span.number')].map((cell) =>
          cell.textContent.replace(/\s+/g, ' ').trim(),
        ),
      ),
    rows: () =>
      [...element.querySelectorAll('.details .region')].map((row) =>
        [...row.querySelectorAll('td')].map((cell) => cell.textContent.trim()),
      ),
  };
}

describe('CountryBar', () => {
  afterEach(() => {
    Object.assign(ARMY, ARMY_IN_TESTS);
  });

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

  it('opens the treasury card with the taxes, the trade, the army upkeep, the budget they leave, its shares and what is left for the treasury', async () => {
    const { stat, click, card, lines, rows } = await render({ treasury: 1_234.6 });

    await click(stat('treasury'));

    expect(card()?.querySelector('h2')?.textContent).toContain(en.country.treasury);
    expect(card()?.querySelector('.total')?.textContent.trim()).toBe('1,235');
    expect(lines()).toEqual([
      ['Taxes People: 6,700,000 × 1 (welfare 63)', '+6,700,000'],
      ['Trade', '+157,452'],
      ['Army upkeep Soldiers: 26,800 × 10', '-268,000'],
      ['Budget', '+6,589,452'],
      ['Welfare Now 63 (−0.1 a turn), holds 1', '0'],
      ['Espionage Now 0 (0 a turn), holds 0. Borders: 1 × 0', '0'],
      ['Culture Now 0 (0 a turn), holds 0', '0'],
      ['Army training Now 0 (0 a turn), holds 0', '0'],
      ['To the treasury per turn What is left of the budget', '+6,589,452'],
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
      ['Army upkeep Soldiers: 26,800 × 10', '-268,000'],
      ['Budget', '+3,847,416'],
      ['Welfare Now 63 (−0.1 a turn), holds 1', '0'],
      ['Espionage Now 0 (0 a turn), holds 0. Borders: 1 × 0', '0'],
      ['Culture Now 0 (0 a turn), holds 0', '0'],
      ['Army training Now 0 (0 a turn), holds 0', '0'],
      ['To the treasury per turn What is left of the budget', '+3,847,416'],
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
    expect(lines().at(-1)).toEqual([
      'To the treasury per turn What is left of the budget',
      '+6,452,303',
    ]);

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
        'Growth per turn 0.5% a year on average',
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
    expect(lines()).toEqual([
      ['Upkeep per turn 10 a soldier on average, the next one 10', '-182,000'],
      ['Training 0 a turn', '0'],
    ]);
    expect(rows()).toEqual([
      ['Normandy', '13,200'],
      ['Brittany', '5,000'],
    ]);
  });

  it('tells what a large army adds to the price of a soldier', async () => {
    Object.assign(ARMY, { crowding: 25 });
    const { stat, click, lines } = await render({ army: { brittany: 53_800, normandy: 13_200 } });

    // 67,000 soldiers are 1 % of the people: 12.5 coins each, and 15 for one more.
    await click(stat('army'));
    expect(lines()[0]).toEqual([
      'Upkeep per turn 12.5 a soldier on average, the next one 15',
      '-837,500',
    ]);
    await click(stat('treasury'));
    expect(lines()[2]).toEqual(['Army upkeep Soldiers: 67,000 × 12.5', '-837,500']);
  });

  it('tells the level the training holds, and what a turn and the recruits do to it', async () => {
    const { fixture, stat, click, slide, lines } = await render({
      treasury: 5_000_000,
      training: 40,
    });
    const game = TestBed.inject(GameStore);

    await click(stat('army'));
    expect(lines().at(-1)).toEqual(['Training −2 a turn', '40']);
    game.recruit('brittany', 2_680);
    await fixture.whenStable();
    // 2,680 recruits among 26,800 soldiers leave 36.4 of the 40, and a twentieth of that wears.
    expect(lines().at(-1)).toEqual(['Training −5.5 a turn', '40']);
    game.recruit('brittany', 0);

    await click(stat('treasury'));
    await slide('training', 4, true);
    expect(game.state()?.countries['FRA']?.shares.training).toBe(4);
    // A soldier's 10 coins hold 50.
    expect(lines().find(([label]) => label?.startsWith('Army training'))?.[0]).toBe(
      'Army training Now 40 (+0.5 a turn), holds 50',
    );
  });

  it('shows the treasury less the recruitment, and the recruits in the treasury and army cards', async () => {
    const { fixture, stat, click, card, lines } = await render();
    TestBed.inject(GameStore).recruit('brittany', 1_000);
    await fixture.whenStable();

    expect(stat('treasury')?.getAttribute('aria-label')).toBe('Treasury: 5,194,085');
    await click(stat('treasury'));
    expect(card()?.querySelector('.total')?.textContent.trim()).toBe('5,194,085');
    expect(lines()).toEqual([
      ['Taxes People: 6,699,000 × 1 (welfare 63)', '+6,699,000'],
      ['Trade', '+157,441'],
      ['Army upkeep Soldiers: 27,800 × 10', '-278,000'],
      ['Budget', '+6,578,441'],
      ['Welfare Now 63 (0 a turn), holds 65', '-394,706'],
      ['Espionage Now 0 (0 a turn), holds 0. Borders: 1 × 0', '0'],
      ['Culture Now 0 (0 a turn), holds 0', '0'],
      ['Army training Now 0 (0 a turn), holds 0', '0'],
      ['To the treasury per turn What is left of the budget', '+6,183,735'],
      ['Recruitment Recruits: 1,000 × 1,000', '-1,000,000'],
    ]);

    await click(stat('army'));
    expect(card()?.querySelector('.total')?.textContent.trim()).toBe('26,800');
    expect(lines()).toEqual([
      ['Recruits', '+1,000'],
      ['Upkeep per turn 10 a soldier on average, the next one 10', '-278,000'],
      ['Training 0 a turn', '0'],
    ]);

    TestBed.inject(Preferences).setLanguage('ru');
    TestBed.inject(TranslocoService).setActiveLang('ru');
    await fixture.whenStable();
    expect(lines()[0]?.[0]).toBe('Рекруты');
    await click(stat('treasury'));
    expect(lines()[9]?.[0]).toBe('Набор Рекрутов: 1 000 × 1 000');
  });

  it('shows the soldiers disbanded in the army card, and the upkeep they leave', async () => {
    const { fixture, stat, click, lines } = await render();
    TestBed.inject(GameStore).disband('brittany', 1_800);
    await fixture.whenStable();

    await click(stat('army'));
    expect(lines()).toEqual([
      ['Disbanding', '-1,800'],
      ['Upkeep per turn 10 a soldier on average, the next one 10', '-250,000'],
      ['Training 0 a turn', '0'],
    ]);
  });

  it('shows the treasury less the forts ordered, and their levels in the treasury card', async () => {
    const { fixture, stat, click, card, lines } = await render();
    const game = TestBed.inject(GameStore);
    game.fortify('brittany');
    game.fortify('normandy');
    await fixture.whenStable();

    expect(stat('treasury')?.getAttribute('aria-label')).toBe('Treasury: 4,194,085');
    await click(stat('treasury'));
    expect(card()?.querySelector('.total')?.textContent.trim()).toBe('4,194,085');
    expect(lines().at(-1)).toEqual(['Forts Levels: 2', '-2,000,000']);

    TestBed.inject(Preferences).setLanguage('ru');
    TestBed.inject(TranslocoService).setActiveLang('ru');
    await fixture.whenStable();
    expect(lines().at(-1)?.[0]).toBe('Укрепления Уровней: 2');
  });

  it('sets each share of the budget in whole percents, the numbers following it as it moves', async () => {
    const { fixture, stat, click, slider, slide, lines, percents } = await render();
    const game = TestBed.inject(GameStore);
    await click(stat('treasury'));

    for (const [line, value] of [
      ['welfare', '6'],
      ['espionage', '0'],
      ['culture', '0'],
      ['training', '0'],
    ] as const) {
      expect([slider(line)?.min, slider(line)?.max, slider(line)?.value]).toEqual([
        '0',
        '100',
        value,
      ]);
      expect(slider(line)?.getAttribute('aria-label')).toBe(en.country[`${line}Share`]);
    }

    // A tenth of the 6,589,452 coins the army leaves, a point for each 10,000 in the end.
    await slide('espionage', 10, false);
    expect(lines().slice(3)).toEqual([
      ['Budget', '+6,589,452'],
      ['Welfare Now 63 (0 a turn), holds 65', '-395,367'],
      ['Espionage Now 0 (+3.3 a turn), holds 66. Borders: 1 × 0', '-658,945'],
      ['Culture Now 0 (0 a turn), holds 0', '0'],
      ['Army training Now 0 (0 a turn), holds 0', '0'],
      ['To the treasury per turn What is left of the budget', '+5,535,140'],
    ]);
    expect(percents()).toEqual([6, 10, 0, 0, 84]);
    expect(game.state()?.countries['FRA']?.shares.espionage).toBe(0);

    await slide('espionage', 10, true);
    expect(game.state()?.countries['FRA']?.shares.espionage).toBe(10);
    expect(slider('espionage')?.value).toBe('10');

    // 1,976,836 coins for 6,700,000 people, a twentieth of the way a turn.
    await slide('culture', 30, false);
    expect(lines()[6]).toEqual(['Culture Now 0 (+1.5 a turn), holds 30', '-1,976,836']);
    await slide('culture', 0, false);

    TestBed.inject(Preferences).setLanguage('ru');
    TestBed.inject(TranslocoService).setActiveLang('ru');
    await fixture.whenStable();
    expect(lines().slice(3)).toEqual([
      ['Бюджет', '+6 589 452'],
      ['Благосостояние Сейчас 63 (0 за ход), удержит 65', '-395 367'],
      ['Шпионаж Сейчас 0 (+3,3 за ход), удержит 66. Границ: 1 × 0', '-658 945'],
      ['Культура Сейчас 0 (0 за ход), удержит 0', '0'],
      ['Обучение армии Сейчас 0 (0 за ход), удержит 0', '0'],
      ['В казну за ход Остаток бюджета', '+5 535 140'],
    ]);
  });

  it('moves a share by a percent with − and +, up to the ends it may reach', async () => {
    const { stat, click, tile, percents } = await render();
    await click(stat('treasury'));
    const fewer = tile('espionage', '.fewer');
    const more = tile('espionage', '.more');
    expect(fewer?.getAttribute('aria-label')).toBe('Espionage: less');
    expect(more?.getAttribute('aria-label')).toBe('Espionage: more');
    expect(fewer?.getAttribute('aria-disabled')).toBe('true');

    await click(fewer);
    expect(percents()).toEqual([6, 0, 0, 0, 94]);
    await click(more);
    await click(more);
    expect(percents()).toEqual([6, 2, 0, 0, 92]);
    expect(fewer?.getAttribute('aria-disabled')).toBe('false');
    await click(fewer);

    expect(TestBed.inject(GameStore).state()?.countries['FRA']?.shares.espionage).toBe(1);
    expect(tile('income', '.more')).toBeNull();
  });

  it('raises no share once the budget is spent and the treasury empty', async () => {
    const { stat, click, slide, slider, tile, percents } = await render({ treasury: 0 });
    await click(stat('treasury'));
    await slide('welfare', 40, true);
    await slide('culture', 60, true);
    expect(percents()).toEqual([40, 0, 60, 0, 0]);
    const more = tile('espionage', '.more');
    expect(more?.getAttribute('aria-disabled')).toBe('true');

    await click(more);
    await slide('espionage', 10, true);
    expect(percents()).toEqual([40, 0, 60, 0, 0]);
    expect(slider('espionage')?.value).toBe('0');

    await click(tile('culture', '.fewer'));
    await click(more);
    await click(more);
    expect(percents()).toEqual([40, 1, 59, 0, 0]);
  });

  it('pays for the shares beyond the budget from the treasury, as far as it lasts the turn', async () => {
    const { stat, click, slide, tile, lines, percents } = await render({ treasury: 1_000_000 });
    await click(stat('treasury'));
    await slide('culture', 100, true);

    await slide('espionage', 90, true);

    // The treasury holds 15.2 % of the budget of 6,589,452 coins.
    expect(percents()).toEqual([0, 15, 100, 0, -15]);
    expect(lines().at(-1)).toEqual([
      'To the treasury per turn Paid from what the treasury holds',
      '-988,418',
    ]);
    expect(tile('income', '.spent')?.style.width).toBe('0%');
    expect(tile('welfare', '.more')?.getAttribute('aria-disabled')).toBe('true');
  });

  it('marks where the turn began, and puts the shares back there', async () => {
    const { element, stat, click, slide, tile, percents } = await render();
    const undo = () => element.querySelector<HTMLButtonElement>('.undo');
    await click(stat('treasury'));
    expect(undo()?.disabled).toBe(true);
    expect(element.querySelector('.was')).toBeNull();

    await slide('welfare', 97, false);
    expect(percents()).toEqual([97, 0, 0, 0, 3]);
    expect(tile('welfare', '.was')?.textContent).toBe('was 6');
    expect(tile('welfare', '.started')?.style.left).toBe('6%');
    expect(tile('welfare', '.spent')?.style.width).toBe('97%');
    expect(tile('income', '.was')?.textContent).toBe('was 94');
    expect(tile('espionage', '.was')).toBeNull();

    await slide('welfare', 97, true);
    await click(undo());
    expect(percents()).toEqual([6, 0, 0, 0, 94]);
    expect(element.querySelector('.was')).toBeNull();
    expect(undo()?.disabled).toBe(true);
  });

  it('drops a share whose hold turns into scrolling', async () => {
    const { fixture, stat, click, tile, percents } = await render();
    await click(stat('treasury'));
    const more = tile('espionage', '.more');
    vi.useFakeTimers();
    try {
      more?.dispatchEvent(new PointerEvent('pointerdown'));
      vi.advanceTimersByTime(400);
      fixture.detectChanges();
      expect(percents()).toEqual([6, 1, 0, 0, 93]);
      more?.dispatchEvent(new PointerEvent('pointercancel'));
      fixture.detectChanges();
    } finally {
      vi.useRealTimers();
    }

    expect(percents()).toEqual([6, 0, 0, 0, 94]);
    expect(TestBed.inject(GameStore).state()?.countries['FRA']?.shares.espionage).toBe(0);
  });

  it('drops a share that was not let go once the card closes', async () => {
    const { stat, click, slide, slider } = await render();
    await click(stat('treasury'));
    await slide('espionage', 60, false);

    await click(stat('treasury'));
    await click(stat('treasury'));

    expect(slider('espionage')?.value).toBe('0');
  });

  it('spends nothing on the shares while the army costs all the taxes and the trade', async () => {
    const { stat, click, slide, lines } = await render({ army: { normandy: 1_000_000 } });
    await click(stat('treasury'));

    await slide('culture', 50, true);

    expect(lines().slice(3)).toEqual([
      ['Budget', '-3,278,548'],
      ['Welfare Now 63 (−0.1 a turn), holds 1', '0'],
      ['Espionage Now 0 (0 a turn), holds 0. Borders: 1 × 0', '0'],
      ['Culture Now 0 (0 a turn), holds 0', '0'],
      ['Army training Now 0 (0 a turn), holds 0', '0'],
      ['To the treasury per turn Paid from what the treasury holds', '-3,278,548'],
    ]);
  });

  it('tells how little a share for welfare holds at war', async () => {
    const wars: War[] = [{ sides: ['DEU', 'FRA'], calmSince: 2 }];
    const { stat, click, slide, lines } = await render({ treasury: 0, wars });
    await click(stat('treasury'));

    await slide('welfare', 10, true);

    // A tenth of the 96 % of all it collects that its army leaves.
    expect(lines()[4]?.[0]).toBe('Welfare Now 63 (−0.2 a turn), holds 27');
  });

  it('tells the tax of a person where it is a small part of a coin', async () => {
    const { stat, click, lines } = await render({ treasury: 0, welfare: 1 });

    await click(stat('treasury'));

    expect(lines()[0]?.[0]).toBe('Taxes People: 6,700,000 × 0.00025 (welfare 1)');
  });

  it('shows no sign on an upkeep of 0', async () => {
    const { stat, click, lines } = await render({ army: { brittany: 0, normandy: 0 } });

    await click(stat('army'));

    expect(lines()).toEqual([
      ['Upkeep per turn 10 a soldier on average, the next one 10', '0'],
      ['Training 0 a turn', '0'],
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
    const { fixture, stat, click, lines } = await render();

    TestBed.inject(Preferences).setLanguage('ru');
    TestBed.inject(TranslocoService).setActiveLang('ru');
    await fixture.whenStable();
    await click(stat('population'));

    expect(stat('population')?.textContent).toMatch(/6,7\s*млн/);
    expect(stat('population')?.getAttribute('aria-label')).toMatch(/^Население: 6\s700\s000$/);
    expect(stat('treasury')?.getAttribute('aria-label')).toMatch(/^Казна: 6\s194\s085$/);
    expect(lines()[0]?.[0]).toMatch(/^Прирост за ход в среднем 0,5\s*% в год$/);

    await click(stat('treasury'));
    expect(lines().map(([label]) => label)).toEqual([
      'Налоги Жителей: 6 700 000 × 1 (благосостояние 63)',
      'Торговля',
      'Содержание армии Солдат: 26 800 × 10',
      'Бюджет',
      'Благосостояние Сейчас 63 (0 за ход), удержит 65',
      'Шпионаж Сейчас 0 (0 за ход), удержит 0. Границ: 1 × 0',
      'Культура Сейчас 0 (0 за ход), удержит 0',
      'Обучение армии Сейчас 0 (0 за ход), удержит 0',
      'В казну за ход Остаток бюджета',
    ]);

    await click(stat('army'));
    expect(lines()).toEqual([
      ['Содержание за ход в среднем 10 на солдата, следующий: 10', '-268 000'],
      ['Выучка 0 за ход', '0'],
    ]);
  });
});
