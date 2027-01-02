import { TestBed } from '@angular/core/testing';
import type { ComponentFixture } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';
import { newGame, NO_SHARES, toSave, TURNS_PER_YEAR } from '@strategist/core';
import type { CountryState, GameState, Goal, Order, Relation, War } from '@strategist/core';
import { describe, expect, it } from 'vitest';

import en from '../../public/i18n/en.json';
import { GameStore } from './game';
import { MoveStore } from './move';
import { Preferences } from './preferences';
import { RecruitStore } from './recruit';
import { RegionPanel, shownNations } from './region-panel';
import { SelectionStore } from './selection';
import {
  loadTestWorld,
  MemoryGameStorage,
  playTestGame,
  setShare,
  stubDialogs,
  TEST_DEVICE,
  TEST_SEED,
  TEST_TRANSLOCO,
  TEST_WORLD,
} from './testing';

async function render() {
  TestBed.configureTestingModule({
    imports: [RegionPanel, TEST_TRANSLOCO],
    providers: TEST_DEVICE,
  });
  await playTestGame();
  const fixture = TestBed.createComponent(RegionPanel);
  await fixture.whenStable();
  return fixture;
}

/**
 * The panel over Bavaria in a stored game of France with `orders`, at war with Germany, which
 * agrees to peace this turn.
 */
async function renderPeace(orders: Order[] = []) {
  stubDialogs();
  TestBed.configureTestingModule({
    imports: [RegionPanel, TEST_TRANSLOCO],
    providers: TEST_DEVICE,
  });
  const start = newGame(TEST_WORLD, 'FRA', TEST_SEED);
  TestBed.inject(MemoryGameStorage).saved = toSave({
    ...start,
    turn: 4,
    wars: [{ sides: ['DEU', 'FRA'], calmSince: 2 }],
    orders,
  });
  await loadTestWorld();
  const fixture = TestBed.createComponent(RegionPanel);
  const element = fixture.nativeElement as HTMLElement;
  TestBed.inject(SelectionStore).pick('bavaria');
  await fixture.whenStable();
  const dialog = () => element.querySelector<HTMLDialogElement>('app-confirm-dialog dialog');
  const makePeace = () => element.querySelector<HTMLButtonElement>('.make-peace');
  return { fixture, element, dialog, makePeace };
}

/** Two countries at `value` for an enemy they shared or, below 0, for a grievance. */
const standing = (one: string, other: string, value: number): Relation => ({
  sides: [one, other],
  peaceSince: 1,
  grievance: Math.max(0, -value),
  sharedEnemy: Math.max(0, value),
  gratitude: 0,
  missions: [0, 0],
});

/**
 * The panel over Bavaria in a stored game of France at `turn` with `wars`, `relations` and the
 * reputation given each country, clean otherwise.
 */
async function renderWars(
  wars: War[],
  relations: Relation[] = [],
  reputations: Readonly<Record<string, number>> = {},
  turn = 2,
  values: Partial<CountryState> = {},
) {
  TestBed.configureTestingModule({
    imports: [RegionPanel, TEST_TRANSLOCO],
    providers: TEST_DEVICE,
  });
  const start = newGame(TEST_WORLD, 'FRA', TEST_SEED);
  TestBed.inject(MemoryGameStorage).saved = toSave({
    ...start,
    turn,
    wars,
    relations,
    countries: Object.fromEntries(
      Object.entries(start.countries).map(([country, own]) => [
        country,
        { ...own, ...values, reputation: reputations[country] ?? 0 },
      ]),
    ),
  });
  await loadTestWorld();
  const fixture = TestBed.createComponent(RegionPanel);
  TestBed.inject(SelectionStore).pick('bavaria');
  await fixture.whenStable();
  return { fixture, element: fixture.nativeElement as HTMLElement };
}

/** A number as `language` writes it, its spaces plain as `textOf` gives them. */
const grouped = (language: string, people: number) =>
  new Intl.NumberFormat(language).format(people).replace(/\s/g, ' ');

/**
 * The panel in a stored game of France at its start with `forts` and the regions of `ownership`
 * changed, over `region`.
 */
async function renderForts(
  forts: Readonly<Record<string, number>>,
  region: string,
  ownership: Readonly<Record<string, string>> = {},
) {
  TestBed.configureTestingModule({
    imports: [RegionPanel, TEST_TRANSLOCO],
    providers: TEST_DEVICE,
  });
  const start = newGame(TEST_WORLD, 'FRA', TEST_SEED);
  TestBed.inject(MemoryGameStorage).saved = toSave({
    ...start,
    ownership: { ...start.ownership, ...ownership },
    forts,
  });
  await loadTestWorld();
  const fixture = TestBed.createComponent(RegionPanel);
  TestBed.inject(SelectionStore).pick(region);
  await fixture.whenStable();
  return { fixture, element: fixture.nativeElement as HTMLElement };
}

/** Opens a tab of the panel by its number. */
async function open(
  fixture: ComponentFixture<RegionPanel>,
  tab: 'country' | 'people' | 'army' | 'defence',
): Promise<void> {
  (fixture.nativeElement as HTMLElement)
    .querySelector<HTMLButtonElement>(`[data-tab="${tab}"]`)
    ?.click();
  await fixture.whenStable();
}

const textOf = (element: Element | null) => element?.textContent.replace(/\s+/g, ' ').trim();

/** The rows of the open tab that match, each as its label and its value. */
const rows = (element: HTMLElement, selector: string) =>
  [...element.querySelectorAll(selector)].map(
    (row) => `${textOf(row.querySelector('dt')) ?? ''}: ${textOf(row.querySelector('dd')) ?? ''}`,
  );

