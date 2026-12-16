import { TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';
import { newGame, toSave } from '@strategist/core';
import type { Order, Relation, War } from '@strategist/core';
import { describe, expect, it } from 'vitest';

import en from '../../public/i18n/en.json';
import { GameStore } from './game';
import { MoveStore } from './move';
import { Preferences } from './preferences';
import { RecruitStore } from './recruit';
import { nationsLine, RegionPanel } from './region-panel';
import { SelectionStore } from './selection';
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

/**
 * The panel over Bavaria in a stored game of France at turn 2 with `wars`, `relations` and the
 * reputation given each country, clean otherwise.
 */
async function renderWars(
  wars: War[],
  relations: Relation[] = [],
  reputations: Readonly<Record<string, number>> = {},
) {
  TestBed.configureTestingModule({
    imports: [RegionPanel, TEST_TRANSLOCO],
    providers: TEST_DEVICE,
  });
  const start = newGame(TEST_WORLD, 'FRA', TEST_SEED);
  TestBed.inject(MemoryGameStorage).saved = toSave({
    ...start,
    turn: 2,
    wars,
    relations,
    countries: Object.fromEntries(
      Object.entries(start.countries).map(([country, values]) => [
        country,
        { ...values, reputation: reputations[country] ?? 0 },
      ]),
    ),
  });
  await loadTestWorld();
  const fixture = TestBed.createComponent(RegionPanel);
  TestBed.inject(SelectionStore).pick('bavaria');
  await fixture.whenStable();
  return { fixture, element: fixture.nativeElement as HTMLElement };
}

const grouped = (language: string, people: number) =>
  new Intl.NumberFormat(language).format(people);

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

  it('shows the selected region, its country and its population in the chosen language', async () => {
    const fixture = await render();
    const element = fixture.nativeElement as HTMLElement;

    TestBed.inject(SelectionStore).pick('brittany');
    await fixture.whenStable();
    expect(element.textContent).toContain('Brittany');
    expect(element.textContent).toContain('France');
    expect(element.textContent).toContain(grouped('en', 3_400_000));

    TestBed.inject(Preferences).setLanguage('ru');
    await fixture.whenStable();
    expect(element.textContent).toContain('Бретань');
    expect(element.textContent).toContain('Франция');
    expect(element.textContent).toContain(grouped('ru', 3_400_000));
  });

  it("shows the selected region's army in the chosen language", async () => {
    const fixture = await render();
    const element = fixture.nativeElement as HTMLElement;

    TestBed.inject(SelectionStore).pick('brittany');
    await fixture.whenStable();
    expect(element.querySelector('.army')?.textContent).toBe(`Army: ${grouped('en', 13_600)}`);

    // Without the app shell, the language and the translations switch separately.
    TestBed.inject(Preferences).setLanguage('ru');
    TestBed.inject(TranslocoService).setActiveLang('ru');
    await fixture.whenStable();
    expect(element.querySelector('.army')?.textContent).toBe(`Гарнизон: ${grouped('ru', 13_600)}`);
  });

  it("shows a foreign region's army as unknown until the player has sighted it", async () => {
    const fixture = await render();
    const element = fixture.nativeElement as HTMLElement;

    TestBed.inject(SelectionStore).pick('bavaria');
    await fixture.whenStable();
    expect(element.querySelector('.army')?.textContent).toBe('Army: unknown');

    TestBed.inject(Preferences).setLanguage('ru');
    TestBed.inject(TranslocoService).setActiveLang('ru');
    await fixture.whenStable();
    expect(element.querySelector('.army')?.textContent).toBe('Гарнизон: неизвестно');
  });

  it("shows the army of a foreign region the player's spies see this turn as it stands", async () => {
    const fixture = await render();
    const element = fixture.nativeElement as HTMLElement;
    const game = TestBed.inject(GameStore);
    // France pays a million coins for its border, and Germany starts at 62,880.
    game.setEspionage(1_000_000);
    game.endTurn();

    TestBed.inject(SelectionStore).pick('bavaria');
    await fixture.whenStable();
    expect(element.querySelector('.army')?.textContent).toBe(`Army: ${grouped('en', 52_400)}`);

    // Outbid from the next turn, France keeps what its spies saw, dated.
    game.setEspionage(0);
    game.endTurn();
    await fixture.whenStable();
    expect(element.querySelector('.army')?.textContent).toBe(
      `Army: ${grouped('en', 52_400)} (turn 2)`,
    );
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
    expect(element.querySelector('.army')?.textContent).toBe(
      `Army: ${grouped('en', 6_300)} (turn 1)`,
    );

    TestBed.inject(Preferences).setLanguage('ru');
    TestBed.inject(TranslocoService).setActiveLang('ru');
    await fixture.whenStable();
    expect(element.querySelector('.army')?.textContent).toBe(
      `Гарнизон: ${grouped('ru', 6_300)} (ход 1)`,
    );
  });

  it('updates the population after a turn', async () => {
    const fixture = await render();
    const element = fixture.nativeElement as HTMLElement;
    TestBed.inject(SelectionStore).pick('brittany');
    const game = TestBed.inject(GameStore);

    game.endTurn();
    await fixture.whenStable();

    const people = Math.round(game.state()?.population['brittany'] ?? 0);
    expect(people).toBeGreaterThan(3_400_000);
    expect(element.textContent).toContain(grouped('en', people));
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

    expect(element.querySelector('.country')?.textContent.trim()).toBe('France');
    expect(element.querySelector('.country img')?.getAttribute('src')).toBe(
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
    expect(element.querySelector('.army')?.textContent).toBe(`Army: ${grouped('en', 13_600)}`);
    expect(element.querySelector('.ordered-out')?.textContent).toBe(
      `Ordered out: ${grouped('en', 6_800)}`,
    );
    expect(element.querySelector('.order')?.textContent).toContain(
      `1. → Normandy: ${grouped('en', 6_800)}`,
    );

    button(element, 'Call back the detachment to Normandy')?.click();
    await fixture.whenStable();

    expect(game.state()?.orders).toEqual([]);
    expect(element.querySelector('.ordered-out')).toBeNull();
  });

  it('numbers the orders by their place in the queue', async () => {
    const fixture = await render();
    const element = fixture.nativeElement as HTMLElement;
    const game = TestBed.inject(GameStore);
    game.order({ from: 'brittany', to: 'normandy', size: 100 });
    game.order({ from: 'normandy', to: 'brittany', size: 200 });

    TestBed.inject(SelectionStore).pick('normandy');
    await fixture.whenStable();

    expect(element.querySelector('.order')?.textContent).toContain(
      `2. → Brittany: ${grouped('en', 200)}`,
    );
  });

  it("offers to recruit in a region of the player's while the treasury pays for a soldier", async () => {
    const fixture = await render();
    const element = fixture.nativeElement as HTMLElement;
    const selection = TestBed.inject(SelectionStore);

    selection.pick('bavaria');
    await fixture.whenStable();
    expect(button(element, en.panel.recruit)).toBeUndefined();

    // Brittany's recruitment takes the whole treasury, so Normandy has none left to recruit with.
    TestBed.inject(GameStore).recruit('brittany', 6_432);
    selection.pick('normandy');
    await fixture.whenStable();
    expect(button(element, en.panel.recruit)).toBeUndefined();
    expect(button(element, en.panel.move)).toBeDefined();

    selection.pick('brittany');
    await fixture.whenStable();
    button(element, en.panel.recruit)?.click();
    expect(TestBed.inject(RecruitStore).region()).toBe('brittany');
  });

  it("shows the region's recruitment, and cancels it with its ✕", async () => {
    const fixture = await render();
    const element = fixture.nativeElement as HTMLElement;
    const game = TestBed.inject(GameStore);
    TestBed.inject(SelectionStore).pick('brittany');
    game.recruit('brittany', 1_000);
    await fixture.whenStable();
    expect(element.querySelector('.recruiting')?.textContent).toContain(
      `Recruiting: ${grouped('en', 1_000)}`,
    );

    button(element, en.panel.cancelRecruitment)?.click();
    await fixture.whenStable();

    expect(game.state()?.recruits).toEqual({});
    expect(element.querySelector('.recruiting')).toBeNull();
  });

  it("shows the fort of any region and a defender's strength with its factors, in either language", async () => {
    const { fixture, element } = await renderForts({ normandy: 2 }, 'bavaria');
    const fort = () => element.querySelector('.fort')?.textContent.trim();
    const strength = () =>
      element.querySelector('.strength')?.textContent.replace(/\s+/g, ' ').trim();

    expect(fort()).toBe('No fort');
    expect(strength()).toBe("A defender's strength: 1.88 · no fort ×1.5 · own land ×1.25");

    TestBed.inject(SelectionStore).pick('normandy');
    await fixture.whenStable();
    expect(fort()).toBe('Fort: level 2');
    expect(strength()).toBe("A defender's strength: 3.13 · fort ×2.5 · own land ×1.25");

    TestBed.inject(Preferences).setLanguage('ru');
    TestBed.inject(TranslocoService).setActiveLang('ru');
    await fixture.whenStable();
    expect(fort()).toBe('Укрепление: 2-й уровень');
    expect(strength()).toBe('Сила защитника: 3,13 · укрепление ×2,5 · своя земля ×1,25');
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
    const partisans = () => element.querySelector('.partisans')?.textContent.trim();
    TestBed.inject(SelectionStore).pick('normandy');
    await fixture.whenStable();

    expect(partisans()).toBe('Partisans: 3,300 a turn · turns left: 3');

    TestBed.inject(Preferences).setLanguage('ru');
    TestBed.inject(TranslocoService).setActiveLang('ru');
    await fixture.whenStable();
    expect(partisans()).toBe(`Партизаны: ${grouped('ru', 3_300)} за ход · ходов осталось: 3`);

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
    // Germany, of a worse reputation than France and Austria, holds French Normandy, Austrians in
    // Bavaria next to Tyrol, and French Brittany, which rises already.
    TestBed.inject(MemoryGameStorage).saved = toSave({
      ...start,
      turn: 3,
      countries: { ...start.countries, DEU: { ...germany, reputation: -10 } },
      ownership: { brittany: 'DEU', normandy: 'DEU', bavaria: 'FRA', tyrol: 'AUT' },
      nations: { ...start.nations, bavaria: { AUT: 5, FRA: 4 } },
      taken: { brittany: 3 },
    });
    await loadTestWorld();
    const fixture = TestBed.createComponent(RegionPanel);
    const element = fixture.nativeElement as HTMLElement;
    const text = (selector: string) =>
      element.querySelector(selector)?.textContent.replace(/\s+/g, ' ').trim();
    const line = async (region: string) => {
      TestBed.inject(SelectionStore).pick(region);
      await fixture.whenStable();
      return text('.rebels');
    };

    expect(await line('normandy')).toBe('May rebel to join us: 10% a turn');
    expect(await line('brittany')).toBeUndefined();
    expect(text('.partisans')).toBe('Partisans: 3,400 a turn · turns left: 4');
    // Austria's reputation is no better than France's.
    expect(await line('bavaria')).toBeUndefined();
    expect(await line('tyrol')).toBeUndefined();

    TestBed.inject(Preferences).setLanguage('ru');
    TestBed.inject(TranslocoService).setActiveLang('ru');
    expect(await line('normandy')).toBe('Может восстать за нас: 10 % за ход');
  });

  it('names the nation of a region that may rebel for another country', async () => {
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
      nations: { ...start.nations, normandy: { DEU: 5, FRA: 4 } },
    });
    await loadTestWorld();
    const fixture = TestBed.createComponent(RegionPanel);
    const element = fixture.nativeElement as HTMLElement;
    const line = () => element.querySelector('.rebels')?.textContent.replace(/\s+/g, ' ').trim();
    TestBed.inject(SelectionStore).pick('normandy');
    await fixture.whenStable();

    expect(line()).toBe('The Germans may rebel: 10% a turn');

    TestBed.inject(Preferences).setLanguage('ru');
    TestBed.inject(TranslocoService).setActiveLang('ru');
    await fixture.whenStable();
    expect(line()).toBe('Могут восстать немцы: 10 % за ход');
  });

  it('shows the nations of a region, largest first, in either language', async () => {
    TestBed.configureTestingModule({
      imports: [RegionPanel, TEST_TRANSLOCO],
      providers: TEST_DEVICE,
    });
    const start = newGame(TEST_WORLD, 'FRA', TEST_SEED);
    TestBed.inject(MemoryGameStorage).saved = toSave({
      ...start,
      nations: { ...start.nations, normandy: { FRA: 6.2, DEU: 3.8 } },
    });
    await loadTestWorld();
    const fixture = TestBed.createComponent(RegionPanel);
    const element = fixture.nativeElement as HTMLElement;
    const nations = () =>
      element.querySelector('.nations')?.textContent.replace(/\s+/g, ' ').trim();
    TestBed.inject(SelectionStore).pick('normandy');
    await fixture.whenStable();

    expect(nations()).toBe('Nations: French 62% · Germans 38%');

    TestBed.inject(Preferences).setLanguage('ru');
    TestBed.inject(TranslocoService).setActiveLang('ru');
    await fixture.whenStable();
    expect(nations()).toBe('Нации: французы 62 % · немцы 38 %');

    TestBed.inject(SelectionStore).pick('tyrol');
    await fixture.whenStable();
    expect(nations()).toBe('Нации: австрийцы 100 %');
  });

  it("counts own land among a defender's factors by the region's largest nation", async () => {
    TestBed.configureTestingModule({
      imports: [RegionPanel, TEST_TRANSLOCO],
      providers: TEST_DEVICE,
    });
    const start = newGame(TEST_WORLD, 'FRA', TEST_SEED);
    TestBed.inject(MemoryGameStorage).saved = toSave({
      ...start,
      ownership: { ...start.ownership, tyrol: 'DEU' },
      nations: {
        ...start.nations,
        normandy: { FRA: 4, DEU: 5 },
        tyrol: { AUT: 4, DEU: 5 },
      },
    });
    await loadTestWorld();
    const fixture = TestBed.createComponent(RegionPanel);
    const strength = async (region: string) => {
      TestBed.inject(SelectionStore).pick(region);
      await fixture.whenStable();
      const element = fixture.nativeElement as HTMLElement;
      return element.querySelector('.strength')?.textContent.replace(/\s+/g, ' ').trim();
    };

    expect(await strength('normandy')).toBe("A defender's strength: 1.5");
    expect(await strength('tyrol')).toBe(
      "A defender's strength: 1.88 · no fort ×1.5 · own land ×1.25",
    );
  });

  it('names the three largest nations and gathers the rest as one share', () => {
    const percent = new Intl.NumberFormat('en', { style: 'percent' });
    const shares = [
      { nation: 'FRA', share: 0.5 },
      { nation: 'DEU', share: 0.3 },
      { nation: 'AUT', share: 0.12 },
      { nation: 'CHE', share: 0.05 },
      { nation: 'ITA', share: 0.03 },
    ];

    expect(nationsLine(shares, (id) => id.toLowerCase(), percent)).toEqual([
      { name: 'fra', share: '50%' },
      { name: 'deu', share: '30%' },
      { name: 'aut', share: '12%' },
      { share: '8%' },
    ]);
    expect(nationsLine(shares.slice(0, 3), (id) => id, percent)).toHaveLength(3);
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
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('.partisans')?.textContent.trim(),
    ).toBe('Partisans: 13,095 a turn · turns left: 3');
  });

  it("shows a defender's strength alone where motivation adds no factor", async () => {
    const { element } = await renderForts({ bavaria: 1 }, 'bavaria', { bavaria: 'FRA' });

    expect(element.querySelector('.strength')?.textContent.trim()).toBe("A defender's strength: 2");
  });

  it("counts the reputation of the region's holder in a defender's strength", async () => {
    const { element } = await renderWars([], [], { DEU: -40 });

    expect(element.querySelector('.strength')?.textContent.replace(/\s+/g, ' ').trim()).toBe(
      "A defender's strength: 1.5 · no fort ×1.5 · own land ×1.25 · reputation ×0.8",
    );
  });

  it("offers the next fort level of a region of the player's, orders it, and cancels it with its ✕", async () => {
    const { fixture, element } = await renderForts({}, 'brittany');
    const game = TestBed.inject(GameStore);
    const next = () => element.querySelector('.next-fort')?.textContent.trim();

    expect(next()).toBe(`Level 1 for ${grouped('en', 1_000_000)} · a defender's strength: 2.5`);
    expect(button(element, en.panel.fortify)?.disabled).toBe(false);

    button(element, en.panel.fortify)?.click();
    await fixture.whenStable();
    expect(game.state()?.fortifying).toEqual(['brittany']);
    expect(element.querySelector('.fortifying')?.textContent).toContain('Fortifying to level 1');
    expect(next()).toBeUndefined();
    expect(button(element, en.panel.fortify)).toBeUndefined();

    button(element, en.panel.cancelFortify)?.click();
    await fixture.whenStable();
    expect(game.state()?.fortifying).toEqual([]);
    expect(element.querySelector('.fortifying')).toBeNull();
    expect(next()).toBeDefined();
  });

  it('disables Fortify while the free treasury does not pay for the next level', async () => {
    const { fixture, element } = await renderForts({}, 'normandy');

    // Brittany's recruitment takes the whole treasury.
    TestBed.inject(GameStore).recruit('brittany', 6_432);
    await fixture.whenStable();

    expect(button(element, en.panel.fortify)?.disabled).toBe(true);
  });

  it('offers no fort beyond the third level, nor in a foreign region', async () => {
    const { fixture, element } = await renderForts({ normandy: 3 }, 'normandy');

    expect(element.querySelector('.next-fort')).toBeNull();
    expect(button(element, en.panel.fortify)).toBeUndefined();

    TestBed.inject(SelectionStore).pick('bavaria');
    await fixture.whenStable();
    expect(button(element, en.panel.fortify)).toBeUndefined();
  });

  it('marks a country at war with the player, with the turns to peace', async () => {
    const fixture = await render();
    const element = fixture.nativeElement as HTMLElement;
    const text = (selector: string) => element.querySelector(selector)?.textContent.trim();
    const game = TestBed.inject(GameStore);
    const selection = TestBed.inject(SelectionStore);
    selection.pick('bavaria');
    await fixture.whenStable();
    expect(element.querySelector('.war')).toBeNull();
    expect(element.querySelector('.peace')).toBeNull();

    game.order({ from: 'normandy', to: 'bavaria', size: 13_200 });
    game.endTurn();
    await fixture.whenStable();

    expect(text('.war')).toBe(en.panel.atWar);
    expect(text('.peace')).toBe('Turns to peace: 2');

    TestBed.inject(Preferences).setLanguage('ru');
    TestBed.inject(TranslocoService).setActiveLang('ru');
    await fixture.whenStable();
    expect(text('.war')).toBe('Война');
    expect(text('.peace')).toBe('Ходов до мира: 2');
  });

  it('lists the wars of a foreign country with other countries, in the chosen language', async () => {
    const { element, fixture } = await renderWars([
      { sides: ['AUT', 'DEU'], calmSince: 2 },
      { sides: ['DEU', 'FRA'], calmSince: 2 },
    ]);
    const text = (selector: string) => element.querySelector(selector)?.textContent.trim();

    expect(text('.war')).toBe(en.panel.atWar);
    expect(text('.wars')).toBe('Wars: Austria');

    TestBed.inject(Preferences).setLanguage('ru');
    TestBed.inject(TranslocoService).setActiveLang('ru');
    await fixture.whenStable();
    expect(text('.wars')).toBe('Войны: Австрия');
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
    [-100, 'hostile (−100)', 'враждебные (−100)'],
    [-50, 'hostile (−50)', 'враждебные (−50)'],
    [-49, 'strained (−49)', 'натянутые (−49)'],
    [-10, 'strained (−10)', 'натянутые (−10)'],
    [-9, 'neutral (−9)', 'нейтральные (−9)'],
    [9, 'neutral (+9)', 'нейтральные (+9)'],
    [10, 'warm (+10)', 'тёплые (+10)'],
    [49, 'warm (+49)', 'тёплые (+49)'],
    [50, 'friendly (+50)', 'дружественные (+50)'],
    [100, 'friendly (+100)', 'дружественные (+100)'],
  ])(
    "tells a foreign country's relations of %i with the player in a word and the number, in the chosen language",
    async (value, english, russian) => {
      const { element, fixture } = await renderWars([], [{ sides: ['DEU', 'FRA'], value }]);
      const relations = () => element.querySelector('.relations')?.textContent.trim();

      expect(relations()).toBe(`Relations: ${english}`);

      TestBed.inject(Preferences).setLanguage('ru');
      TestBed.inject(TranslocoService).setActiveLang('ru');
      await fixture.whenStable();
      expect(relations()).toBe(`Отношения: ${russian}`);
    },
  );

  it('tells neutral relations of 0 for a country nothing has moved them with', async () => {
    const { element } = await renderWars([], [{ sides: ['AUT', 'DEU'], value: -45 }]);

    expect(element.querySelector('.relations')?.textContent.trim()).toBe('Relations: neutral (0)');
  });

  it('tells the relations of a country at war with the player, under the turns to peace', async () => {
    const { element } = await renderWars(
      [{ sides: ['DEU', 'FRA'], calmSince: 2 }],
      [{ sides: ['DEU', 'FRA'], value: -45 }],
    );

    expect(element.querySelector('.war')?.textContent.trim()).toBe(en.panel.atWar);
    expect(element.querySelector('.peace + .relations')?.textContent.trim()).toBe(
      'Relations: strained (−45)',
    );
  });

  it("tells no relations for a region of the player's", async () => {
    const { element, fixture } = await renderWars([], [{ sides: ['DEU', 'FRA'], value: -45 }]);

    TestBed.inject(SelectionStore).pick('brittany');
    await fixture.whenStable();

    expect(element.querySelector('.region')?.textContent).toBe('Brittany');
    expect(element.querySelector('.relations')).toBeNull();
  });

  it("tells a foreign country's reputation under its relations, in the chosen language", async () => {
    const { element, fixture } = await renderWars([], [], { DEU: -40, FRA: -12 });
    const reputation = () => element.querySelector('.relations + .reputation')?.textContent.trim();

    expect(reputation()).toBe("Reputation: −40 · soldiers' strength ×0.8");

    TestBed.inject(Preferences).setLanguage('ru');
    TestBed.inject(TranslocoService).setActiveLang('ru');
    await fixture.whenStable();
    expect(reputation()).toBe('Репутация: −40 · сила солдат ×0,8');
  });

  it("tells the player's own reputation on a region of theirs", async () => {
    const { element, fixture } = await renderWars([], [], { DEU: -40, FRA: -12 });

    TestBed.inject(SelectionStore).pick('brittany');
    await fixture.whenStable();

    expect(element.querySelector('.reputation')?.textContent.trim()).toBe(
      "Reputation: −12 · soldiers' strength ×0.94",
    );
  });

  it('tells no reputation while it is clean', async () => {
    const { element, fixture } = await renderWars([], [], { FRA: -12 });
    expect(element.querySelector('.region')?.textContent).toBe('Bavaria');
    expect(element.querySelector('.reputation')).toBeNull();

    TestBed.inject(SelectionStore).pick('tyrol');
    await fixture.whenStable();
    expect(element.querySelector('.region')?.textContent).toBe('Tyrol');
    expect(element.querySelector('.reputation')).toBeNull();
  });

  it('offers peace in place of the turns to peace once the country agrees', async () => {
    const { element, makePeace } = await renderPeace();

    expect(element.querySelector('.war')?.textContent.trim()).toBe(en.panel.atWar);
    expect(element.querySelector('.peace')).toBeNull();
    expect(makePeace()?.textContent.trim()).toBe(en.panel.makePeace);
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
