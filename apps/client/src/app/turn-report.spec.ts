import { TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';
import { newGame, toSave } from '@strategist/core';
import type { Battle, GameState, RebelBattle } from '@strategist/core';
import { describe, expect, it } from 'vitest';

import { GameStore } from './game';
import type { Report } from './game';
import { ICONS } from './icons';
import { MoveStore } from './move';
import { Preferences } from './preferences';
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
import { TurnReport } from './turn-report';

/**
 * An attack of France on Bavaria that Germany repels, both sides at a strength of 1, unless
 * `changes` say otherwise.
 */
const battle = (changes: Partial<Battle>): Battle => ({
  region: 'bavaria',
  attacker: 'FRA',
  defender: 'DEU',
  attackers: 1,
  defenders: 1,
  attackersLeft: 0,
  defendersLeft: 1,
  captured: false,
  fort: 0,
  attackerStrength: 1,
  defenderStrength: 1,
  attackerTraining: 0,
  defenderTraining: 0,
  ...changes,
});

/** An attack of Germany on Normandy that France repels, unless `changes` say otherwise. */
const defence = (changes: Partial<Battle>): Battle =>
  battle({ region: 'normandy', attacker: 'DEU', defender: 'FRA', ...changes });

const flagOf = (country: string) => `data/scenarios/europe-modern/flags/${country}.svg`;

/**
 * Shows the player of France `report`, its parts not given empty, or no report at all, in a game
 * whose garrisons are the test world's but for those of `army`, and otherwise its start but for
 * `changes`, and counts the times the report
 * asks to close.
 */
async function render(
  report?: Partial<Report>,
  army?: Readonly<Record<string, number>>,
  changes: Partial<GameState> = {},
) {
  TestBed.configureTestingModule({ imports: [TurnReport, TEST_TRANSLOCO], providers: TEST_DEVICE });
  if (army) {
    const fresh = newGame(TEST_WORLD, 'FRA', TEST_SEED);
    TestBed.inject(MemoryGameStorage).saved = toSave({
      ...fresh,
      army: { ...fresh.army, ...army },
      ...changes,
    });
    await loadTestWorld();
  } else {
    await playTestGame();
  }
  const fixture = TestBed.createComponent(TurnReport);
  fixture.componentRef.setInput(
    'report',
    report && {
      battles: [],
      risings: [],
      rebelBattles: [],
      brokenOff: [],
      closed: [],
      offered: [],
      answers: [],
      shifts: [],
      rebellions: [],
      declarations: [],
      warnings: [],
      destroyed: [],
      peace: [],
      deserters: 0,
      cuts: [],
      ...report,
    },
  );
  let closed = 0;
  fixture.componentInstance.closed.subscribe(() => closed++);
  await fixture.whenStable();
  const element = fixture.nativeElement as HTMLElement;
  /** The words of each element found, a space between those of its parts. */
  const texts = (selector: string) =>
    [...element.querySelectorAll(selector)].map((found) => {
      const walker = document.createTreeWalker(found, NodeFilter.SHOW_TEXT);
      const words: string[] = [];
      while (walker.nextNode()) words.push(walker.currentNode.textContent ?? '');
      return words
        .join(' ')
        .replace(/[ \n]+/g, ' ')
        .trim();
    });
  return {
    fixture,
    element,
    closed: () => closed,
    texts,
    /** The sentences a screen reader is told, in the order of the rows. */
    sentences: () => texts('.unseen'),
    flags: (selector: string) =>
      [...element.querySelectorAll(`${selector} img`)].map((flag) => flag.getAttribute('src')),
    marks: (selector: string) =>
      [...element.querySelectorAll(`${selector} path`)].map((path) => path.getAttribute('d')),
    speakRussian: async () => {
      TestBed.inject(Preferences).setLanguage('ru');
      TestBed.inject(TranslocoService).setActiveLang('ru');
      await fixture.whenStable();
    },
  };
}

const grouped = (language: string, soldiers: number) =>
  new Intl.NumberFormat(language).format(soldiers);

describe('TurnReport', () => {
  it('tells after the wars on the player those their spies warn of, with the chance a turn', async () => {
    const { sentences, texts, flags, marks, speakRussian } = await render({
      declarations: [{ country: 'AUT', enemy: 'FRA' }],
      warnings: [{ country: 'DEU', chance: 0.0349 }],
    });

    expect(sentences()).toEqual([
      'Austria declares war',
      'Germany may declare war on us: 3% a turn',
    ]);
    expect(texts('.warning .row')).toEqual(['Germany may attack: 3% a turn']);
    expect(flags('.warning')).toEqual([flagOf('DEU')]);
    expect(marks('.warning')).toEqual([ICONS.espionage.path]);

    await speakRussian();
    expect(sentences().at(-1)).toBe('Германия: может объявить нам войну, 3\u00a0% за ход');
    expect(texts('.warning .row')).toEqual(['Германия может напасть: 3\u00a0% за ход']);
  });

  it('tells the deserters first, then the wars on the player, the battles, and last the wars, the peace and the countries destroyed elsewhere', async () => {
    const { element, sentences, speakRussian } = await render(
      {
        battles: [battle({ captured: true, attackersLeft: 1, defendersLeft: 0 })],
        declarations: [
          { country: 'DEU', enemy: 'AUT' },
          { country: 'AUT', enemy: 'FRA' },
        ],
        destroyed: ['DEU'],
        peace: [['AUT', 'DEU']],
        deserters: 2_000,
      },
      { bavaria: 1 },
    );

    expect(element.querySelector('h2')?.textContent).toBe('Turn report');
    expect(sentences()).toEqual([
      `Unpaid soldiers deserted: ${grouped('en', 2_000)}`,
      'Austria declares war',
      'Bavaria captured',
      'Army: 1',
      'Ours: 1 · enemy: 1 · survived: 1',
      'War: Germany – Austria',
      'Peace: Austria – Germany',
      'Germany is destroyed',
    ]);

    await speakRussian();
    expect(element.querySelector('h2')?.textContent).toBe('Итоги хода');
    expect(sentences()).toEqual([
      `Дезертировали без жалованья: ${grouped('ru', 2_000)}`,
      'Австрия: мы объявляем вам войну',
      'Регион Бавария захвачен',
      'Гарнизон: 1',
      'Наши: 1 · противник: 1 · уцелело: 1',
      'Война: Германия — Австрия',
      'Мир: Австрия — Германия',
      'Страна уничтожена: Германия',
    ]);
  });

  it('keeps what it draws from a screen reader, which is told the sentences', async () => {
    const { element } = await render({
      battles: [battle({})],
      declarations: [
        { country: 'DEU', enemy: 'AUT' },
        { country: 'AUT', enemy: 'FRA' },
      ],
      destroyed: ['DEU'],
      peace: [['AUT', 'DEU']],
      deserters: 2_000,
    });

    const rows = [...element.querySelectorAll('li')];
    expect(rows).toHaveLength(6);
    for (const row of rows) {
      // The button that shows a region holds its sentence and what is drawn of it.
      const drawn = [...row.querySelectorAll(':scope > *, :scope > button > *')].filter(
        (child) => !child.matches('.unseen, button'),
      );
      expect(drawn.length).toBeGreaterThan(0);
      expect(drawn.every((child) => child.getAttribute('aria-hidden') === 'true')).toBe(true);
    }
  });

  it('shows the deserters as a word, a mark and the number lost', async () => {
    const { texts, marks, speakRussian } = await render({ deserters: 2_000 });

    expect(texts('.deserters > [aria-hidden]')).toEqual([`Deserters −${grouped('en', 2_000)}`]);
    expect(marks('.deserters')).toEqual([ICONS.deserters.path]);

    await speakRussian();
    expect(texts('.deserters > [aria-hidden]')).toEqual([`Дезертиры −${grouped('ru', 2_000)}`]);
  });

  it('shows the shares of the budget the treasury could not pay for as they were and are', async () => {
    const { sentences, texts, marks, speakRussian } = await render({
      cuts: [
        { line: 'welfare', from: 40, to: 0 },
        { line: 'training', from: 30, to: 25 },
      ],
      deserters: 2_000,
    });

    expect(sentences()).toEqual([
      'The treasury ran out. Welfare: 40% → 0% of the budget',
      'The treasury ran out. Army training: 30% → 25% of the budget',
      `Unpaid soldiers deserted: ${grouped('en', 2_000)}`,
    ]);
    expect(texts('.cut > [aria-hidden]')).toEqual(['Welfare 40% → 0%', 'Army training 30% → 25%']);
    expect(marks('.cut')).toEqual([ICONS.welfare.path, ICONS.army.path]);

    await speakRussian();
    expect(texts('.cut > [aria-hidden]')[0]).toMatch(/^Благосостояние 40\s% → 0\s%$/);
  });

  it("shows a war on the player with the country's flag and name", async () => {
    const { texts, flags, marks, speakRussian } = await render({
      declarations: [
        { country: 'AUT', enemy: 'FRA' },
        { country: 'DEU', enemy: 'FRA' },
      ],
    });

    expect(texts('.declared > [aria-hidden]')).toEqual([
      'Austria war on you',
      'Germany war on you',
    ]);
    expect(flags('.declared')).toEqual([flagOf('AUT'), flagOf('DEU')]);
    expect(marks('.declared')).toEqual([ICONS.war.path, ICONS.war.path]);

    await speakRussian();
    expect(texts('.declared > [aria-hidden]')).toEqual([
      'Австрия война с вами',
      'Германия война с вами',
    ]);
  });

  it('heads each region with what its battle came to and the garrison the turn left there, none after a defeat', async () => {
    const { element, texts, marks, sentences, speakRussian } = await render(
      {
        battles: [
          battle({ attackers: 13_200, defenders: 100, attackersLeft: 13_000, captured: true }),
          battle({ region: 'tyrol', defender: 'AUT', attackers: 100, defenders: 30_000 }),
          defence({
            attackers: 30_000,
            defenders: 10_000,
            attackersLeft: 10_000,
            defendersLeft: 0,
            captured: true,
          }),
          defence({ region: 'brittany', attackers: 20_000, defenders: 10_448, defendersLeft: 448 }),
        ],
      },
      { bavaria: 13_000, brittany: 448 },
    );
    const outcomes = () =>
      [...element.querySelectorAll('.region')].map((region) => region.getAttribute('data-outcome'));

    expect(outcomes()).toEqual(['captured', 'repelled', 'lost', 'held']);
    expect(texts('.where')).toEqual([
      `Bavaria ${grouped('en', 13_000)}`,
      'Tyrol 0',
      'Normandy 0',
      'Brittany 448',
    ]);
    expect(marks('.where')).toEqual(
      [ICONS.captured, ICONS.repelled, ICONS.lost, ICONS.held].flatMap(({ path }) => [
        path,
        ICONS.army.path,
      ]),
    );
    const sides = (labels: readonly string[], language: string, ...counts: number[]) =>
      labels
        .map((label, index) => `${label}: ${grouped(language, counts[index] ?? 0)}`)
        .join(' · ');
    const en = ['Ours', 'enemy', 'survived'];
    expect(sentences()).toEqual([
      'Bavaria captured',
      `Army: ${grouped('en', 13_000)}`,
      sides(en, 'en', 13_200, 100, 13_000),
      'Attack on Tyrol repelled',
      sides(en, 'en', 100, 30_000, 0),
      'Normandy lost to Germany',
      sides(en, 'en', 10_000, 30_000, 0),
      'Brittany held against Germany',
      'Army: 448',
      sides(en, 'en', 10_448, 20_000, 448),
    ]);

    await speakRussian();
    const ru = ['Наши', 'противник', 'уцелело'];
    expect(sentences()).toEqual([
      'Регион Бавария захвачен',
      `Гарнизон: ${grouped('ru', 13_000)}`,
      sides(ru, 'ru', 13_200, 100, 13_000),
      'Атака на регион Тироль отбита',
      sides(ru, 'ru', 100, 30_000, 0),
      'Регион Нормандия потерян, противник: Германия',
      sides(ru, 'ru', 10_000, 30_000, 0),
      'Регион Бретань удержан, противник: Германия',
      'Гарнизон: 448',
      sides(ru, 'ru', 10_448, 20_000, 448),
    ]);
    expect(texts('.where')[0]).toBe(`Бавария ${grouped('ru', 13_000)}`);
  });

  it('gathers the battles for a region under one head, which tells what the last came to', async () => {
    const { element, texts } = await render(
      {
        battles: [
          // An attack repelled, then the region taken.
          battle({ attackers: 4_000, defenders: 3_000, defendersLeft: 1_000 }),
          defence({ attackers: 7_600, defenders: 9_000, defendersLeft: 5_200 }),
          battle({ attackers: 10_000, defenders: 1_000, attackersLeft: 8_000, captured: true }),
          // A region held, then lost.
          defence({
            attackers: 12_000,
            defenders: 5_200,
            attackersLeft: 1_600,
            defendersLeft: 0,
            captured: true,
          }),
          // A region lost, then taken back.
          defence({
            region: 'brittany',
            attackers: 9_000,
            defenders: 1_000,
            attackersLeft: 7_000,
            defendersLeft: 0,
            captured: true,
          }),
          battle({
            region: 'brittany',
            attackers: 20_000,
            defenders: 7_000,
            attackersLeft: 6_000,
            captured: true,
          }),
          // A region taken, then lost again.
          battle({
            region: 'tyrol',
            defender: 'AUT',
            attackers: 9_000,
            defenders: 1_000,
            attackersLeft: 7_000,
            captured: true,
          }),
          battle({
            region: 'tyrol',
            attacker: 'AUT',
            defender: 'FRA',
            attackers: 15_000,
            defenders: 7_000,
            attackersLeft: 1_000,
            defendersLeft: 0,
            captured: true,
          }),
        ],
      },
      { bavaria: 8_000, brittany: 6_000, tyrol: 1_000 },
    );
    const regions = [...element.querySelectorAll('.region')];

    expect(regions.map((region) => region.getAttribute('data-outcome'))).toEqual([
      'captured',
      'lost',
      'held',
      'repelled',
    ]);
    expect(regions.map((region) => region.querySelectorAll('.fight').length)).toEqual([2, 2, 2, 2]);
    expect(texts('.where')).toEqual([
      `Bavaria ${grouped('en', 8_000)}`,
      'Normandy 0',
      `Brittany ${grouped('en', 6_000)}`,
      'Tyrol 0',
    ]);
    // The battles of a region, in the order fought.
    expect(texts('.region:first-child .ours')).toEqual(
      [4_000, 10_000].map((soldiers) => grouped('en', soldiers)),
    );
  });

  it("tells a rising against the player's garrison under its region, the partisans marked on their side", async () => {
    const { element, sentences, flags, speakRussian } = await render(
      {
        battles: [
          battle({ attackers: 13_200, defenders: 100, attackersLeft: 13_000, captured: true }),
        ],
        risings: [
          battle({
            attacker: 'DEU',
            defender: 'FRA',
            attackers: 13_100,
            defenders: 13_000,
            defendersLeft: 4_267,
            defenderStrength: 1.5,
          }),
          defence({
            attackers: 3_300,
            defenders: 1_000,
            attackersLeft: 1_800,
            defendersLeft: 0,
            captured: true,
            defenderStrength: 1.5,
          }),
        ],
      },
      { bavaria: 4_267, normandy: 0 },
    );
    const regions = [...element.querySelectorAll('.region')];
    const mark = (side: string) =>
      [...element.querySelectorAll(`.${side} .partisans-mark path`)].map((path) =>
        path.getAttribute('d'),
      );

    expect(regions.map((region) => region.getAttribute('data-outcome'))).toEqual([
      'captured',
      'lost',
    ]);
    expect(regions.map((region) => region.querySelectorAll('.fight').length)).toEqual([2, 1]);
    expect(mark('foes')).toEqual([ICONS.partisans.path, ICONS.partisans.path]);
    expect(mark('ours')).toEqual([]);
    expect(flags('.fight')).toEqual([
      flagOf('FRA'),
      flagOf('DEU'),
      flagOf('FRA'),
      flagOf('DEU'),
      flagOf('FRA'),
      flagOf('DEU'),
    ]);
    expect(sentences()).toEqual([
      'Bavaria captured',
      `Army: ${grouped('en', 4_267)}`,
      `Ours: ${grouped('en', 13_200)} · enemy: 100 · survived: ${grouped('en', 13_000)}`,
      `Ours: ${grouped('en', 13_000)} ×1.5 · partisans: ${grouped('en', 13_100)} · survived: ${grouped('en', 4_267)}`,
      'Normandy lost to Germany',
      `Ours: ${grouped('en', 1_000)} ×1.5 · partisans: ${grouped('en', 3_300)} · survived: 0`,
    ]);

    await speakRussian();
    expect(sentences()[3]).toBe(
      `Наши: ${grouped('ru', 13_000)} ×1,5 · партизаны: ${grouped('ru', 13_100)} · уцелело: ${grouped('ru', 4_267)}`,
    );
  });

  it('heads a region of the player its partisans took back as returned', async () => {
    const { element, texts, marks, sentences, speakRussian } = await render(
      {
        risings: [
          defence({
            region: 'brittany',
            attacker: 'FRA',
            defender: 'DEU',
            attackers: 3_400,
            defenders: 1_000,
            attackersLeft: 1_900,
            defendersLeft: 0,
            captured: true,
            fort: 1,
            defenderStrength: 1.5,
          }),
        ],
      },
      { brittany: 1_900 },
    );
    const towers = (selector: string) => element.querySelectorAll(`${selector} .fort-mark`).length;

    expect(element.querySelector('.region')?.getAttribute('data-outcome')).toBe('returned');
    expect(marks('.where')).toEqual([ICONS.partisans.path, ICONS.army.path]);
    expect(element.querySelectorAll('.ours .partisans-mark').length).toBe(1);
    expect([towers('.ours'), towers('.foes')]).toEqual([0, 1]);
    expect(texts('.where')).toEqual([`Brittany ${grouped('en', 1_900)}`]);
    expect(sentences()).toEqual([
      'Partisans returned Brittany',
      `Army: ${grouped('en', 1_900)}`,
      `Our partisans: ${grouped('en', 3_400)} · enemy: ${grouped('en', 1_000)} ×1.5 · fort 1 · survived: ${grouped('en', 1_900)}`,
    ]);

    await speakRussian();
    expect(sentences().slice(0, 1)).toEqual(['Партизаны вернули регион Бретань']);
    expect(sentences()[2]).toBe(
      `Наши партизаны: ${grouped('ru', 3_400)} · противник: ${grouped('ru', 1_000)} ×1,5 · укрепление: 1 · уцелело: ${grouped('ru', 1_900)}`,
    );
  });

  it("heads a region its partisans won that was not the player's as the turn or the game began as joined", async () => {
    const { element, marks, sentences, speakRussian } = await render(
      {
        risings: [
          battle({
            attackers: 3_000,
            defenders: 1_000,
            attackersLeft: 2_000,
            defendersLeft: 0,
            captured: true,
          }),
        ],
      },
      { bavaria: 2_000 },
    );

    expect(element.querySelector('.region')?.getAttribute('data-outcome')).toBe('joined');
    expect(marks('.where')[0]).toBe(ICONS.partisans.path);
    expect(sentences()[0]).toBe('Partisans won Bavaria for us');

    await speakRussian();
    expect(sentences()[0]).toBe('Партизаны присоединили регион Бавария');
  });

  it('heads a region of the player lost in a battle and taken back by its partisans in the same turn as returned', async () => {
    const { element } = await render(
      {
        battles: [
          defence({
            attackers: 30_000,
            defenders: 10_000,
            attackersLeft: 15_000,
            defendersLeft: 0,
            captured: true,
          }),
        ],
        risings: [
          defence({
            attacker: 'FRA',
            defender: 'DEU',
            attackers: 3_300,
            defenders: 1_000,
            attackersLeft: 1_800,
            defendersLeft: 0,
            captured: true,
            defenderStrength: 1.5,
          }),
        ],
      },
      { normandy: 1_800 },
    );

    expect(element.querySelector('.region')?.getAttribute('data-outcome')).toBe('returned');
  });

  it('tells the garrison of a region as the game holds it, whatever its last battle left', async () => {
    const { texts, sentences } = await render(
      {
        battles: [
          // A second detachment of 5,000 walked into Bavaria once it was taken.
          battle({ attackers: 13_200, defenders: 3_600, attackersLeft: 6_000, captured: true }),
          // Half the garrison marched out of Normandy once it was held.
          defence({ attackers: 4_000, defenders: 10_000, defendersLeft: 8_000 }),
        ],
      },
      { bavaria: 11_000, normandy: 4_000 },
    );

    expect(texts('.where')).toEqual([
      `Bavaria ${grouped('en', 11_000)}`,
      `Normandy ${grouped('en', 4_000)}`,
    ]);
    expect(sentences()).toEqual([
      'Bavaria captured',
      `Army: ${grouped('en', 11_000)}`,
      `Ours: ${grouped('en', 13_200)} · enemy: ${grouped('en', 3_600)} · survived: ${grouped('en', 6_000)}`,
      'Normandy held against Germany',
      `Army: ${grouped('en', 4_000)}`,
      `Ours: ${grouped('en', 10_000)} · enemy: ${grouped('en', 4_000)} · survived: ${grouped('en', 8_000)}`,
    ]);
  });

  it("draws each battle as a bar between the flags of its sides, each part as wide as its soldiers and the winner's filled", async () => {
    const { element, texts, flags } = await render({
      battles: [
        battle({ attackers: 4_000, defenders: 3_000, defendersLeft: 1_000 }),
        defence({ attackers: 7_600, defenders: 9_000, defendersLeft: 5_200 }),
      ],
    });
    const parts = (selector: string) =>
      [...element.querySelectorAll<HTMLElement>(selector)].map((part) => ({
        wide: part.style.flexGrow,
        beaten: part.classList.contains('beaten'),
      }));

    expect(flags('.fight')).toEqual([flagOf('FRA'), flagOf('DEU'), flagOf('FRA'), flagOf('DEU')]);
    expect(texts('.fight')).toEqual([
      `${grouped('en', 4_000)} ${grouped('en', 3_000)}`,
      `${grouped('en', 9_000)} ${grouped('en', 7_600)}`,
    ]);
    expect(parts('.ours')).toEqual([
      { wide: '4000', beaten: true },
      { wide: '9000', beaten: false },
    ]);
    expect(parts('.foes')).toEqual([
      { wide: '3000', beaten: false },
      { wide: '7600', beaten: true },
    ]);
  });

  it('names the fort that stood in the sentence of a battle, and marks it on the side it defended', async () => {
    const { element, texts, sentences } = await render({
      battles: [
        battle({ attackers: 4_000, defenders: 3_000, defendersLeft: 1_000, fort: 2 }),
        defence({ attackers: 7_600, defenders: 9_000, defendersLeft: 6_467, fort: 1 }),
      ],
    });
    const towers = (selector: string) => element.querySelectorAll(`${selector} .fort-mark`).length;

    expect(sentences()).toContain(
      `Ours: ${grouped('en', 4_000)} · enemy: ${grouped('en', 3_000)} · fort 2 · survived: 0`,
    );
    expect(sentences()).toContain(
      `Ours: ${grouped('en', 9_000)} · enemy: ${grouped('en', 7_600)} · fort 1 · survived: ${grouped('en', 6_467)}`,
    );
    expect([towers('.ours'), towers('.foes')]).toEqual([1, 1]);
    expect(texts('.fight')).toEqual([
      `${grouped('en', 4_000)} 2 ${grouped('en', 3_000)}`,
      `${grouped('en', 9_000)} 1 ${grouped('en', 7_600)}`,
    ]);
  });

  it('tells the training of both armies, and of the garrison alone against people in arms', async () => {
    const { texts, speakRussian } = await render({
      battles: [
        battle({ attackerTraining: 45.4, defenderTraining: 12 }),
        defence({ attackerTraining: 30, defenderTraining: 0 }),
        battle({ region: 'tyrol', defender: 'AUT' }),
      ],
      rebelBattles: [
        { ...battle({ region: 'bavaria', defenderTraining: 20 }), wentOver: 0, returned: false },
      ],
      risings: [defence({ region: 'brittany', defenderTraining: 45.4 })],
    });

    expect(texts('.training').sort()).toEqual([
      'Our training: 45',
      'Their training: 20',
      'Training: ours 0, theirs 30',
      'Training: ours 45, theirs 12',
    ]);
    await speakRussian();
    expect(texts('.training')).toContain('Выучка: наша 45, противника 12');
  });

  it('names the strength of each side other than 1 after its soldiers, in the sentence and the bar', async () => {
    const { texts, sentences, speakRussian } = await render({
      battles: [
        battle({
          attackers: 4_000,
          defenders: 3_000,
          defendersLeft: 1_000,
          attackerStrength: 0.95,
          defenderStrength: 1.875,
        }),
        defence({
          attackers: 7_600,
          defenders: 9_000,
          defendersLeft: 5_200,
          defenderStrength: 2.5,
        }),
      ],
    });

    expect(sentences()).toContain(
      `Ours: ${grouped('en', 4_000)} ×0.95 · enemy: ${grouped('en', 3_000)} ×1.88 · survived: 0`,
    );
    expect(sentences()).toContain(
      `Ours: ${grouped('en', 9_000)} ×2.5 · enemy: ${grouped('en', 7_600)} · survived: ${grouped('en', 5_200)}`,
    );
    expect(texts('.fight')).toEqual([
      `${grouped('en', 4_000)} ×0.95 ${grouped('en', 3_000)} ×1.88`,
      `${grouped('en', 9_000)} ×2.5 ${grouped('en', 7_600)}`,
    ]);

    await speakRussian();
    expect(sentences()).toContain(
      `Наши: ${grouped('ru', 4_000)} ×0,95 · противник: ${grouped('ru', 3_000)} ×1,88 · уцелело: 0`,
    );
  });

  it('shows the wars, the peace and the countries destroyed elsewhere as chips with names', async () => {
    const { texts, flags, marks, speakRussian } = await render({
      declarations: [{ country: 'DEU', enemy: 'AUT' }],
      destroyed: ['DEU'],
      peace: [['AUT', 'DEU']],
    });

    expect(texts('.chip > [aria-hidden]')).toEqual([
      'Germany Austria',
      'Austria Germany',
      'Germany',
    ]);
    expect(flags('.chip')).toEqual(['DEU', 'AUT', 'AUT', 'DEU', 'DEU'].map(flagOf));
    expect(marks('.chip')).toEqual([ICONS.war.path, ICONS.peace.path, ICONS.destroyed.path]);

    await speakRussian();
    expect(texts('.chip > [aria-hidden]')).toEqual([
      'Германия Австрия',
      'Австрия Германия',
      'Германия',
    ]);
  });

  it('shows each region near the player whose favourite changed as a chip, last', async () => {
    const { texts, flags, marks, sentences, speakRussian } = await render({
      destroyed: ['AUT'],
      shifts: [
        { region: 'normandy', country: 'DEU', previous: 'FRA' },
        { region: 'bavaria', country: 'FRA', previous: 'DEU' },
      ],
    });

    expect(sentences()).toEqual([
      'Austria is destroyed',
      'Normandy: now likes Germany best',
      'Bavaria: now likes France best',
    ]);
    expect(texts('.chip [aria-hidden]').slice(1)).toEqual(['Normandy Germany', 'Bavaria France']);
    expect(flags('.chip').slice(1)).toEqual(['DEU', 'FRA'].map(flagOf));
    expect(marks('.chip').slice(1)).toEqual([ICONS.culture.path, ICONS.culture.path]);

    await speakRussian();
    expect(sentences().slice(1)).toEqual([
      'Нормандия: любимая страна теперь Германия',
      'Бавария: любимая страна теперь Франция',
    ]);
    expect(texts('.chip [aria-hidden]').slice(1)).toEqual([
      'Нормандия Германия',
      'Бавария Франция',
    ]);
  });

  /** A rebellion of Bavaria for France that Germany loses, unless `changes` say otherwise. */
  const rebels = (changes: Partial<RebelBattle> = {}): RebelBattle => ({
    ...battle({
      attackers: 31_000,
      defenders: 9_000,
      attackersLeft: 17_500,
      defendersLeft: 0,
      captured: true,
      defenderStrength: 1.5,
    }),
    wentOver: 1_000,
    returned: false,
    ...changes,
  });
  const lost = { captured: false, attackersLeft: 0, defendersLeft: 500 };
  const ofNormandy = { region: 'normandy', attacker: 'DEU', defender: 'FRA' };

  it.each([
    ['held', { ...ofNormandy, ...lost }, 'Its rebellion was put down'],
    ['lost', ofNormandy, 'Has risen and left to join Germany'],
    ['givenBack', { ...ofNormandy, returned: true }, 'Has risen, but Germany gives it back to us'],
    ['crushed', lost, 'Its rebellion to join us was put down'],
  ])(
    'tells a rebellion %s in words, with the soldiers gone over',
    async (outcome, changes, words) => {
      const { element, texts } = await render({ rebelBattles: [rebels(changes)] });

      expect(element.querySelector('.region')?.getAttribute('data-outcome')).toBe(outcome);
      expect(texts('.outcome')).toEqual([`${words} Went over to the rebels: 1,000`]);
      expect(element.querySelector('app-give-back button')).toBeNull();
    },
  );

  it('tells the rebellions that ended without a battle, and why', async () => {
    const { texts, flags, speakRussian } = await render({
      brokenOff: [
        { region: 'bavaria', country: 'FRA', holder: 'AUT', orphaned: false },
        { region: 'normandy', country: 'DEU', holder: 'FRA', orphaned: true },
      ],
    });

    expect(texts('.broken')).toEqual([
      'Bavaria Its rebellion to join us is over: the region was captured and now belongs to Austria',
      'Normandy Its rebellion is over: Germany is destroyed',
    ]);
    expect(flags('.broken')).toEqual(['AUT', 'FRA'].map(flagOf));

    await speakRussian();
    expect(texts('.broken')).toEqual([
      'Бавария Восстание за нас прервано: регион захвачен, теперь его страна — Австрия',
      'Нормандия Восстание прервано: уничтожена страна Германия',
    ]);
  });

  it('tells a region its rebels won for the player, and gives it back from the report', async () => {
    stubDialogs();
    const start = newGame(TEST_WORLD, 'FRA', TEST_SEED);
    const { fixture, element, texts, sentences, marks, speakRussian } = await render(
      { rebelBattles: [rebels({ wentOver: 0 })] },
      { bavaria: 17_500 },
      {
        turn: 3,
        ownership: { ...start.ownership, bavaria: 'FRA', tyrol: 'DEU' },
        joined: { bavaria: 'DEU' },
      },
    );
    const button = () => element.querySelector<HTMLButtonElement>('app-give-back > button');

    expect(texts('.outcome')).toEqual(['Has risen and joined us']);
    expect(texts('.where')).toEqual([`Bavaria ${grouped('en', 17_500)}`]);
    expect(marks('.ours .partisans-mark')).toEqual([ICONS.partisans.path]);
    expect(sentences()).toEqual([
      'Bavaria',
      `Army: ${grouped('en', 17_500)}`,
      `Our rebels: ${grouped('en', 31_000)} · enemy: ${grouped('en', 9_000)} ×1.5 · survived: ${grouped('en', 17_500)}`,
    ]);

    button()?.click();
    element.querySelector<HTMLButtonElement>('app-give-back .confirm')?.click();
    await fixture.whenStable();
    expect(TestBed.inject(GameStore).state()?.ownership['bavaria']).toBe('DEU');
    expect(button()).toBeNull();
    expect(texts('.outcome')).toEqual(['Has risen to join us, and we gave it back to Germany']);
    await speakRussian();
    expect(texts('.outcome')).toEqual(['Регион восстал за нас, мы вернули его стране Германия']);
  });

  it('tells the treaties of open borders ended, answered and offered, and accepts one', async () => {
    stubDialogs();
    const { fixture, element, texts, marks, flags, speakRussian } = await render(
      {
        closed: ['AUT'],
        answers: [
          { country: 'DEU', agreed: true },
          { country: 'AUT', agreed: false },
        ],
        offered: ['DEU'],
      },
      {},
      { offered: ['DEU'] },
    );

    expect(texts('.treaty .row')).toEqual([
      'Austria closes its borders with us',
      'Germany opens its borders with us',
      'Austria refuses to open its borders',
      'Germany offers open borders',
    ]);
    expect(marks('.treaty .disk')).toEqual(
      [ICONS.closedBorders, ICONS.openBorders, ICONS.closedBorders, ICONS.openBorders].map(
        ({ path }) => path,
      ),
    );
    expect(flags('.treaty')).toHaveLength(4);

    element.querySelector<HTMLButtonElement>('app-open-borders > button')?.click();
    await fixture.whenStable();
    expect(TestBed.inject(GameStore).state()?.offers).toEqual(['DEU']);
    await speakRussian();
    expect(texts('.treaty .row').at(-1)).toBe('Германия предлагает открыть границы');
  });

  it("shows each rebellion for the player and in the player's regions under the region's holder, after the wars on the player", async () => {
    const { element, texts, flags, marks, speakRussian } = await render({
      declarations: [{ country: 'DEU', enemy: 'FRA' }],
      rebellions: [
        { region: 'bavaria', country: 'FRA', holder: 'DEU' },
        { region: 'normandy', country: 'DEU', holder: 'FRA' },
      ],
    });

    expect(texts('.rebellion')).toEqual([
      'Bavaria (Germany) Have risen to join us',
      'Normandy (France) Have risen to join Germany',
    ]);
    expect(element.querySelector('.mine > li')?.className).toBe('declared');
    expect(flags('.rebellion')).toEqual(['DEU', 'FRA', 'FRA', 'DEU'].map(flagOf));
    expect(marks('.rebellion')).toEqual([ICONS.partisans.path, ICONS.partisans.path]);
    expect(
      [...element.querySelectorAll('.rebellion')].map((row) => row.classList.contains('hoped')),
    ).toEqual([true, false]);

    await speakRussian();
    expect(texts('.rebellion')).toEqual([
      'Бавария (Германия) Восстали и хотят к нам',
      'Нормандия (Франция) Восстали за страну Германия',
    ]);
  });

  it('shows the deserters of a turn without battles', async () => {
    const { element, sentences } = await render({ deserters: 2_000 });

    expect(element.hidden).toBe(false);
    expect(sentences()).toEqual([`Unpaid soldiers deserted: ${grouped('en', 2_000)}`]);
    expect(element.querySelectorAll('ul')).toHaveLength(1);
  });

  it('shows a declaration of war on a turn without battles', async () => {
    const { element, sentences } = await render({
      declarations: [{ country: 'DEU', enemy: 'FRA' }],
    });

    expect(element.hidden).toBe(false);
    expect(sentences()).toEqual(['Germany declares war']);
  });

  it('closes on a tap on any region it names, ends a move in the making and shows the region on the map', async () => {
    const { fixture, element, closed, speakRussian } = await render({
      brokenOff: [{ region: 'tyrol', country: 'FRA', holder: 'AUT', orphaned: false }],
      rebellions: [{ region: 'normandy', country: 'DEU', holder: 'FRA' }],
      battles: [battle({})],
      shifts: [{ region: 'brittany', country: 'DEU', previous: 'FRA' }],
    });
    const selection = TestBed.inject(SelectionStore);
    const move = TestBed.inject(MoveStore);
    const buttons = [...element.querySelectorAll<HTMLButtonElement>('button.on-map')];

    expect(buttons.map(({ title }) => title)).toEqual([
      'Tyrol on the map',
      'Normandy on the map',
      'Bavaria on the map',
      'Brittany on the map',
    ]);
    const shown = buttons.map((button) => {
      move.start('brittany');
      button.click();
      expect(move.from()).toBeUndefined();
      return selection.regionShown();
    });
    expect(shown).toEqual(['tyrol', 'normandy', 'bavaria', 'brittany']);
    expect(closed()).toBe(4);

    await speakRussian();
    await fixture.whenStable();
    expect(buttons[2]?.title).toBe('Бавария на карте');
  });

  it('closes with its ✕, and with Escape while it holds the focus', async () => {
    const { element, closed } = await render({ battles: [battle({})] });
    const close = element.querySelector<HTMLButtonElement>('button.close');

    close?.click();
    close?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

    expect(closed()).toBe(2);
  });

  it('stays open for an Escape meant for something else', async () => {
    const { closed } = await render({ battles: [battle({})] });

    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

    expect(closed()).toBe(0);
  });

  it('stays hidden with nothing to report', async () => {
    const { element } = await render();

    expect(element.hidden).toBe(true);
  });
});