describe('RegionPanel', () => {
  it('shows only while a region is selected', async () => {
    const fixture = await render();
    const element = fixture.nativeElement as HTMLElement;
    const selection = TestBed.inject(SelectionStore);
    expect(element.hidden).toBe(true);

    selection.pick('brittany');
    await fixture.whenStable();
    expect(element.hidden).toBe(false);

    selection.pick('brittany');
    await fixture.whenStable();
    expect(element.hidden).toBe(true);
  });

  it('closes with its ✕, ending a move but not the highlight of the own country', async () => {
    const fixture = await render();
    const element = fixture.nativeElement as HTMLElement;
    const selection = TestBed.inject(SelectionStore);
    const moving = TestBed.inject(MoveStore);
    selection.pick('brittany');
    selection.toggleCountry();
    moving.start('brittany');
    await fixture.whenStable();

    button(element, en.panel.close)?.click();
    await fixture.whenStable();

    expect(element.hidden).toBe(true);
    expect(selection.selected()).toBeUndefined();
    expect(moving.from()).toBeUndefined();
    expect(selection.countryShown()).toBe(true);
  });

  it('opens on the country, and shows the region and its country in the chosen language', async () => {
    const fixture = await render();
    const element = fixture.nativeElement as HTMLElement;

    TestBed.inject(SelectionStore).pick('brittany');
    await fixture.whenStable();
    expect(textOf(element.querySelector('.region'))).toBe('Brittany');
    expect(rows(element, 'dl > div')).toEqual([
      'Country: France',
      'Reputation: 0',
      'Welfare: 63',
      'Culture: 0',
    ]);

    // Without the app shell, the language and the translations switch separately.
    TestBed.inject(Preferences).setLanguage('ru');
    TestBed.inject(TranslocoService).setActiveLang('ru');
    await fixture.whenStable();
    expect(textOf(element.querySelector('.region'))).toBe('Бретань');
    expect(rows(element, 'dl > div')).toEqual([
      'Страна: Франция',
      'Репутация: 0',
      'Благосостояние: 63',
      'Культура: 0',
    ]);
  });

  it('tells what a turn does to the culture of the player, and of another only the level', async () => {
    const { element, fixture } = await renderWars([], [], {}, 2, { culture: 40 });
    // Germany sets its share only as the turn ends.
    expect(rows(element, '.culture')).toEqual(['Culture: 40']);

    TestBed.inject(SelectionStore).pick('brittany');
    await fixture.whenStable();
    // Without a coin a twentieth of it goes.
    expect(rows(element, '.culture')).toEqual(['Culture: 40 (−2 a turn)']);

    setShare('culture', 80);
    TestBed.inject(Preferences).setLanguage('ru');
    TestBed.inject(TranslocoService).setActiveLang('ru');
    await fixture.whenStable();
    expect(rows(element, '.culture')).toEqual(['Культура: 40 (+1,9 за ход)']);
  });

  it("tells what a turn does to the training of the player's army, and of another what they saw last", async () => {
    const seen = (level: number, turn: number) => (start: GameState) => ({
      countries: Object.fromEntries(
        Object.entries(start.countries).map(([id, own]) => [id, { ...own, training: 50 }]),
      ),
      seenTraining: { FRA: { DEU: { level, turn } } },
    });
    const { element, fixture } = await renderChanged('bavaria', seen(50, 3));
    await open(fixture, 'army');
    expect(rows(element, '.training')).toEqual(['Army training: 50']);
    await open(fixture, 'defence');
    expect(rows(element, '.factor').at(-1)).toBe('Training: ×3');
    expect(rows(element, '.strength')).toEqual(["A defender's strength: ×5.63"]);

    TestBed.inject(SelectionStore).pick('brittany');
    await open(fixture, 'army');
    expect(rows(element, '.training')).toEqual(['Army training: 50 (−2.5 a turn)']);
    TestBed.resetTestingModule();

    const older = await renderChanged('bavaria', seen(25, 2));
    await open(older.fixture, 'army');
    expect(rows(older.element, '.training')).toEqual(['Army training: 25 (turn 2)']);
    await open(older.fixture, 'defence');
    expect(rows(older.element, '.factor').at(-1)).toBe('Training (turn 2): ×2');
    expect(rows(older.element, '.strength')).toEqual(["A defender's strength: ×3.75"]);
    TestBed.resetTestingModule();

    const unseen = await renderChanged('bavaria', () => ({}));
    await open(unseen.fixture, 'army');
    expect(rows(unseen.element, '.training')).toEqual(['Army training: unknown']);
  });

  it('tells what a turn does to the welfare of a country, by its share and its wars', async () => {
    const { element, fixture } = await renderWars([{ sides: ['DEU', 'FRA'], calmSince: 2 }]);
    const welfare = async () => {
      await fixture.whenStable();
      return rows(element, '.welfare');
    };

    // 6 % holds 65, and an enemy takes a quarter of a point.
    expect(await welfare()).toEqual(['Welfare: 63 (−0.2 a turn)']);
    TestBed.inject(SelectionStore).pick('brittany');
    setShare('welfare', 50);
    expect(await welfare()).toEqual(['Welfare: 63 (+0.5 a turn)']);

    TestBed.inject(Preferences).setLanguage('ru');
    TestBed.inject(TranslocoService).setActiveLang('ru');
    expect(await welfare()).toEqual(['Благосостояние: 63 (+0,5 за ход)']);
  });

  it('tells no loss of a welfare that is at its least', async () => {
    const { element } = await renderWars([], [], {}, 2, { welfare: 1, shares: NO_SHARES });

    expect(rows(element, '.welfare')).toEqual(['Welfare: 1']);
  });

  it('names each tab by its number, for a screen reader too', async () => {
    const { element, fixture } = await renderWars([], [standing('DEU', 'FRA', -45)], {
      FRA: -12,
    });
    const tabs = () =>
      [...element.querySelectorAll('[data-tab]')].map((tab) =>
        [...tab.querySelectorAll('b, .caption, .unseen, .badge')]
          .filter((part) => part.ariaHidden !== 'true')
          .map(textOf),
      );

    expect(tabs()).toEqual([
      ['−45', 'Relations'],
      ['13M', 'Population'],
      ['unknown', 'Army'],
      ['×1.88+', 'Defence'],
    ]);

    TestBed.inject(GameStore).order({ from: 'brittany', to: 'normandy', size: 100 });
    TestBed.inject(SelectionStore).pick('brittany');
    await fixture.whenStable();
    expect(tabs()).toEqual([
      ['−12', 'Reputation'],
      ['3.4M', 'Population'],
      [grouped('en', 13_600), 'Army', 'orders given: 1', 'orders given:'],
      ['×1.76', 'Defence'],
    ]);
  });

  it('keeps one tab open, the same from region to region', async () => {
    const fixture = await render();
    const element = fixture.nativeElement as HTMLElement;
    const selection = TestBed.inject(SelectionStore);
    const pressed = () =>
      [...element.querySelectorAll<HTMLElement>('[aria-pressed="true"]')].map(
        ({ dataset }) => dataset['tab'],
      );
    selection.pick('brittany');
    await fixture.whenStable();
    expect(pressed()).toEqual(['country']);

    await open(fixture, 'people');
    expect(pressed()).toEqual(['people']);
    expect(rows(element, '.country')).toEqual([]);

    await open(fixture, 'people');
    expect(pressed()).toEqual(['people']);

    selection.pick('bavaria');
    await fixture.whenStable();
    expect(pressed()).toEqual(['people']);
    expect(rows(element, '.population')).toEqual([`Population: ${grouped('en', 13_100_000)}`]);
  });

  it("shows the selected region's army in the chosen language", async () => {
    const fixture = await render();
    const element = fixture.nativeElement as HTMLElement;

    TestBed.inject(SelectionStore).pick('brittany');
    await fixture.whenStable();
    await open(fixture, 'army');
    expect(rows(element, '.garrison')).toEqual([`Army: ${grouped('en', 13_600)}`]);

    TestBed.inject(Preferences).setLanguage('ru');
    TestBed.inject(TranslocoService).setActiveLang('ru');
    await fixture.whenStable();
    expect(rows(element, '.garrison')).toEqual([`Гарнизон: ${grouped('ru', 13_600)}`]);
  });

  it('lists the armies of others that fight for the region', async () => {
    TestBed.configureTestingModule({
      imports: [RegionPanel, TEST_TRANSLOCO],
      providers: TEST_DEVICE,
    });
    TestBed.inject(MemoryGameStorage).saved = toSave({
      ...newGame(TEST_WORLD, 'FRA', TEST_SEED),
      turn: 4,
      wars: [{ sides: ['DEU', 'FRA'], calmSince: 2 }],
      abroad: { brittany: { DEU: 5_000 } },
    });
    await loadTestWorld();
    const fixture = TestBed.createComponent(RegionPanel);
    const element = fixture.nativeElement as HTMLElement;
    TestBed.inject(SelectionStore).pick('brittany');
    await fixture.whenStable();
    await open(fixture, 'army');

    const heading = () => textOf(element.querySelector('.others'));
    expect(heading()).toBe(en.panel.battle);
    expect(rows(element, '.abroad')).toEqual([`Germany: ${grouped('en', 5_000)}`]);

    TestBed.inject(GameStore).makePeace('DEU');
    await fixture.whenStable();
    expect(heading()).toBe(en.panel.leaving);
    expect(rows(element, '.abroad')).toEqual([`Germany: ${grouped('en', 5_000)}`]);

    TestBed.inject(SelectionStore).pick('normandy');
    await fixture.whenStable();
    expect(element.querySelector('.others')).toBeNull();
  });

  it('tells who guards a region, seen or not, and sends the army on guard there on', async () => {
    const alliance = { kind: 'standing', since: 2 } as const;
    const start = newGame(TEST_WORLD, 'FRA', TEST_SEED);
    const guarded = async (sides: readonly [string, string], abroad: GameState['abroad']) => {
      TestBed.configureTestingModule({
        imports: [RegionPanel, TEST_TRANSLOCO],
        providers: TEST_DEVICE,
      });
      TestBed.inject(MemoryGameStorage).saved = toSave({
        ...start,
        turn: 4,
        relations: [{ ...standing(...sides, 9), alliance }],
        abroad,
      });
      await loadTestWorld();
      const fixture = TestBed.createComponent(RegionPanel);
      TestBed.inject(SelectionStore).pick('bavaria');
      await fixture.whenStable();
      await open(fixture, 'army');
      return fixture.nativeElement as HTMLElement;
    };

    const ours = await guarded(['DEU', 'FRA'], { bavaria: { FRA: 1_500 } });
    expect(textOf(ours.querySelector('.others'))).toBe(en.panel.guards);
    expect(rows(ours, '.abroad')).toEqual([`France: ${grouped('en', 1_500)}`]);
    expect(textOf(ours.querySelector('.actions .move'))).toBe(en.panel.move);
    expect(ours.querySelector('.unquiet')).toBeNull();

    TestBed.resetTestingModule();
    const unseen = await guarded(['AUT', 'DEU'], { bavaria: { AUT: 1_500 } });
    expect(textOf(unseen.querySelector('.others'))).toBe(en.panel.guards);
    expect(rows(unseen, '.abroad')).toEqual(['Austria: ?']);
  });

  it('tells the forces in a battle, what it costs the region, and the withdrawal from another', async () => {
    TestBed.configureTestingModule({
      imports: [RegionPanel, TEST_TRANSLOCO],
      providers: TEST_DEVICE,
    });
    const start = newGame(TEST_WORLD, 'FRA', TEST_SEED);
    TestBed.inject(MemoryGameStorage).saved = toSave({
      ...start,
      turn: 4,
      wars: [{ sides: ['DEU', 'FRA'], calmSince: 4 }],
      army: { ...start.army, brittany: 5_000, normandy: 100, bavaria: 4_000 },
      abroad: { brittany: { DEU: 18_750 }, bavaria: { FRA: 15_000 } },
    });
    await loadTestWorld();
    const fixture = TestBed.createComponent(RegionPanel);
    const element = fixture.nativeElement as HTMLElement;
    const actions = () =>
      [...element.querySelectorAll('.actions button')].map((button) => textOf(button));

    TestBed.inject(SelectionStore).pick('brittany');
    await fixture.whenStable();
    await open(fixture, 'army');
    // 5,000 at 1.875 against 18,750, which may be reinforced by the region's own people alone.
    expect(rows(element, '.forces')).toEqual(['Forces, ours to theirs: 1 : 2']);
    expect(textOf(element.querySelector('.unquiet'))).toBe(en.panel.unquiet);
    expect(actions()).not.toContain(expect.stringContaining(en.panel.fortify));

    TestBed.inject(SelectionStore).pick('bavaria');
    await fixture.whenStable();
    expect(rows(element, '.forces')).toEqual(['Forces, ours to theirs: 2 : 1']);
    expect(element.querySelector('.unquiet')).toBeNull();
    expect(actions()).toEqual([en.panel.withdraw]);
    // The facts make way for the map while the target is picked.
    const facts = () => element.querySelector<HTMLElement>('#region-details');
    expect(facts()?.hidden).toBe(false);
    element.querySelector<HTMLButtonElement>('.move')?.click();
    await fixture.whenStable();
    expect(facts()?.hidden).toBe(true);
    TestBed.inject(MoveStore).cancel();
    await fixture.whenStable();
    await open(fixture, 'country');
    expect(textOf(element.querySelector('.assault'))).toBe(en.panel.assault);
  });

  it('blames an assault only for a peace that is refused and where the enemy is winning', async () => {
    /** Germany's reason where `besieger` has 18,750 in Brittany and `turns` calm turns have passed. */
    const reason = async (garrison: number, turns: number, besieger = 'DEU') => {
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        imports: [RegionPanel, TEST_TRANSLOCO],
        providers: TEST_DEVICE,
      });
      const start = newGame(TEST_WORLD, 'FRA', TEST_SEED);
      TestBed.inject(MemoryGameStorage).saved = toSave({
        ...start,
        turn: 6,
        wars: [
          { sides: ['AUT', 'FRA'], calmSince: 6 - turns },
          { sides: ['DEU', 'FRA'], calmSince: 6 - turns },
        ],
        army: { ...start.army, brittany: garrison },
        abroad: { brittany: { [besieger]: 18_750 } },
      });
      await loadTestWorld();
      const fixture = TestBed.createComponent(RegionPanel);
      TestBed.inject(SelectionStore).pick('bavaria');
      await fixture.whenStable();
      return textOf((fixture.nativeElement as HTMLElement).querySelector('.assault'));
    };

    // 10,000 of a strength of 1.875 are as many as the 18,750.
    expect(await reason(9_000, 0)).toBe(en.panel.assault);
    // Another region taken put the peace off, and this assault has stalled.
    expect(await reason(20_000, 0)).toBeUndefined();
    // Partisans thinned the garrison after the battle: the peace is open all the same.
    expect(await reason(9_000, 2)).toBeUndefined();
    // The battle Austria is winning is no reason of Germany's.
    expect(await reason(9_000, 0, 'AUT')).toBeUndefined();
  });

  it("shows a foreign region's army as unknown until the player has sighted it", async () => {
    const fixture = await render();
    const element = fixture.nativeElement as HTMLElement;

    TestBed.inject(SelectionStore).pick('bavaria');
    await fixture.whenStable();
    await open(fixture, 'army');
    expect(rows(element, 'dl > div')).toEqual(['Army: unknown', 'Army training: unknown']);

    TestBed.inject(Preferences).setLanguage('ru');
    TestBed.inject(TranslocoService).setActiveLang('ru');
    await fixture.whenStable();
    expect(rows(element, 'dl > div')).toEqual(['Гарнизон: неизвестно', 'Выучка армии: неизвестно']);
  });

  it("shows the army of a foreign region the player's spies see this turn as it stands", async () => {
    const fixture = await render();
    const element = fixture.nativeElement as HTMLElement;
    const game = TestBed.inject(GameStore);
    // France spends a fifth of its budget on its one border, and Germany starts at a hundredth.
    setShare('espionage', 20);
    game.endTurn();

    TestBed.inject(SelectionStore).pick('bavaria');
    await fixture.whenStable();
    await open(fixture, 'army');
    expect(rows(element, 'dl > div')).toEqual([
      `Army: ${grouped('en', 52_400)}`,
      'Army training: 0',
    ]);

    // Once Germany's have more a border, France keeps what its spies saw, dated.
    setShare('espionage', 0);
    for (let turns = 0; turns < 5; turns++) game.endTurn();
    await fixture.whenStable();
    expect(rows(element, 'dl > div')).toEqual([
      `Army: ${grouped('en', 52_400)}`,
      'Sighted: turn 6',
      // The AI trains it by chance.
      expect.stringMatching(/^Army training: \d+ \(turn 6\)$/),
    ]);
  });

  it('shows the sighting of a foreign region with the turn it dates from', async () => {
    TestBed.configureTestingModule({
      imports: [RegionPanel, TEST_TRANSLOCO],
      providers: TEST_DEVICE,
    });
    TestBed.inject(MemoryGameStorage).saved = toSave({
      ...newGame(TEST_WORLD, 'FRA', TEST_SEED),
      turn: 2,
      intel: { FRA: { bavaria: { turn: 1, soldiers: 6_300 } } },
    });
    await loadTestWorld();
    const fixture = TestBed.createComponent(RegionPanel);
    const element = fixture.nativeElement as HTMLElement;

    TestBed.inject(SelectionStore).pick('bavaria');
    await fixture.whenStable();
    // The tab dates the number too, whichever is open.
    expect(textOf(element.querySelector('[data-tab="army"]'))).toBe(
      `${grouped('en', 6_300)}Armyturn 1`,
    );
    await open(fixture, 'army');
    expect(rows(element, 'dl > div')).toEqual([
      `Army: ${grouped('en', 6_300)}`,
      'Sighted: turn 1',
      'Army training: unknown',
    ]);

    TestBed.inject(Preferences).setLanguage('ru');
    TestBed.inject(TranslocoService).setActiveLang('ru');
    await fixture.whenStable();
    expect(rows(element, 'dl > div')).toEqual([
      `Гарнизон: ${grouped('ru', 6_300)}`,
      'Сведения: ход 1',
      'Выучка армии: неизвестно',
    ]);
  });

  it('updates the population after a turn', async () => {
    const fixture = await render();
    const element = fixture.nativeElement as HTMLElement;
    TestBed.inject(SelectionStore).pick('brittany');
    const game = TestBed.inject(GameStore);
    await fixture.whenStable();
    await open(fixture, 'people');

    game.endTurn();
    await fixture.whenStable();

    const people = Math.round(game.state()?.population['brittany'] ?? 0);
    expect(people).toBeGreaterThan(3_400_000);
    expect(rows(element, '.population')).toEqual([`Population: ${grouped('en', people)}`]);
  });

  const button = (element: HTMLElement, text: string) =>
    [...element.querySelectorAll('button')].find(
      (candidate) => candidate.textContent.trim() === text || candidate.ariaLabel === text,
    );

  it("offers to move soldiers from a region of the player's with somewhere to go", async () => {
    const fixture = await render();
    const element = fixture.nativeElement as HTMLElement;
    const selection = TestBed.inject(SelectionStore);

    selection.pick('brittany');
    await fixture.whenStable();
    expect(button(element, en.panel.move)).toBeDefined();

    selection.pick('bavaria');
    await fixture.whenStable();
    expect(button(element, en.panel.move)).toBeUndefined();
  });

  it('shows the country a region belongs to in the game, with its flag', async () => {
    TestBed.configureTestingModule({
      imports: [RegionPanel, TEST_TRANSLOCO],
      providers: TEST_DEVICE,
    });
    const start = newGame(TEST_WORLD, 'FRA', TEST_SEED);
    TestBed.inject(MemoryGameStorage).saved = toSave({
      ...start,
      ownership: { ...start.ownership, bavaria: 'FRA' },
    });
    await loadTestWorld();
    const fixture = TestBed.createComponent(RegionPanel);
    const element = fixture.nativeElement as HTMLElement;

    TestBed.inject(SelectionStore).pick('bavaria');
    await fixture.whenStable();

    expect(rows(element, '.country')).toEqual(['Country: France']);
    expect(element.querySelector('[data-tab="country"] img')?.getAttribute('src')).toBe(
      'data/scenarios/europe-modern/flags/FRA.svg',
    );
    expect(button(element, en.panel.move)).toBeDefined();
  });

  it('asks for a target while moving, until Cancel ends the move', async () => {
    const fixture = await render();
    const element = fixture.nativeElement as HTMLElement;
    const moving = TestBed.inject(MoveStore);
    TestBed.inject(SelectionStore).pick('brittany');
    await fixture.whenStable();

    button(element, en.panel.move)?.click();
    await fixture.whenStable();
    expect(moving.from()).toBe('brittany');
    expect(element.textContent).toContain(en.move.hint);

    button(element, en.move.cancel)?.click();
    await fixture.whenStable();
    expect(moving.from()).toBeUndefined();
  });

  it("lists the region's orders, and calls a detachment back with its ✕", async () => {
    const fixture = await render();
    const element = fixture.nativeElement as HTMLElement;
    const game = TestBed.inject(GameStore);
    TestBed.inject(SelectionStore).pick('brittany');
    game.order({ from: 'brittany', to: 'normandy', size: 6_800 });
    await fixture.whenStable();
    const badge = () => textOf(element.querySelector('[data-tab="army"] .badge'));
    expect(badge()).toBe('orders given: 1');
    await open(fixture, 'army');
    expect(rows(element, 'dl > div')).toEqual([
      `Army: ${grouped('en', 13_600)}`,
      'Army training: 0',
      `Ordered out: ${grouped('en', 6_800)}`,
    ]);
    expect(textOf(element.querySelector('.order'))).toContain(
      `1.→ Normandy${grouped('en', 6_800)}`,
    );

    button(element, 'Call back the detachment to Normandy')?.click();
    await fixture.whenStable();

    expect(game.state()?.orders).toEqual([]);
    expect(element.querySelector('.ordered-out')).toBeNull();
    expect(badge()).toBeUndefined();
  });

  it('numbers the orders by their place in the queue', async () => {
    const fixture = await render();
    const element = fixture.nativeElement as HTMLElement;
    const game = TestBed.inject(GameStore);
    game.order({ from: 'brittany', to: 'normandy', size: 100 });
    game.order({ from: 'normandy', to: 'brittany', size: 200 });

    TestBed.inject(SelectionStore).pick('normandy');
    await fixture.whenStable();
    await open(fixture, 'army');

    expect(textOf(element.querySelector('.order'))).toContain(`2.→ Brittany${grouped('en', 200)}`);
  });

  it("offers to recruit in a region of the player's while the treasury pays for a soldier", async () => {
    const fixture = await render();
    const element = fixture.nativeElement as HTMLElement;
    const selection = TestBed.inject(SelectionStore);

    selection.pick('bavaria');
    await fixture.whenStable();
    expect(button(element, en.panel.recruit)).toBeUndefined();

    // Brittany's recruitment takes the whole treasury, so Normandy has none left to recruit with.
    TestBed.inject(GameStore).recruit('brittany', 6_194);
    selection.pick('normandy');
    await fixture.whenStable();
    expect(button(element, en.panel.recruit)).toBeUndefined();
    expect(button(element, en.panel.move)).toBeDefined();

    selection.pick('brittany');
    await fixture.whenStable();
    button(element, en.panel.recruit)?.click();
    expect(TestBed.inject(RecruitStore).region()).toBe('brittany');
  });

  it("offers to disband in a region of the player's while soldiers stand there not ordered out", async () => {
    const fixture = await render();
    const element = fixture.nativeElement as HTMLElement;
    const selection = TestBed.inject(SelectionStore);
    const game = TestBed.inject(GameStore);

    selection.pick('bavaria');
    await fixture.whenStable();
    expect(button(element, en.panel.disband)).toBeUndefined();

    selection.pick('brittany');
    await fixture.whenStable();
    button(element, en.panel.disband)?.click();
    const recruiting = TestBed.inject(RecruitStore);
    expect([recruiting.region(), recruiting.muster()]).toEqual(['brittany', 'disband']);

    game.order({ from: 'brittany', to: 'normandy', size: game.state()?.army['brittany'] ?? 0 });
    await fixture.whenStable();
    expect(button(element, en.panel.disband)).toBeUndefined();
  });

  it("shows the region's disbanding, and cancels it with its ✕", async () => {
    const fixture = await render();
    const element = fixture.nativeElement as HTMLElement;
    const game = TestBed.inject(GameStore);
    TestBed.inject(SelectionStore).pick('brittany');
    game.disband('brittany', 1_000);
    await fixture.whenStable();
    expect(textOf(element.querySelector('[data-tab="army"] .badge'))).toBe('orders given: 1');
    await open(fixture, 'army');
    expect(textOf(element.querySelector('.disbanding'))).toContain(
      `Disbanding${grouped('en', 1_000)}`,
    );

    button(element, en.panel.cancelDisbanding)?.click();
    await fixture.whenStable();

    expect(game.state()?.disbanding).toEqual({});
    expect(element.querySelector('.disbanding')).toBeNull();
  });

  it("shows the region's recruitment, and cancels it with its ✕", async () => {
    const fixture = await render();
    const element = fixture.nativeElement as HTMLElement;
    const game = TestBed.inject(GameStore);
    TestBed.inject(SelectionStore).pick('brittany');
    game.recruit('brittany', 1_000);
    await fixture.whenStable();
    expect(textOf(element.querySelector('[data-tab="army"] .badge'))).toBe('orders given: 1');
    await open(fixture, 'army');
    expect(textOf(element.querySelector('.recruiting'))).toContain(
      `Recruiting${grouped('en', 1_000)}`,
    );

    button(element, en.panel.cancelRecruitment)?.click();
    await fixture.whenStable();

    expect(game.state()?.recruits).toEqual({});
    expect(element.querySelector('.recruiting')).toBeNull();
  });

  it("shows the fort of any region and a defender's strength with its factors, in either language", async () => {
    const { fixture, element } = await renderForts({ normandy: 2 }, 'bavaria');
    const built = () => element.querySelectorAll('[data-tab="defence"] .built').length;
    await open(fixture, 'defence');

    expect(built()).toBe(0);
    expect(rows(element, 'dl > div')).toEqual([
      'No fort: ×1.5',
      'Own land: ×1.25',
      'Training: unknown',
      "A defender's strength: from ×1.88",
    ]);

    TestBed.inject(SelectionStore).pick('normandy');
    await fixture.whenStable();
    expect(built()).toBe(2);
    expect(rows(element, 'dl > div')).toEqual([
      'Fort level: 2 of 3',
      'Fort: ×2.5',
      'Own land: ×1.25',
      "A defender's strength: ×3.13",
    ]);

    TestBed.inject(Preferences).setLanguage('ru');
    TestBed.inject(TranslocoService).setActiveLang('ru');
    await fixture.whenStable();
    expect(rows(element, 'dl > div')).toEqual([
      'Уровень укрепления: 2 из 3',
      'Укрепление: ×2,5',
      'Своя земля: ×1,25',
      'Сила защитника: ×3,13',
    ]);
  });

  it('shows the partisans of a region taken while they rise, in either language', async () => {
    TestBed.configureTestingModule({
      imports: [RegionPanel, TEST_TRANSLOCO],
      providers: TEST_DEVICE,
    });
    const start = newGame(TEST_WORLD, 'FRA', TEST_SEED);
    TestBed.inject(MemoryGameStorage).saved = toSave({
      ...start,
      turn: 3,
      ownership: { ...start.ownership, normandy: 'DEU' },
      taken: { normandy: 2 },
    });
    await loadTestWorld();
    const fixture = TestBed.createComponent(RegionPanel);
    const element = fixture.nativeElement as HTMLElement;
    const partisans = () => textOf(element.querySelector('.unrest'));
    TestBed.inject(SelectionStore).pick('normandy');
    await fixture.whenStable();

    expect(partisans()).toBe('Partisans: 3,300 a turn · turns left: 3');

    TestBed.inject(Preferences).setLanguage('ru');
    TestBed.inject(TranslocoService).setActiveLang('ru');
    await fixture.whenStable();
    expect(partisans()).toBe(`Партизаны: ${grouped('ru', 3_300)} за ход · ходов: 3`);

    TestBed.inject(SelectionStore).pick('brittany');
    await fixture.whenStable();
    expect(partisans()).toBeUndefined();
  });

  it('tells that a region may rebel, for the player or for another, until it does', async () => {
    TestBed.configureTestingModule({
      imports: [RegionPanel, TEST_TRANSLOCO],
      providers: TEST_DEVICE,
    });
    const start = newGame(TEST_WORLD, 'FRA', TEST_SEED);
    const germany = start.countries['DEU'];
    if (!germany) throw new Error('no Germany');
    // Germany, of a worse reputation than France and Austria, holds Normandy, which likes France
    // best, France holds Bavaria, which likes Austria best, next to Tyrol, and Germany holds
    // Brittany, which rises already.
    TestBed.inject(MemoryGameStorage).saved = toSave({
      ...start,
      turn: 3,
      countries: { ...start.countries, DEU: { ...germany, reputation: -10 } },
      ownership: { brittany: 'DEU', normandy: 'DEU', bavaria: 'FRA', tyrol: 'AUT' },
      attitudes: { ...start.attitudes, bavaria: { AUT: 50, FRA: 40 } },
      taken: { brittany: 3 },
    });
    await loadTestWorld();
    const fixture = TestBed.createComponent(RegionPanel);
    const element = fixture.nativeElement as HTMLElement;
    const line = async (region: string) => {
      TestBed.inject(SelectionStore).pick(region);
      await fixture.whenStable();
      return textOf(element.querySelector('.unrest'));
    };

    expect(await line('normandy')).toBe('May rebel to join us: 15% a turn');
    expect(element.querySelector('.threat')).toBeNull();
    expect(await line('brittany')).toBe('Partisans: 3,400 a turn · turns left: 4');
    // Austria's reputation is no better than France's.
    expect(await line('bavaria')).toBeUndefined();
    expect(await line('tyrol')).toBeUndefined();

    TestBed.inject(Preferences).setLanguage('ru');
    TestBed.inject(TranslocoService).setActiveLang('ru');
    expect(await line('normandy')).toBe('Может восстать за нас: 15 % за ход');
  });

  it('names the country a region may rebel to join', async () => {
    TestBed.configureTestingModule({
      imports: [RegionPanel, TEST_TRANSLOCO],
      providers: TEST_DEVICE,
    });
    const start = newGame(TEST_WORLD, 'FRA', TEST_SEED);
    const france = start.countries['FRA'];
    if (!france) throw new Error('no France');
    TestBed.inject(MemoryGameStorage).saved = toSave({
      ...start,
      turn: 3,
      countries: { ...start.countries, FRA: { ...france, reputation: -10 } },
      attitudes: { ...start.attitudes, normandy: { DEU: 50, FRA: 40 } },
    });
    await loadTestWorld();
    const fixture = TestBed.createComponent(RegionPanel);
    const element = fixture.nativeElement as HTMLElement;
    const line = () => textOf(element.querySelector('.threat'));
    TestBed.inject(SelectionStore).pick('normandy');
    await fixture.whenStable();

    expect(line()).toBe('May rebel to join Germany: 3% a turn');

    TestBed.inject(Preferences).setLanguage('ru');
    TestBed.inject(TranslocoService).setActiveLang('ru');
    await fixture.whenStable();
    expect(line()).toBe('Может восстать за страну Германия: 3 % за ход');
  });

  /** The panel over `region` in France's game on turn 3, changed by `changes`. */
  const renderChanged = async (
    region: string,
    changes: (start: GameState) => Partial<GameState>,
  ) => {
    TestBed.configureTestingModule({
      imports: [RegionPanel, TEST_TRANSLOCO],
      providers: TEST_DEVICE,
    });
    const start = { ...newGame(TEST_WORLD, 'FRA', TEST_SEED), turn: 3 };
    TestBed.inject(MemoryGameStorage).saved = toSave({ ...start, ...changes(start) });
    await loadTestWorld();
    const fixture = TestBed.createComponent(RegionPanel);
    const element = fixture.nativeElement as HTMLElement;
    TestBed.inject(SelectionStore).pick(region);
    await fixture.whenStable();
    return { fixture, element, unrest: () => textOf(element.querySelector('.unrest')) };
  };

  it("tells the militia of a rebellion in the player's region and its chance to win, by the orders the player gives", async () => {
    const { fixture, element, unrest } = await renderChanged('normandy', (start) => ({
      countries: Object.fromEntries(
        Object.entries(start.countries).map(([id, own]) => [id, { ...own, treasury: 1e9 }]),
      ),
      attitudes: { ...start.attitudes, normandy: { DEU: 50, FRA: 40 } },
      rebelling: { normandy: 'DEU' },
    }));
    const game = TestBed.inject(GameStore);
    const line = async () => {
      await fixture.whenStable();
      return unrest();
    };

    expect(await line()).toBe('Rebellion to join Germany, militia: 18,333, chance to win: 96%');
    expect(element.querySelector('.threat')).not.toBeNull();
    // The recruits leave the people the militia rises from.
    game.recruit('normandy', 10_000);
    expect(await line()).toBe('Rebellion to join Germany, militia: 18,277, chance to win: 72%');
    game.order({ from: 'brittany', to: 'normandy', size: 5_000 });
    expect(await line()).toBe('Rebellion to join Germany, militia: 18,277, chance to win: 66%');
    game.fortify('normandy');
    expect(await line()).toBe('Rebellion to join Germany, militia: 18,277, chance to win: 55%');

    TestBed.inject(Preferences).setLanguage('ru');
    TestBed.inject(TranslocoService).setActiveLang('ru');
    expect(await line()).toBe(
      `Восстание за страну Германия, ополчение: ${grouped('ru', 18_277)}, шанс победы: 55 %`,
    );
  });

  it('tells the chance of a rebellion for the player only while their spies see the garrison', async () => {
    const rebelling = (seen: boolean, garrison: number) => (start: GameState) => ({
      countries: Object.fromEntries(
        Object.entries(start.countries).map(([id, own]) => [
          id,
          { ...own, espionage: id === 'FRA' ? 10 : 0 },
        ]),
      ),
      army: { ...start.army, bavaria: garrison },
      attitudes: { ...start.attitudes, bavaria: { FRA: 50, DEU: 45 } },
      rebelling: { bavaria: 'FRA' },
      intel: { FRA: { bavaria: { turn: seen ? 3 : 2, soldiers: garrison } } },
      seenTraining: { FRA: { DEU: { turn: seen ? 3 : 2, level: 0 } } },
    });

    const seen = await renderChanged('bavaria', rebelling(true, 52_400));
    expect(seen.unrest()).toBe('Rebellion to join us, militia: 68,947, chance to win: 93%');
    expect(seen.element.querySelector('.threat')).toBeNull();
    TestBed.resetTestingModule();
    // 46,000 are worth 53 more than the militia, all but a certainty for it.
    const close = await renderChanged('bavaria', rebelling(true, 46_000));
    expect(close.unrest()).toBe('Rebellion to join us, militia: 68,947, chance to win: 99%');
    TestBed.resetTestingModule();
    const unseen = await renderChanged('bavaria', rebelling(false, 52_400));
    expect(unseen.unrest()).toBe('Rebellion to join us, militia: 68,947');
  });

  it('tells the chance that a country declares war on the player only while their spies see it', async () => {
    const spying = (espionage: number) => (start: GameState) => ({
      countries: {
        ...start.countries,
        FRA: {
          treasury: 0,
          reputation: 0,
          culture: 0,
          welfare: 63,
          training: 0,
          shares: NO_SHARES,
          espionage,
        },
      },
    });
    const line = (element: HTMLElement) => rows(element, 'dl > .war-chance');

    const seen = await renderChanged('bavaria', spying(10));
    expect(line(seen.element)).toEqual(['May declare war on us: 4.8% a turn']);
    TestBed.inject(TranslocoService).setActiveLang('ru');
    TestBed.inject(Preferences).setLanguage('ru');
    await seen.fixture.whenStable();
    expect(line(seen.element)).toEqual(['Может объявить войну: 4,8 % за ход']);
    TestBed.resetTestingModule();
    const unseen = await renderChanged('bavaria', spying(0));
    expect(line(unseen.element)).toEqual([]);
  });

  it('gives a region that has just joined the player back once confirmed', async () => {
    stubDialogs();
    const { fixture, element } = await renderChanged('bavaria', (start) => ({
      ownership: { ...start.ownership, bavaria: 'FRA', tyrol: 'DEU' },
      attitudes: { ...start.attitudes, bavaria: { FRA: 50 } },
      joined: { bavaria: 'DEU' },
    }));
    const game = TestBed.inject(GameStore);
    const button = () => element.querySelector<HTMLButtonElement>('app-hand-over > button');
    const dialog = () => element.querySelector<HTMLDialogElement>('app-hand-over dialog');

    expect(button()?.textContent.trim()).toBe('Give back to Germany');
    button()?.click();
    await fixture.whenStable();
    expect(dialog()?.open).toBe(true);
    expect(textOf(dialog()?.querySelector('h2') ?? null)).toBe('Give Bavaria back to Germany?');
    expect(textOf(dialog()?.querySelector('p') ?? null)).toBe(
      'The region goes back with its garrison, and your orders there are dropped. Relations grow by 20, and its people will like us half as well. If we keep it, relations fall by 20 as the turn ends.',
    );
    expect(game.state()?.ownership['bavaria']).toBe('FRA');

    dialog()?.querySelector<HTMLButtonElement>('.confirm')?.click();
    await fixture.whenStable();
    expect(game.state()?.ownership['bavaria']).toBe('DEU');
    expect(button()).toBeNull();
    TestBed.inject(SelectionStore).pick('normandy');
    await fixture.whenStable();
    expect(button()).toBeNull();
  });

  it('hands a region over to who has a claim to it once confirmed, and brings a destroyed country back', async () => {
    stubDialogs();
    // Bavaria was Germany's, which is no more, and a third of its people are Austrians.
    const { fixture, element } = await renderChanged('bavaria', (start) => ({
      ownership: { ...start.ownership, bavaria: 'FRA' },
      army: { ...start.army, bavaria: 1_200 },
      nations: { ...start.nations, bavaria: { DEU: 0.5, AUT: 0.3, FRA: 0.2 } },
    }));
    const game = TestBed.inject(GameStore);
    const buttons = () => [
      ...element.querySelectorAll<HTMLButtonElement>('app-hand-over > button'),
    ];
    const labels = () => buttons().map((button) => button.textContent.trim());
    const questions = () =>
      [...element.querySelectorAll('app-hand-over dialog')].map((dialog) => [
        textOf(dialog.querySelector('h2')),
        textOf(dialog.querySelector('p')),
      ]);

    expect(labels()).toEqual([]);
    expect(textOf(element.querySelector('.unrest'))).toBe(
      'May rebel to bring Germany back: 1.5% a turn',
    );
    await open(fixture, 'people');
    expect(labels()).toEqual(['Bring Germany back', 'Hand over to Austria']);
    expect(questions()).toEqual([
      [
        'Bring Germany back?',
        'It gets Bavaria with its garrison, soldiers: 1,200. Our orders there are dropped, and our relations with it grow by 20.',
      ],
      [
        'Hand Bavaria over to Austria?',
        'The region goes with its garrison, soldiers: 1,200. Our orders there are dropped, and relations grow by 20.',
      ],
    ]);

    TestBed.inject(Preferences).setLanguage('ru');
    TestBed.inject(TranslocoService).setActiveLang('ru');
    await fixture.whenStable();
    expect(labels()).toEqual(['Возродить страну Германия', 'Передать стране Австрия']);

    buttons()[0]?.click();
    element.querySelector<HTMLButtonElement>('app-hand-over .confirm')?.click();
    await fixture.whenStable();
    expect(game.state()?.ownership['bavaria']).toBe('DEU');
    expect(game.state()?.army['bavaria']).toBe(1_200);
    expect(labels()).toEqual([]);
  });

  it('tells that the army stays on guard in a region handed over to an ally', async () => {
    const { fixture, element } = await renderChanged('bavaria', (start) => ({
      turn: 5,
      ownership: { ...start.ownership, bavaria: 'FRA', tyrol: 'DEU' },
      relations: [
        {
          sides: ['DEU', 'FRA'],
          peaceSince: 2,
          grievance: 0,
          sharedEnemy: 0,
          gratitude: 0,
          missions: [0, 0],
          alliance: { kind: 'standing', since: 3 },
        },
      ],
    }));
    await open(fixture, 'people');

    expect(textOf(element.querySelector('app-hand-over dialog p'))).toMatch(
      /^This is our ally, so our army stays there on guard, soldiers: /,
    );
  });

  it('shows the nations of a region, in either language', async () => {
    TestBed.configureTestingModule({
      imports: [RegionPanel, TEST_TRANSLOCO],
      providers: TEST_DEVICE,
    });
    const start = newGame(TEST_WORLD, 'FRA', TEST_SEED);
    TestBed.inject(MemoryGameStorage).saved = toSave({
      ...start,
      nations: { ...start.nations, normandy: { FRA: 0.9375, DEU: 0.0625 }, tyrol: { AUT: 1 } },
    });
    await loadTestWorld();
    const fixture = TestBed.createComponent(RegionPanel);
    const element = fixture.nativeElement as HTMLElement;
    TestBed.inject(SelectionStore).pick('normandy');
    await fixture.whenStable();
    await open(fixture, 'people');

    expect(textOf(element.querySelector('.nations'))).toBe('Nations');
    expect(rows(element, '.nation')).toEqual(['French: 93.8%', 'Germans: 6.3%']);
    expect(
      [...element.querySelectorAll<HTMLElement>('.nation .bar span')].map(
        ({ style }) => style.width,
      ),
    ).toEqual(['93.75%', '6.25%']);

    TestBed.inject(Preferences).setLanguage('ru');
    TestBed.inject(TranslocoService).setActiveLang('ru');
    await fixture.whenStable();
    expect(textOf(element.querySelector('.nations'))).toBe('Национальный состав');
    expect(rows(element, '.nation')).toEqual(['французы: 93,8 %', 'немцы: 6,3 %']);

    TestBed.inject(SelectionStore).pick('tyrol');
    await fixture.whenStable();
    expect(rows(element, '.nation')).toEqual(['австрийцы: 100 %']);
  });

  it("lists the three largest nations, then the player's where it lives, then the others as one", () => {
    const nations = [
      { nation: 'FRA', part: 0.5 },
      { nation: 'DEU', part: 0.25 },
      { nation: 'AUT', part: 0.125 },
      { nation: 'CHE', part: 0.0625 },
      { nation: 'ITA', part: 0.0625 },
    ];

    expect(shownNations(nations, 'ITA')).toEqual([
      ...nations.slice(0, 3),
      { nation: 'ITA', part: 0.0625 },
      { part: 0.0625 },
    ]);
    expect(shownNations(nations, 'DEU')).toEqual([...nations.slice(0, 3), { part: 0.125 }]);
    expect(shownNations(nations.slice(0, 2), 'ESP')).toEqual(nations.slice(0, 2));
  });

  it('lists no nation that would read 0 %', () => {
    const nations = [
      { nation: 'FRA', part: 0.9996 },
      { nation: 'DEU', part: 0.0004 },
    ];

    expect(shownNations(nations, 'DEU')).toEqual(nations.slice(0, 1));
  });

  it('shows the part of the border of a foreign region that is with the player, in either language', async () => {
    TestBed.configureTestingModule({
      imports: [RegionPanel, TEST_TRANSLOCO],
      providers: TEST_DEVICE,
    });
    await loadTestWorld();
    TestBed.inject(GameStore).start('FRA');
    const fixture = TestBed.createComponent(RegionPanel);
    const border = async (region: string) => {
      TestBed.inject(SelectionStore).pick(region);
      await fixture.whenStable();
      await open(fixture, 'people');
      return rows(fixture.nativeElement as HTMLElement, '.border');
    };

    // Bavaria borders the player's Normandy and Austria's Tyrol, which borders Bavaria alone.
    expect(await border('bavaria')).toEqual(['Border with us: 25%']);
    expect(await border('tyrol')).toEqual([]);
    expect(await border('normandy')).toEqual([]);

    TestBed.inject(Preferences).setLanguage('ru');
    TestBed.inject(TranslocoService).setActiveLang('ru');
    expect(await border('bavaria')).toEqual(['Граница с нами: 25 %']);
  });

  it("counts own land among a defender's factors by the country the region likes best", async () => {
    TestBed.configureTestingModule({
      imports: [RegionPanel, TEST_TRANSLOCO],
      providers: TEST_DEVICE,
    });
    const start = newGame(TEST_WORLD, 'FRA', TEST_SEED);
    TestBed.inject(MemoryGameStorage).saved = toSave({
      ...start,
      ownership: { ...start.ownership, tyrol: 'DEU' },
      attitudes: {
        ...start.attitudes,
        normandy: { FRA: 40, DEU: 50 },
        tyrol: { AUT: 40, DEU: 50 },
      },
    });
    await loadTestWorld();
    const fixture = TestBed.createComponent(RegionPanel);
    const strength = async (region: string) => {
      TestBed.inject(SelectionStore).pick(region);
      await fixture.whenStable();
      await open(fixture, 'defence');
      return rows(fixture.nativeElement as HTMLElement, 'dl > div');
    };

    expect(await strength('normandy')).toEqual(['No fort: ×1.5', "A defender's strength: ×1.5"]);
    expect(await strength('tyrol')).toEqual([
      'No fort: ×1.5',
      'Own land: ×1.25',
      'Training: unknown',
      "A defender's strength: from ×1.88",
    ]);
  });

  it("counts the people the player's recruits take from a region before its partisans rise", async () => {
    TestBed.configureTestingModule({
      imports: [RegionPanel, TEST_TRANSLOCO],
      providers: TEST_DEVICE,
    });
    const start = newGame(TEST_WORLD, 'FRA', TEST_SEED);
    TestBed.inject(MemoryGameStorage).saved = toSave({
      ...start,
      turn: 3,
      ownership: { ...start.ownership, bavaria: 'FRA', tyrol: 'DEU' },
      recruits: { bavaria: 5_000 },
      taken: { bavaria: 2 },
    });
    await loadTestWorld();
    const fixture = TestBed.createComponent(RegionPanel);
    TestBed.inject(SelectionStore).pick('bavaria');
    await fixture.whenStable();

    // 0.1 % of Bavaria's 13,100,000 less the 5,000 recruits.
    expect(textOf((fixture.nativeElement as HTMLElement).querySelector('.threat'))).toBe(
      'Partisans: 13,095 a turn · turns left: 3',
    );
  });

  it('lists the fort alone among the factors where motivation adds none', async () => {
    const { element, fixture } = await renderForts({ bavaria: 1 }, 'bavaria', { bavaria: 'FRA' });
    await open(fixture, 'defence');

    expect(rows(element, '.factor')).toEqual(['Fort: ×2']);
    expect(rows(element, '.strength')).toEqual(["A defender's strength: ×2"]);
  });

  it("counts the reputation of the region's holder in a defender's strength", async () => {
    const { element, fixture } = await renderWars([], [], { DEU: -40 });
    await open(fixture, 'defence');

    expect(rows(element, 'dl > div')).toEqual([
      'No fort: ×1.5',
      'Own land: ×1.25',
      'Reputation: ×0.8',
      'Training: unknown',
      "A defender's strength: from ×1.5",
    ]);
  });

  it("offers the next fort level of a region of the player's, orders it, and cancels it with its ✕", async () => {
    const { fixture, element } = await renderForts({}, 'brittany');
    const game = TestBed.inject(GameStore);
    const fortify = () => element.querySelector<HTMLButtonElement>('.fortify');
    await open(fixture, 'defence');

    expect(textOf(fortify())).toBe('Fortify 1M → ×2.5');
    expect(fortify()?.ariaLabel).toBe(
      `Fortify to level 1 for ${grouped('en', 1_000_000)}, a defender's strength ×2.5`,
    );
    expect(fortify()?.disabled).toBe(false);

    fortify()?.click();
    await fixture.whenStable();
    expect(game.state()?.fortifying).toEqual(['brittany']);
    expect(element.querySelector('.fortifying')?.textContent).toContain('Fortifying to level 1');
    expect(textOf(element.querySelector('[data-tab="defence"] .badge'))).toBe('orders given: 1');
    expect(fortify()).toBeNull();

    button(element, en.panel.cancelFortify)?.click();
    await fixture.whenStable();
    expect(game.state()?.fortifying).toEqual([]);
    expect(element.querySelector('.fortifying')).toBeNull();
    expect(element.querySelector('.badge')).toBeNull();
    expect(fortify()).not.toBeNull();
  });

  it('disables Fortify while the free treasury does not pay for the next level', async () => {
    const { fixture, element } = await renderForts({}, 'normandy');

    // Brittany's recruitment takes the whole treasury.
    TestBed.inject(GameStore).recruit('brittany', 6_194);
    await fixture.whenStable();

    expect(element.querySelector<HTMLButtonElement>('.fortify')?.disabled).toBe(true);
  });

  it('offers no fort beyond the third level, nor in a foreign region', async () => {
    const { fixture, element } = await renderForts({ normandy: 3 }, 'normandy');

    expect(element.querySelector('.fortify')).toBeNull();

    TestBed.inject(SelectionStore).pick('bavaria');
    await fixture.whenStable();
    expect(element.querySelector('.fortify')).toBeNull();
  });

  it('marks a country at war with the player', async () => {
    const fixture = await render();
    const element = fixture.nativeElement as HTMLElement;
    const war = () => textOf(element.querySelector('.war'));
    const game = TestBed.inject(GameStore);
    const selection = TestBed.inject(SelectionStore);
    selection.pick('bavaria');
    await fixture.whenStable();
    expect(element.querySelector('.war')).toBeNull();
    expect(element.querySelector('.peace')).toBeNull();

    game.order({ from: 'normandy', to: 'bavaria', size: 13_200 });
    game.endTurn();
    await fixture.whenStable();

    expect(war()).toBe(en.panel.atWar);
    TestBed.inject(Preferences).setLanguage('ru');
    TestBed.inject(TranslocoService).setActiveLang('ru');
    await fixture.whenStable();
    expect(war()).toBe('Война');
  });

  it('tells the turns to peace, or that the enemy refuses it while it has a goal, and not what for', async () => {
    /** What the panel tells of the peace, and of an assault, with Germany at war for `goal`. */
    const told = async (goal: Goal, language: 'en' | 'ru') => {
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        imports: [RegionPanel, TEST_TRANSLOCO],
        providers: TEST_DEVICE,
      });
      TestBed.inject(MemoryGameStorage).saved = toSave({
        ...newGame(TEST_WORLD, 'FRA', TEST_SEED),
        turn: 6,
        wars: [{ sides: ['DEU', 'FRA'], calmSince: 5, goals: { DEU: goal } }],
        abroad: { brittany: { DEU: 900_000 } },
      });
      await loadTestWorld();
      const fixture = TestBed.createComponent(RegionPanel);
      TestBed.inject(SelectionStore).pick('bavaria');
      TestBed.inject(Preferences).setLanguage(language);
      TestBed.inject(TranslocoService).setActiveLang(language);
      await fixture.whenStable();
      const element = fixture.nativeElement as HTMLElement;
      const words = [...element.querySelectorAll('.peace > *')].map(textOf);
      return [words.join(' '), element.querySelector('.assault') !== null];
    };
    const goal = { region: 'normandy', since: 5 };

    expect(await told({ over: 5 }, 'en')).toEqual(['Turns to peace 1', true]);
    expect(await told({ over: 5 }, 'ru')).toEqual(['Ходов до мира 1', true]);
    expect(await told(goal, 'en')).toEqual([en.panel.refusesPeace, false]);
    expect(await told(goal, 'ru')).toEqual(['Пока не согласны на мир', false]);
  });

  it('lists the wars of a foreign country with other countries, in the chosen language', async () => {
    const { element, fixture } = await renderWars([
      { sides: ['AUT', 'DEU'], calmSince: 2 },
      { sides: ['DEU', 'FRA'], calmSince: 2 },
    ]);

    expect(textOf(element.querySelector('.war'))).toBe(en.panel.atWar);
    expect(rows(element, '.wars')).toEqual(['Wars: Austria']);

    TestBed.inject(Preferences).setLanguage('ru');
    TestBed.inject(TranslocoService).setActiveLang('ru');
    await fixture.whenStable();
    expect(rows(element, '.wars')).toEqual(['Войны: Австрия']);
  });

  it('lists no wars for a country at peace', async () => {
    const { element } = await renderWars([]);

    expect(element.querySelector('.wars')).toBeNull();
  });

  it("lists no wars for a country at war with the player alone, or for the player's own", async () => {
    const { element, fixture } = await renderWars([{ sides: ['DEU', 'FRA'], calmSince: 2 }]);
    expect(element.querySelector('.wars')).toBeNull();

    TestBed.inject(SelectionStore).pick('brittany');
    await fixture.whenStable();
    expect(element.querySelector('.region')?.textContent).toBe('Brittany');
    expect(element.querySelector('.wars')).toBeNull();
  });

  it.each([
    [-100, 'hostile −100', 'враждебные −100'],
    [-50, 'hostile −50', 'враждебные −50'],
    [-49, 'neutral −49', 'нейтральные −49'],
    [39, 'neutral +39', 'нейтральные +39'],
    [40, 'friendly +40', 'дружественные +40'],
  ])(
    "tells a foreign country's relations of %i with the player in a word and the number, in the chosen language",
    async (value, english, russian) => {
      const { element, fixture } = await renderWars([], [standing('DEU', 'FRA', value)]);

      expect(rows(element, '.relations')).toEqual([`Relations: ${english}`]);

      TestBed.inject(Preferences).setLanguage('ru');
      TestBed.inject(TranslocoService).setActiveLang('ru');
      await fixture.whenStable();
      expect(rows(element, '.relations')).toEqual([`Отношения: ${russian}`]);
    },
  );

  it('tells neutral relations of 0 and no reason for a country nothing has moved them with', async () => {
    const { element } = await renderWars([], [standing('AUT', 'DEU', -45)]);

    expect(rows(element, '.relations')).toEqual(['Relations: neutral 0']);
    expect(element.querySelector('.reason')).toBeNull();
  });

  it('calls the relations of a country at war with the player hostile', async () => {
    const { element } = await renderWars(
      [{ sides: ['DEU', 'FRA'], calmSince: 2 }],
      [{ ...standing('DEU', 'FRA', -45), peaceSince: 2 }],
    );

    expect(element.querySelector('.war')?.textContent.trim()).toBe(en.panel.atWar);
    expect(rows(element, '.relations')).toEqual(['Relations: hostile −45']);
  });

  it('lists the reasons for the relations, those against them apart, in the chosen language', async () => {
    const { element, fixture } = await renderWars(
      [],
      [
        {
          sides: ['DEU', 'FRA'],
          peaceSince: 1,
          grievance: 37,
          sharedEnemy: 9,
          gratitude: 5,
          missions: [4, 7],
        },
      ],
      {},
      1 + 12 * TURNS_PER_YEAR,
    );

    expect(rows(element, '.relations')).toEqual(['Relations: neutral 0']);
    expect(rows(element, '.reason')).toEqual([
      'Years of peace: +12',
      'Shared enemy: +9',
      'Gratitude for regions: +5',
      'Your mission: +7',
      'Their mission: +4',
      'Grievances: −37',
    ]);
    expect(rows(element, '.reason.against')).toEqual(['Grievances: −37']);

    TestBed.inject(Preferences).setLanguage('ru');
    TestBed.inject(TranslocoService).setActiveLang('ru');
    await fixture.whenStable();
    expect(rows(element, '.reason')).toEqual([
      'Годы мира: +12',
      'Общий враг: +9',
      'Благодарность за регионы: +5',
      'Ваша миссия: +7',
      'Их миссия: +4',
      'Обиды: −37',
    ]);
  });

  it('names the enemy the player and the country fight now', async () => {
    const { element } = await renderWars(
      [
        { sides: ['AUT', 'DEU'], calmSince: 2 },
        { sides: ['AUT', 'FRA'], calmSince: 2 },
      ],
      [standing('DEU', 'FRA', 9)],
    );

    expect(rows(element, '.reason')).toEqual(['Shared enemy: Austria: +9']);
  });

  it('tells the trade with another country under the reasons, in the chosen language, and none in a region of the player', async () => {
    const { element, fixture } = await renderWars([], [standing('DEU', 'FRA', 9)]);

    expect(rows(element, '.reason + .trade')).toEqual(['Trade: +141,934']);

    TestBed.inject(Preferences).setLanguage('ru');
    TestBed.inject(TranslocoService).setActiveLang('ru');
    await fixture.whenStable();
    expect(rows(element, '.trade')).toEqual(['Торговля: +141 934']);

    TestBed.inject(SelectionStore).pick('tyrol');
    await fixture.whenStable();
    expect(element.querySelector('.region')?.textContent).toBe('Тироль');
    // A half of what a neighbour would bring: Germany lies between.
    expect(rows(element, '.trade')).toEqual(['Торговля: +17 093']);

    TestBed.inject(SelectionStore).pick('brittany');
    await fixture.whenStable();
    expect(element.querySelector('.trade')).toBeNull();
  });

  it('tells of an alliance and what it gave, or the turns to a new one, in the chosen language', async () => {
    const pact = (alliance: Relation['alliance'], bond?: number) =>
      renderWars([], [{ ...standing('DEU', 'FRA', 9), alliance, bond }], {}, 41);
    const { element, fixture } = await pact({ kind: 'standing', since: 33 }, 2);

    expect(rows(element, '.reason')).toContain('Alliance: +2');
    expect(rows(element, '.alliance, .alliance-pause')).toEqual(['Alliance: in force']);
    expect(element.querySelector('app-treaty-button[treaty="alliance"] > button')).not.toBeNull();
    // A country's own allies are listed for the player's too.
    expect(rows(element, '.allies')).toEqual([]);
    TestBed.inject(SelectionStore).pick('brittany');
    await fixture.whenStable();
    expect(rows(element, '.allies')).toEqual(['Allies: Germany']);

    TestBed.resetTestingModule();
    const ended = await pact({ kind: 'ended', since: 38 });
    expect(rows(ended.element, '.alliance, .alliance-pause')).toEqual([
      'Turns to a new alliance: 5',
    ]);
    TestBed.inject(Preferences).setLanguage('ru');
    TestBed.inject(TranslocoService).setActiveLang('ru');
    await ended.fixture.whenStable();
    expect(rows(ended.element, '.alliance, .alliance-pause')).toEqual(['Ходов до нового союза: 5']);
  });

  it('tells a petition to join the player with what it brings, then that it is agreed to', async () => {
    TestBed.configureTestingModule({
      imports: [RegionPanel, TEST_TRANSLOCO],
      providers: TEST_DEVICE,
    });
    const start = newGame(TEST_WORLD, 'FRA', TEST_SEED);
    const germany = start.countries['DEU'];
    if (!germany) throw new Error('Germany is in the world');
    TestBed.inject(MemoryGameStorage).saved = toSave({
      ...start,
      turn: 41,
      countries: { ...start.countries, DEU: { ...germany, treasury: 1_500_000 } },
      army: { ...start.army, bavaria: 12_000 },
      population: { ...start.population, bavaria: 11_000_000 },
      attitudes: { ...start.attitudes, bavaria: { DEU: 20, FRA: 34.6 } },
      wars: [{ sides: ['AUT', 'DEU'], calmSince: 2 }],
      petitions: [{ country: 'DEU', since: 40, agreed: false }],
    });
    await loadTestWorld();
    const fixture = TestBed.createComponent(RegionPanel);
    const element = fixture.nativeElement as HTMLElement;
    TestBed.inject(SelectionStore).pick('bavaria');
    await fixture.whenStable();
    const told = () => [...element.querySelectorAll('.call > p:not(.sides)')].map(textOf);
    const facts = [
      'It brings 1 reg., 11M people, 12K soldiers and 1.5M coins.',
      'Its wars become ours: Austria.',
      'Its people like us: +35.',
    ];

    expect(told()).toEqual([
      'Asks to join us. A refusal is free, silence costs relations −5.',
      ...facts,
    ]);
    expect(element.querySelectorAll('.sides > span')).toHaveLength(3);
    TestBed.inject(GameStore).consent('DEU', true);
    await fixture.whenStable();
    expect(told()).toEqual(['Joins us as the turn ends.', ...facts]);
    expect(textOf(element.querySelector('app-petition-answer'))).toBe('Take the consent back');
  });

  it('tells a call for help with the armies at stake, then the help pledged', async () => {
    TestBed.configureTestingModule({
      imports: [RegionPanel, TEST_TRANSLOCO],
      providers: TEST_DEVICE,
    });
    TestBed.inject(MemoryGameStorage).saved = toSave({
      ...newGame(TEST_WORLD, 'FRA', TEST_SEED),
      turn: 41,
      wars: [{ sides: ['AUT', 'DEU'], calmSince: 2 }],
      calls: [{ country: 'DEU', enemy: 'AUT', since: 40, obliged: false }],
    });
    await loadTestWorld();
    const fixture = TestBed.createComponent(RegionPanel);
    const element = fixture.nativeElement as HTMLElement;
    TestBed.inject(SelectionStore).pick('bavaria');
    await fixture.whenStable();

    expect(textOf(element.querySelector('.call p'))).toBe(
      'Calls us for help against Austria. A refusal is free, silence costs relations −5.',
    );
    expect([...element.querySelectorAll('.sides > span')].map(textOf)).toEqual([
      'Germany 1',
      'Austria 2',
      'France 3',
    ]);
    expect(element.querySelectorAll('.call app-call-answer > button')).toHaveLength(2);

    TestBed.inject(GameStore).answerCall('DEU', true);
    await fixture.whenStable();
    expect(textOf(element.querySelector('.call p'))).toContain('Turns left: 3,');
    expect(element.querySelector('.call app-call-answer > button')).toBeNull();
    // What was only just agreed to is not taken back.
    expect(element.querySelector('app-treaty-button[treaty="alliance"] > button')).toBeNull();
  });

  it('keeps the way out of an alliance with a country that is no neighbour any more', async () => {
    const { element, fixture } = await renderWars(
      [],
      [{ ...standing('AUT', 'FRA', 9), alliance: { kind: 'standing', since: 3 } }],
      {},
      41,
    );
    TestBed.inject(SelectionStore).pick('tyrol');
    await fixture.whenStable();

    expect(element.querySelector('app-treaty-button[treaty="alliance"] > button')).not.toBeNull();
    expect(element.querySelector('.mission')).toBeNull();
  });

  it('tells whether the borders with a neighbour are open, and the turns to a new treaty, in the chosen language', async () => {
    const treaty = (borders: Relation['borders']) =>
      renderWars([], [{ ...standing('DEU', 'FRA', 9), borders }], {}, 41);
    const { element, fixture } = await treaty({ kind: 'open', since: 33 });

    expect(rows(element, '.reason')).toContain('Open borders: +2');
    expect(rows(element, '.borders, .pause')).toEqual(['Borders: open']);
    expect(element.querySelector('app-treaty-button[treaty="borders"] > button')).not.toBeNull();
    TestBed.inject(SelectionStore).pick('tyrol');
    await fixture.whenStable();
    expect(rows(element, '.borders, .pause')).toEqual([]);
    TestBed.inject(SelectionStore).pick('brittany');
    await fixture.whenStable();
    expect(rows(element, '.borders, .pause')).toEqual([]);
    expect(element.querySelector('app-treaty-button')).toBeNull();

    TestBed.resetTestingModule();
    const refused = await treaty({ kind: 'refused', since: 38 });
    expect(rows(refused.element, '.borders, .pause')).toEqual(['Turns to a new treaty: 5']);
    TestBed.inject(Preferences).setLanguage('ru');
    TestBed.inject(TranslocoService).setActiveLang('ru');
    await refused.fixture.whenStable();
    expect(rows(refused.element, '.borders, .pause')).toEqual(['Ходов до нового договора: 5']);
  });

  it('sends a mission to a neighbour at peace, recalls it, and tells its cost, in the chosen language', async () => {
    const { element, fixture } = await renderWars([]);
    const mission = () => element.querySelector<HTMLButtonElement>('.mission');
    const text = () => mission()?.textContent.replace(/\s+/g, ' ').trim();
    const game = TestBed.inject(GameStore);

    expect(text()).toBe('Send a mission −137,181 a turn');
    mission()?.click();
    await fixture.whenStable();
    expect(game.state()?.missions).toEqual({ FRA: 'DEU' });
    expect(text()).toBe('Recall the mission saves 137,181 a turn');

    TestBed.inject(Preferences).setLanguage('ru');
    TestBed.inject(TranslocoService).setActiveLang('ru');
    await fixture.whenStable();
    expect(text()).toBe('Отозвать миссию сбережёт 137 181 за ход');
    mission()?.click();
    await fixture.whenStable();
    expect(game.state()?.missions).toEqual({});
    expect(text()).toBe('Отправить миссию −137 181 за ход');
  });

  it('offers no mission to an enemy, across no common border or to the player', async () => {
    const enemy = await renderWars([{ sides: ['DEU', 'FRA'], calmSince: 2 }]);
    expect(enemy.element.querySelector('.mission')).toBeNull();

    for (const region of ['tyrol', 'brittany']) {
      TestBed.inject(SelectionStore).pick(region);
      await enemy.fixture.whenStable();
      expect(enemy.element.querySelector('.mission')).toBeNull();
    }
  });

  it('moves the mission from another neighbour, telling where it is now', async () => {
    // Normandy, all that is left of France, lies between Austria's Brittany and Bavaria.
    const { element, fixture } = await renderForts({}, 'bavaria', { brittany: 'AUT' });
    const game = TestBed.inject(GameStore);
    const mission = () => element.querySelector<HTMLButtonElement>('.mission');
    mission()?.click();
    TestBed.inject(SelectionStore).pick('brittany');
    await fixture.whenStable();

    expect(mission()?.textContent.replace(/\s+/g, ' ').trim()).toBe(
      'Move the mission here now in Germany',
    );
    mission()?.click();
    await fixture.whenStable();
    expect(game.state()?.missions).toEqual({ FRA: 'AUT' });
  });

  it('tells a trade of 0 with a neighbour at war with the player', async () => {
    const { element } = await renderWars([{ sides: ['DEU', 'FRA'], calmSince: 2 }]);

    expect(rows(element, '.trade')).toEqual(['Trade: 0']);
  });

  it("tells no relations for a region of the player's", async () => {
    const { element, fixture } = await renderWars([], [standing('DEU', 'FRA', -45)]);

    TestBed.inject(SelectionStore).pick('brittany');
    await fixture.whenStable();

    expect(element.querySelector('.region')?.textContent).toBe('Brittany');
    expect(element.querySelector('.relations')).toBeNull();
    expect(element.querySelector('.reason')).toBeNull();
  });

  it("tells a foreign country's reputation right under its name, in the chosen language", async () => {
    const { element, fixture } = await renderWars([], [], { DEU: -40, FRA: -12 });

    expect(rows(element, '.country + .reputation')).toEqual(['Reputation: −40']);

    TestBed.inject(Preferences).setLanguage('ru');
    TestBed.inject(TranslocoService).setActiveLang('ru');
    await fixture.whenStable();
    expect(rows(element, '.country + .reputation')).toEqual(['Репутация: −40']);
  });

  it("tells the player's own reputation on a region of theirs", async () => {
    const { element, fixture } = await renderWars([], [], { DEU: -40, FRA: -12 });

    TestBed.inject(SelectionStore).pick('brittany');
    await fixture.whenStable();

    expect(rows(element, '.reputation')).toEqual(['Reputation: −12']);
  });

  it('offers peace in place of the turns to peace once the country agrees', async () => {
    const { element, makePeace } = await renderPeace();

    expect(element.querySelector('.war')?.textContent.trim()).toBe(en.panel.atWar);
    expect(element.querySelector('.peace')).toBeNull();
    expect(makePeace()?.textContent.trim()).toBe(en.peace.confirm);
  });

  it('asks before making peace, naming the country and saying each side keeps its regions', async () => {
    const { fixture, dialog, makePeace } = await renderPeace();
    makePeace()?.click();
    await fixture.whenStable();

    expect(dialog()?.open).toBe(true);
    expect(dialog()?.querySelector('h2')?.textContent.trim()).toBe('Make peace with Germany?');
    expect(dialog()?.querySelector('p')?.textContent.trim()).toBe(en.peace.text);

    TestBed.inject(Preferences).setLanguage('ru');
    TestBed.inject(TranslocoService).setActiveLang('ru');
    await fixture.whenStable();
    expect(dialog()?.querySelector('h2')?.textContent.trim()).toBe('Заключить мир: Германия?');
  });

  it('warns of the cancelled orders only when there are some', async () => {
    const { fixture, dialog, makePeace } = await renderPeace([
      { from: 'normandy', to: 'bavaria', size: 100 },
    ]);
    makePeace()?.click();
    await fixture.whenStable();

    expect(dialog()?.querySelector('p')?.textContent.trim()).toBe(en.peace.textCancellingOrders);
  });

  it('makes peace once confirmed, dropping the orders against the country', async () => {
    const { fixture, element, dialog, makePeace } = await renderPeace([
      { from: 'normandy', to: 'bavaria', size: 100 },
      { from: 'normandy', to: 'brittany', size: 200 },
    ]);
    const game = TestBed.inject(GameStore);
    makePeace()?.click();
    await fixture.whenStable();

    dialog()?.querySelector<HTMLButtonElement>('.confirm')?.click();
    await fixture.whenStable();

    expect(game.state()?.wars).toEqual([]);
    expect(game.state()?.orders).toEqual<Order[]>([
      { from: 'normandy', to: 'brittany', size: 200 },
    ]);
    expect(element.querySelector('.war')).toBeNull();
    expect(makePeace()).toBeNull();
  });

  it('keeps the war when the question is cancelled', async () => {
    const { fixture, dialog, makePeace } = await renderPeace();
    makePeace()?.click();
    await fixture.whenStable();

    dialog()?.querySelector<HTMLButtonElement>('button:not(.confirm)')?.click();
    await fixture.whenStable();

    expect(TestBed.inject(GameStore).state()?.wars).toEqual([
      { sides: ['DEU', 'FRA'], calmSince: 2 },
    ]);
    expect(makePeace()).not.toBeNull();
  });
});
