import { TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';
import { newGame, toSave } from '@strategist/core';
import type { Battle, GameState, RebelBattle, TurnChanges } from '@strategist/core';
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
  goesOn: false,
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

/** `soldiers` as a row counts them. */
const compact = (language: string, soldiers: number) =>
  new Intl.NumberFormat(language, { notation: 'compact' }).format(soldiers);

/** A turn that changed nothing. */
const changes: TurnChanges = {
  treasury: { before: 1, after: 1, causes: { budget: 0, recruits: 0, forts: 0, joined: 0 } },
  population: {
    before: 1,
    after: 1,
    causes: { growth: 0, gained: 0, lost: 0, army: 0, rebels: 0 },
  },
  army: {
    before: 1,
    after: 1,
    causes: { recruited: 0, joined: 0, killed: 0, wentOver: 0, deserted: 0, disbanded: 0 },
  },
  levels: {
    welfare: { before: 1, after: 1 },
    culture: { before: 1, after: 1 },
    training: { before: 1, after: 1 },
  },
};

const flagOf = (country: string) => `data/scenarios/europe-modern/flags/${country}.svg`;

/**
 * Shows the player of France `report`, its parts not given empty, or no report at all, in a game
 * whose garrisons are the test world's but for those of `army`, and otherwise its start but for
 * `state`, and counts the times the report
 * asks to close.
 */
async function render(
  report?: Partial<Report>,
  army?: Readonly<Record<string, number>>,
  state: Partial<GameState> = {},
) {
  TestBed.configureTestingModule({ imports: [TurnReport, TEST_TRANSLOCO], providers: TEST_DEVICE });
  if (army) {
    const fresh = newGame(TEST_WORLD, 'FRA', TEST_SEED);
    TestBed.inject(MemoryGameStorage).saved = toSave({
      ...fresh,
      army: { ...fresh.army, ...army },
      ...state,
    });
    await loadTestWorld();
  } else {
    await playTestGame();
  }
  const fixture = TestBed.createComponent(TurnReport);
  fixture.componentRef.setInput(
    'report',
    report && {
      changes,
      battles: [],
      risings: [],
      rebelBattles: [],
      brokenOff: [],
      closed: [],
      offered: [],
      allianceOffered: [],
      warsBegun: [],
      forestalled: [],
      freed: [],
      handed: [],
      allianceLeft: [],
      peaceOffers: [],
      answers: [],
      allianceAnswers: [],
      helpAnswers: [],
      joined: [],
      failures: [],
      unanswered: [],
      deserted: [],
      joinings: [],
      postponed: [],
      shifts: [],
      rebellions: [],
      declarations: [],
      warnings: [],
      destroyed: [],
      revived: [],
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
    /** The sentences a screen reader is told of the fights, in the order of the rows. */
    sentences: () => texts('.more .unseen'),
    /** The heading of each group of regions, with what its rows say. */
    groups: () =>
      [...element.querySelectorAll('.group')].map((group) => {
        const within = `.group[data-outcome="${group.getAttribute('data-outcome') ?? ''}"]`;
        return [...texts(`${within} h3`), ...texts(`${within} .row`)];
      }),
    /** Opens every row, or closes those open. */
    tapRows: async () => {
      for (const row of element.querySelectorAll<HTMLButtonElement>('.row')) row.click();
      await fixture.whenStable();
    },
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
  it('tells in a line each what needs no heading: what the empty treasury cost, the wars on the player, and those their spies warn of', async () => {
    const { texts, flags, marks, speakRussian } = await render({
      cuts: [
        { line: 'welfare', from: 40, to: 0 },
        { line: 'training', from: 30, to: 25 },
      ],
      deserters: 2_000,
      declarations: [
        { country: 'DEU', enemy: 'AUT' },
        { country: 'AUT', enemy: 'FRA' },
      ],
      warnings: [{ country: 'DEU', chance: 0.0349 }],
    });

    expect(texts('.news li')).toEqual([
      'The treasury is empty : welfare 40% → 0%',
      'The treasury is empty : army training 30% → 25%',
      `The treasury is empty : deserted ${grouped('en', 2_000)}`,
      'Austria : declares war on us',
      'Germany : may declare war on us, 3% a turn',
    ]);
    expect(flags('.news')).toEqual([flagOf('AUT'), flagOf('DEU')]);
    expect(marks('.news')).toEqual(
      [ICONS.welfare, ICONS.army, ICONS.deserters, ICONS.war, ICONS.espionage].map(
        ({ path }) => path,
      ),
    );

    await speakRussian();
    expect(texts('.news li')).toEqual([
      'Казна пуста : благосостояние 40\u00a0% → 0\u00a0%',
      'Казна пуста : выучка армии 30\u00a0% → 25\u00a0%',
      `Казна пуста : дезертировали ${grouped('ru', 2_000)}`,
      'Австрия : объявляет нам войну',
      'Германия : может объявить нам войну, 3\u00a0% за ход',
    ]);
  });

  it('tells the calls for help that wait, with a way to look at the map first, and the help pledged', async () => {
    stubDialogs();
    const { fixture, element, closed, texts } = await render(
      {},
      {},
      {
        turn: 41,
        wars: [{ sides: ['AUT', 'DEU'], calmSince: 2 }],
        calls: [{ country: 'DEU', enemy: 'AUT', since: 41, obliged: false }],
      },
    );

    expect(texts('.news .line')).toEqual(['Germany : calls us for help against Austria']);
    expect(element.querySelectorAll('app-call-answer > button')).toHaveLength(2);
    element.querySelector<HTMLButtonElement>('.look')?.click();
    await fixture.whenStable();
    expect(TestBed.inject(SelectionStore).regionShown()).toBe('bavaria');
    expect(closed()).toBe(1);

    TestBed.inject(GameStore).answerCall('DEU', true);
    await fixture.whenStable();
    expect(texts('.news .line')).toEqual([
      'Germany : waits for the help we promised against Austria, turns left: 3',
    ]);
  });

  it('tells a petition to join the player with its buttons, and that it is agreed to', async () => {
    stubDialogs();
    const { fixture, element, texts } = await render(
      {},
      {},
      {
        turn: 41,
        wars: [{ sides: ['AUT', 'DEU'], calmSince: 2 }],
        petitions: [{ country: 'DEU', since: 41, agreed: false }],
      },
    );

    expect(texts('.news .line')).toEqual(['Germany : asks to join us']);
    expect(element.querySelectorAll('app-petition-answer > button')).toHaveLength(2);
    expect(element.querySelector('.look')).not.toBeNull();
    TestBed.inject(GameStore).consent('DEU', true);
    await fixture.whenStable();
    expect(texts('.news .line')).toEqual(['Germany : joins us as the turn ends']);
  });

  it('tells why a country the player agreed to take in asks again', async () => {
    const { texts } = await render(
      { postponed: [{ country: 'DEU', enemies: ['AUT'] }] },
      {},
      {
        turn: 41,
        wars: [{ sides: ['AUT', 'DEU'], calmSince: 2 }],
        petitions: [{ country: 'DEU', since: 40, agreed: false }],
      },
    );

    expect(texts('.news .line')).toEqual([
      'Germany : asks anew to join us, since it has a new war: Austria',
    ]);
  });

  it('tells the countries that joined the player or another, and the wars this brings', async () => {
    const dowry = { regions: ['bavaria'], people: 1, soldiers: 2, coins: 3 };
    const { texts } = await render({
      joinings: [
        { country: 'DEU', to: 'FRA', ...dowry, enemies: [] },
        { country: 'DEU', to: 'FRA', ...dowry, enemies: ['AUT'] },
        { country: 'DEU', to: 'AUT', ...dowry, enemies: ['FRA'] },
        { country: 'DEU', to: 'AUT', ...dowry, enemies: [] },
      ],
    });

    expect(texts('.news .line')).toEqual([
      'Germany : joins us, regions: 1',
      'Germany : joins us, regions: 1. Its wars are ours now: Austria',
      'Germany : joins Austria, which is at war with us now',
      'Germany : joins Austria',
    ]);
  });

  it('tells what came of the calls of both sides', async () => {
    const { texts } = await render({
      helpAnswers: [
        { country: 'DEU', enemy: 'AUT', agreed: true },
        { country: 'AUT', enemy: 'DEU', agreed: false },
      ],
      failures: [
        { country: 'AUT', ally: 'FRA', reason: 'refused' },
        { country: 'FRA', ally: 'DEU', reason: 'refused' },
        { country: 'FRA', ally: 'AUT', reason: 'broken' },
      ],
      joined: [{ country: 'DEU', enemy: 'FRA' }],
      unanswered: ['DEU'],
      deserted: [{ country: 'DEU', ally: 'FRA', enemy: 'AUT' }],
    });

    expect(texts('.news .line')).toEqual([
      'Germany : declares war on us',
      'Germany : comes to our help against Austria',
      'Austria : refuses to help us against Germany, the alliance is over',
      'Germany : had no answer from us: the alliance is over, relations −15',
      'Austria : never got the help we promised: the alliance is over, relations −25',
      'Germany : came through without our answer, relations −5',
      'Germany : makes peace with Austria and leaves us at war with it',
    ]);
  });

  /** France allied with Germany, whose Bavaria it guards against Austria. */
  const guarding = (changes: Partial<GameState> = {}): Partial<GameState> => ({
    turn: 4,
    wars: [
      { sides: ['AUT', 'DEU'], calmSince: 2 },
      { sides: ['AUT', 'FRA'], calmSince: 2 },
    ],
    relations: [
      {
        ...{ sides: ['DEU', 'FRA'], peaceSince: 1, grievance: 0, sharedEnemy: 0, gratitude: 0 },
        missions: [0, 0],
        alliance: { kind: 'standing', since: 2 },
      },
    ],
    ...changes,
  });
  const stand = battle({
    region: 'bavaria',
    attacker: 'AUT',
    defender: 'DEU',
    attackers: 9_000,
    attackersLeft: 7_000,
    defenders: 5_000,
    defendersLeft: 4_000,
    guards: [{ country: 'FRA', soldiers: 3_000, left: 2_500, strength: 1.5 }],
  });

  it('tells a battle the player guards the region of an ally in, both armies on their side', async () => {
    const { groups, sentences, texts, tapRows } = await render(
      { battles: [stand] },
      {},
      guarding({ abroad: { bavaria: { FRA: 2_500 } } }),
    );

    expect(groups()).toEqual([['Defended with an ally', 'Bavaria Austria']]);
    await tapRows();
    expect(sentences()).toEqual([
      `Ours: ${grouped('en', 5_000)} + ${grouped('en', 3_000)} ×1.5 · enemy: ${grouped('en', 9_000)} · survived: ${grouped('en', 6_500)}`,
    ]);
    expect(texts('.more p')).toEqual([]);
  });

  it('tells one that goes on by all who stand there, and one the ally lost', async () => {
    const going = await render(
      { battles: [{ ...stand, goesOn: true }] },
      {},
      guarding({
        abroad: { bavaria: { AUT: 7_000, FRA: 2_500 } },
        army: { brittany: 1, normandy: 1, bavaria: 4_000, tyrol: 1 },
      }),
    );
    expect(going.groups()).toEqual([['The battle goes on', 'Bavaria Austria']]);
    await going.tapRows();
    expect(going.texts('.more p')).toEqual([
      `Left fighting: ours ${grouped('en', 6_500)}, theirs ${grouped('en', 7_000)}`,
    ]);

    TestBed.resetTestingModule();
    const lost = await render(
      { battles: [{ ...stand, captured: true }] },
      {},
      guarding({ ownership: { brittany: 'FRA', normandy: 'FRA', bavaria: 'AUT', tyrol: 'AUT' } }),
    );
    expect(lost.groups()).toEqual([['Our ally lost the region', 'Bavaria Austria']]);
    await lost.tapRows();
    expect(lost.texts('.more p')).toEqual([`Got away: ${grouped('en', 2_500)}`]);
  });

  it('names the allies that stood by the garrison the player attacked', async () => {
    const { element, tapRows } = await render({
      battles: [
        battle({
          ...{ region: 'bavaria', attacker: 'FRA', defender: 'DEU' },
          guards: [{ country: 'AUT', soldiers: 3_000, left: 2_500, strength: 1.5 }],
        }),
      ],
    });
    await tapRows();

    expect(element.querySelector('.row .side')?.textContent).toBe('Germany');
    expect(element.querySelector('.more')?.textContent).toContain('Germany + Austria');
  });

  it('tells a region the player won together with the ally that took it', async () => {
    const { groups } = await render(
      {
        battles: [
          battle({
            region: 'tyrol',
            attacker: 'FRA',
            defender: 'AUT',
            attackersLeft: 100,
            captured: false,
          }),
        ],
      },
      {},
      guarding({
        ownership: { brittany: 'FRA', normandy: 'FRA', bavaria: 'DEU', tyrol: 'DEU' },
        abroad: { tyrol: { FRA: 100 } },
        wars: [],
      }),
    );

    expect(groups()).toEqual([['Won together, our ally holds it', 'Tyrol Austria']]);
  });

  it('tells the wars begun on guard, the orders dropped and the regions an ally won for the player', async () => {
    const { texts } = await render({
      warsBegun: [{ country: 'AUT', enemy: 'FRA' }],
      forestalled: [{ from: 'normandy', to: 'bavaria', size: 5, country: 'AUT' }],
      freed: [
        { region: 'bavaria', country: 'DEU', ally: 'FRA', given: true },
        { region: 'tyrol', country: 'DEU', ally: 'FRA', given: false },
      ],
    });

    expect(texts('.news .line')).toEqual([
      'Austria : declares war on us',
      'Austria : came into Bavaria first, our order is dropped',
      'Germany : gives us Bavaria, whose people like us best',
      'Germany : keeps Tyrol, whose people like us best',
    ]);
  });

  it("tells a region of the player's own by the scenario as liberated, and one another gave back", async () => {
    const { groups, texts, speakRussian } = await render(
      {
        battles: [
          battle({ region: 'normandy', attacker: 'FRA', defender: 'DEU', captured: true }),
          battle({ region: 'bavaria', attacker: 'FRA', defender: 'DEU', captured: true }),
        ],
        handed: [{ region: 'brittany', country: 'AUT', to: 'FRA', soldiers: 900 }],
      },
      {},
      {
        ownership: { brittany: 'FRA', normandy: 'FRA', bavaria: 'FRA', tyrol: 'AUT' },
        army: { brittany: 900, normandy: 1, bavaria: 1, tyrol: 1 },
      },
    );

    expect(groups().map(([heading, row]) => [heading, row?.split(' ')[0]])).toEqual([
      ['Captured', 'Bavaria'],
      ['Liberated', 'Normandy'],
    ]);
    expect(texts('.news .line')).toEqual([
      'Austria : takes Brittany from the enemy and gives it back to us',
    ]);
    await speakRussian();
    expect(texts('h3')).toEqual(['Захватили', 'Освободили']);
  });

  it('tells the countries that rose again', async () => {
    const { texts, speakRussian } = await render({ revived: ['AUT'], destroyed: ['DEU'] });

    expect(texts('.world .unseen')).toEqual(['Austria has risen again', 'Germany is destroyed']);
    await speakRussian();
    expect(texts('.world .unseen')).toEqual([
      'Страна возродилась: Австрия',
      'Страна уничтожена: Германия',
    ]);
  });

  it('has the button that gives a region won to the ally its people like best', async () => {
    stubDialogs();
    const { element, fixture, groups, tapRows, texts } = await render(
      {
        battles: [battle({ region: 'tyrol', attacker: 'FRA', defender: 'AUT', captured: true })],
        // As its people do in the turn a region is won against their will.
        risings: [
          battle({
            ...{ region: 'tyrol', attacker: 'DEU', defender: 'FRA', captured: false },
            defendersLeft: 700,
          }),
        ],
      },
      {},
      guarding({
        ownership: { brittany: 'FRA', normandy: 'FRA', bavaria: 'DEU', tyrol: 'FRA' },
        army: { brittany: 1, normandy: 1, bavaria: 1, tyrol: 700 },
        wars: [],
        spoils: { tyrol: 'DEU' },
      }),
    );
    await tapRows();
    const give = element.querySelector<HTMLButtonElement>('app-hand-over > button');

    expect(give?.textContent.trim()).toBe('Give to Germany');
    expect(element.querySelector('app-hand-over dialog p')?.textContent).toBe(
      'Its people like this country, our ally, best. Our army stays there on guard, and our orders there are dropped. Relations grow by 20. If we keep the region, relations fall by 5 as the turn ends.',
    );
    give?.click();
    element.querySelector<HTMLButtonElement>('app-hand-over .confirm')?.click();
    await fixture.whenStable();
    const state = TestBed.inject(GameStore).state();
    expect(groups()).toEqual([['Won and handed over', 'Tyrol Germany']]);
    expect(texts('.more p')).toEqual([]);
    expect(state?.ownership['tyrol']).toBe('DEU');
    expect(state?.abroad).toEqual({ tyrol: { FRA: 700 } });
  });

  /** France at war with Germany and Austria, with the armies `abroad` of each. */
  const fighting = (abroad: GameState['abroad']): Partial<GameState> => ({
    turn: 4,
    wars: [
      { sides: ['AUT', 'FRA'], calmSince: 2 },
      { sides: ['DEU', 'FRA'], calmSince: 2 },
    ],
    abroad,
  });

  it('tells a battle that goes on, with what is left of both sides, and the soldiers who got away', async () => {
    const { groups, texts, element, tapRows } = await render(
      {
        battles: [
          defence({
            attackers: 9_000,
            defenders: 8_000,
            attackersLeft: 7_000,
            defendersLeft: 6_500,
            goesOn: true,
          }),
          battle({
            attackers: 5_000,
            defenders: 9_000,
            attackersLeft: 1_200,
            defendersLeft: 7_000,
          }),
        ],
      },
      { normandy: 6_500 },
      fighting({ normandy: { DEU: 7_000 } }),
    );

    expect(groups()).toEqual([
      ['The battle goes on', expect.stringContaining('Normandy')],
      ['Our attack failed', expect.stringContaining('Bavaria')],
    ]);
    await tapRows();
    expect(texts('.more p')).toEqual([
      `Left fighting: ours ${grouped('en', 6_500)}, theirs ${grouped('en', 7_000)}`,
      `Got away: ${grouped('en', 1_200)}`,
    ]);
    // Neither side of the battle that goes on is beaten yet.
    expect(element.querySelectorAll('[data-outcome="goesOn"] .beaten')).toHaveLength(0);
    expect(element.querySelectorAll('[data-outcome="repelled"] .beaten')).toHaveLength(1);
  });

  it('keeps to the battle that goes on where partisans strike the same garrison after it', async () => {
    const { groups, texts, tapRows } = await render(
      {
        battles: [
          defence({
            attackers: 9_000,
            defenders: 8_000,
            attackersLeft: 7_000,
            defendersLeft: 6_500,
            goesOn: true,
          }),
        ],
        risings: [defence({ attackers: 900, defenders: 6_500, defendersLeft: 6_000 })],
      },
      { normandy: 6_000 },
      fighting({ normandy: { DEU: 7_000 } }),
    );

    expect(groups()).toEqual([['The battle goes on', expect.stringContaining('Normandy')]]);
    await tapRows();
    // What the partisans took of the garrison counted.
    expect(texts('.more p')).toEqual([
      `Left fighting: ours ${grouped('en', 6_000)}, theirs ${grouped('en', 7_000)}`,
    ]);
  });

  it('tells no battle that goes on once the soldiers of either side have all deserted', async () => {
    const left = { attackersLeft: 7_000, defendersLeft: 6_500, goesOn: true };
    const { groups, texts, tapRows } = await render(
      {
        battles: [
          defence({ attackers: 9_000, defenders: 8_000, ...left }),
          battle({ attackers: 9_000, defenders: 8_000, ...left }),
        ],
      },
      { normandy: 6_500 },
      fighting({}),
    );

    expect(groups()).toEqual([
      ['Attack beaten off', expect.stringContaining('Normandy')],
      ['Our attack failed', expect.stringContaining('Bavaria')],
    ]);
    await tapRows();
    expect(texts('.more p')).toEqual([]);
  });

  it('tells who took a region the player attacked too, and where their army is', async () => {
    const taken = {
      battles: [
        battle({
          attackers: 20_000,
          defenders: 9_000,
          attackersLeft: 17_185,
          defendersLeft: 1_000,
        }),
      ],
    };
    const austrian = { ...newGame(TEST_WORLD, 'FRA', TEST_SEED).ownership, bavaria: 'AUT' };
    const still = await render(
      taken,
      { bavaria: 34_000 },
      { ...fighting({ bavaria: { FRA: 17_185 } }), ownership: austrian },
    );

    expect(still.groups()).toEqual([['The battle goes on', expect.stringContaining('Bavaria')]]);
    await still.tapRows();
    expect(still.texts('.more p')).toEqual([
      'The region was captured and now belongs to Austria',
      `Left fighting: ours ${grouped('en', 17_185)}, theirs ${grouped('en', 34_000)}`,
    ]);

    TestBed.resetTestingModule();
    const gone = await render(taken, { bavaria: 34_000 }, { ...fighting({}), ownership: austrian });
    expect(gone.groups()).toEqual([['Our attack failed', expect.stringContaining('Bavaria')]]);
    await gone.tapRows();
    expect(gone.texts('.more p')).toEqual([
      'The region was captured and now belongs to Austria',
      `Got away: ${grouped('en', 17_185)}`,
    ]);
  });

  it('groups the regions under what happened to them: the map changed, held as it was, about to change', async () => {
    const taken = { captured: true, attackersLeft: 1, defendersLeft: 0 };
    const { element, groups, texts, speakRussian } = await render(
      {
        rebellions: [
          { region: 'bavaria', country: 'FRA', holder: 'DEU' },
          { region: 'normandy', country: 'DEU', holder: 'FRA' },
        ],
        battles: [
          battle({ region: 'tyrol', defender: 'AUT' }),
          defence({ region: 'brittany' }),
          battle(taken),
          defence(taken),
        ],
        declarations: [
          { country: 'DEU', enemy: 'AUT' },
          { country: 'AUT', enemy: 'FRA' },
        ],
        shifts: [{ region: 'tyrol', country: 'DEU', previous: 'FRA' }],
      },
      { bavaria: 1, brittany: 448 },
    );

    expect(groups()).toEqual([
      ['Lost', 'Normandy Germany'],
      ['Captured', 'Bavaria Army: 1, Germany 1'],
      ['Attack beaten off', 'Brittany Army: 448, Germany 448'],
      ['Our attack failed', 'Tyrol Austria'],
      ['Rose to leave us', 'Normandy Germany'],
      ['Rose to join us', 'Bavaria Germany'],
    ]);
    expect(
      [...element.querySelectorAll('.parts > *')].map((part) => part.className || part.tagName),
    ).toEqual(['APP-REPORT-NUMBERS', 'news', ...Array<string>(6).fill('group'), 'hearts', 'world']);
    expect(element.querySelector('h2')?.textContent).toBe('Turn report');

    await speakRussian();
    expect(texts('h3')).toEqual([
      'Потеряли',
      'Захватили',
      'Отбили атаку',
      'Наша атака не удалась',
      'Восстали, хотят уйти от нас',
      'Восстали, хотят к нам',
    ]);
    expect(element.querySelector('h2')?.textContent).toBe('Итоги хода');
    expect(texts('.group .row')[1]).toBe('Бавария Гарнизон: 1, Германия 1');
  });

  it('keeps what it draws from a screen reader, which is told the sentences', async () => {
    const { element, tapRows } = await render({
      battles: [battle({ fort: 1, attackerTraining: 20 })],
      shifts: [{ region: 'tyrol', country: 'DEU', previous: 'FRA' }],
      declarations: [
        { country: 'DEU', enemy: 'AUT' },
        { country: 'AUT', enemy: 'FRA' },
      ],
      destroyed: ['DEU'],
      peace: [['AUT', 'DEU']],
      deserters: 2_000,
    });
    await tapRows();

    const drawn = [...element.querySelectorAll('svg, .fight, .ends')];
    expect(drawn.length).toBeGreaterThan(8);
    expect(drawn.filter((part) => !part.closest('[aria-hidden="true"]'))).toEqual([]);
  });

  it('stands the player on the left of a row and the other country on the right, beside the garrison of a region held after a fight', async () => {
    const { flags, groups, marks } = await render(
      {
        battles: [
          battle({ attackers: 13_200, defenders: 100, attackersLeft: 13_000, captured: true }),
          battle({ region: 'tyrol', defender: 'AUT', attackers: 100, defenders: 30_000 }),
        ],
      },
      { bavaria: 13_000 },
    );

    expect(flags('.row')).toEqual(['FRA', 'DEU', 'FRA', 'AUT'].map(flagOf));
    expect(groups()).toEqual([
      ['Captured', `Bavaria Army: ${compact('en', 13_000)}, Germany ${compact('en', 13_000)}`],
      ['Our attack failed', 'Tyrol Austria'],
    ]);
    expect(marks('h3')).toEqual([ICONS.captured.path, ICONS.repelled.path]);
    expect(marks('.row')).toEqual([ICONS.army.path]);
  });

  it('opens a row on a tap, and closes it on the next, or as another turn is told', async () => {
    const { fixture, element, tapRows } = await render({ battles: [battle({})] });
    const row = () => element.querySelector('.row');

    expect(row()?.getAttribute('aria-expanded')).toBe('false');
    expect(element.querySelector('.more')).toBeNull();
    await tapRows();
    expect(row()?.getAttribute('aria-expanded')).toBe('true');
    expect(element.querySelectorAll('.more .fight')).toHaveLength(1);

    // An order changes the game and leaves the row open, and the turn after closes it.
    const game = TestBed.inject(GameStore);
    game.fortify('normandy');
    await fixture.whenStable();
    expect(row()?.getAttribute('aria-expanded')).toBe('true');
    await tapRows();
    expect(element.querySelector('.more')).toBeNull();
    await tapRows();
    game.endTurn();
    await fixture.whenStable();
    expect(row()?.getAttribute('aria-expanded')).toBe('false');
  });

  it('gathers the battles for a region under one head, which tells what the last came to', async () => {
    const { element, groups, texts, tapRows } = await render(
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

    expect(groups()).toEqual([
      ['Lost', 'Normandy Germany'],
      ['Captured', `Bavaria Army: ${compact('en', 8_000)}, Germany ${compact('en', 8_000)}`],
      [
        'Attack beaten off',
        `Brittany Army: ${compact('en', 6_000)}, Germany ${compact('en', 6_000)}`,
      ],
      ['Our attack failed', 'Tyrol Austria'],
    ]);
    await tapRows();
    expect(
      [...element.querySelectorAll('.more')].map((more) => more.querySelectorAll('.fight').length),
    ).toEqual([2, 2, 2, 2]);
    // The battles of a region, in the order fought.
    expect(texts('[data-outcome="captured"] .ours')).toEqual(
      [4_000, 10_000].map((soldiers) => grouped('en', soldiers)),
    );
  });

  it("tells a rising against the player's garrison under its region, the partisans marked on their side", async () => {
    const { element, groups, sentences, texts, tapRows, speakRussian } = await render(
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
    await tapRows();
    const mark = (side: string) =>
      [...element.querySelectorAll(`.${side} .partisans-mark path`)].map((path) =>
        path.getAttribute('d'),
      );

    expect(groups().map(([heading]) => heading)).toEqual(['Lost', 'Captured']);
    expect(mark('foes')).toEqual([ICONS.partisans.path, ICONS.partisans.path]);
    expect(mark('ours')).toEqual([]);
    expect(texts('.ends')).toEqual(['partisans', 'Germany', 'partisans']);
    expect(sentences()).toEqual([
      `Ours: ${grouped('en', 1_000)} ×1.5 · partisans: ${grouped('en', 3_300)} · survived: 0`,
      `Ours: ${grouped('en', 13_200)} · enemy: 100 · survived: ${grouped('en', 13_000)}`,
      `Ours: ${grouped('en', 13_000)} ×1.5 · partisans: ${grouped('en', 13_100)} · survived: ${grouped('en', 4_267)}`,
    ]);

    await speakRussian();
    expect(sentences()[2]).toBe(
      `Наши: ${grouped('ru', 13_000)} ×1,5 · партизаны: ${grouped('ru', 13_100)} · уцелело: ${grouped('ru', 4_267)}`,
    );
  });

  it('heads a region of the player its partisans took back as returned', async () => {
    const { element, groups, texts, marks, sentences, tapRows, speakRussian } = await render(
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
    await tapRows();

    expect(groups()).toEqual([
      [
        'Partisans won back for us',
        `Brittany Army: ${compact('en', 1_900)}, Germany ${compact('en', 1_900)}`,
      ],
    ]);
    expect(marks('h3')).toEqual([ICONS.partisans.path]);
    expect(element.querySelectorAll('.ours .partisans-mark').length).toBe(1);
    expect([towers('.ours'), towers('.foes')]).toEqual([0, 1]);
    expect(sentences()).toEqual([
      `Our partisans: ${grouped('en', 3_400)} · enemy: ${grouped('en', 1_000)} ×1.5 · fort 1 · survived: ${grouped('en', 1_900)}`,
    ]);

    await speakRussian();
    expect(texts('h3')).toEqual(['Партизаны вернули нам']);
    expect(sentences()).toEqual([
      `Наши партизаны: ${grouped('ru', 3_400)} · противник: ${grouped('ru', 1_000)} ×1,5 · укрепление: 1 · уцелело: ${grouped('ru', 1_900)}`,
    ]);
  });

  it("heads a region its partisans won that was not the player's as the turn or the game began as joined", async () => {
    const { texts, marks, speakRussian } = await render(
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

    expect(texts('h3')).toEqual(['Rose and joined us']);
    expect(marks('h3')).toEqual([ICONS.partisans.path]);

    await speakRussian();
    expect(texts('h3')).toEqual(['Восстали и перешли к нам']);
  });

  it('heads a region of the player lost in a battle and taken back by its partisans in the same turn as returned', async () => {
    const { texts } = await render(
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

    expect(texts('h3')).toEqual(['Partisans won back for us']);
  });

  it('tells the garrison of a region as the game holds it, whatever its last battle left', async () => {
    const { texts } = await render(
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

    expect(texts('.garrison')).toEqual([compact('en', 11_000), compact('en', 4_000)]);
  });

  it("draws each battle as a bar, each part as wide as its soldiers and the winner's filled", async () => {
    const { element, texts, tapRows } = await render({
      battles: [
        battle({ attackers: 4_000, defenders: 3_000, defendersLeft: 1_000 }),
        defence({ attackers: 7_600, defenders: 9_000, defendersLeft: 5_200 }),
      ],
    });
    await tapRows();
    const parts = (selector: string) =>
      [...element.querySelectorAll<HTMLElement>(selector)].map((part) => ({
        wide: part.style.flexGrow,
        beaten: part.classList.contains('beaten'),
      }));

    // The region held, then the attack that failed.
    expect(texts('.fight')).toEqual([
      `${grouped('en', 9_000)} ${grouped('en', 7_600)}`,
      `${grouped('en', 4_000)} ${grouped('en', 3_000)}`,
    ]);
    expect(parts('.ours')).toEqual([
      { wide: '9000', beaten: false },
      { wide: '4000', beaten: true },
    ]);
    expect(parts('.foes')).toEqual([
      { wide: '7600', beaten: true },
      { wide: '3000', beaten: false },
    ]);
  });

  it('names the fort that stood in the sentence of a battle, and marks it on the side it defended', async () => {
    const { element, texts, sentences, tapRows } = await render({
      battles: [
        battle({ attackers: 4_000, defenders: 3_000, defendersLeft: 1_000, fort: 2 }),
        defence({ attackers: 7_600, defenders: 9_000, defendersLeft: 6_467, fort: 1 }),
      ],
    });
    await tapRows();
    const towers = (selector: string) => element.querySelectorAll(`${selector} .fort-mark`).length;

    expect(sentences()).toContain(
      `Ours: ${grouped('en', 4_000)} · enemy: ${grouped('en', 3_000)} · fort 2 · survived: 0`,
    );
    expect(sentences()).toContain(
      `Ours: ${grouped('en', 9_000)} · enemy: ${grouped('en', 7_600)} · fort 1 · survived: ${grouped('en', 6_467)}`,
    );
    expect([towers('.ours'), towers('.foes')]).toEqual([1, 1]);
    expect(texts('.fight')).toEqual([
      `${grouped('en', 9_000)} 1 ${grouped('en', 7_600)}`,
      `${grouped('en', 4_000)} 2 ${grouped('en', 3_000)}`,
    ]);
  });

  it('tells the training of both armies under the ends of their bar, and of the garrison alone against people in arms', async () => {
    const { texts, sentences, tapRows, speakRussian } = await render({
      battles: [
        battle({ attackerTraining: 45.4, defenderTraining: 12 }),
        battle({ region: 'tyrol', defender: 'AUT' }),
      ],
      rebelBattles: [
        { ...battle({ region: 'bavaria', defenderTraining: 20 }), wentOver: 0, returned: false },
      ],
      risings: [defence({ region: 'brittany', defenderTraining: 45.4 })],
    });
    await tapRows();

    expect(texts('.ends')).toEqual([
      'training 45 partisans',
      'Austria',
      'training 45 Germany, training 12',
      'rebels Germany, training 20',
    ]);
    expect(sentences().filter((words) => words.includes('raining'))).toEqual([
      'Our training: 45',
      'Training: ours 45, theirs 12',
      'Their training: 20',
    ]);

    await speakRussian();
    expect(texts('.ends').slice(2)).toEqual([
      'выучка 45 Германия, выучка 12',
      'повстанцы Германия, выучка 20',
    ]);
    expect(sentences()).toContain('Выучка: наша 45, противника 12');
  });

  it('names the strength of each side other than 1 after its soldiers, in the sentence and the bar', async () => {
    const { texts, sentences, tapRows, speakRussian } = await render({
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

    await tapRows();
    expect(sentences()).toContain(
      `Ours: ${grouped('en', 4_000)} ×0.95 · enemy: ${grouped('en', 3_000)} ×1.88 · survived: 0`,
    );
    expect(sentences()).toContain(
      `Ours: ${grouped('en', 9_000)} ×2.5 · enemy: ${grouped('en', 7_600)} · survived: ${grouped('en', 5_200)}`,
    );
    expect(texts('.fight')).toEqual([
      `${grouped('en', 9_000)} ×2.5 ${grouped('en', 7_600)}`,
      `${grouped('en', 4_000)} ×0.95 ${grouped('en', 3_000)} ×1.88`,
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

  it('shows each region near the player whose favourite changed with a heart: whole and good for one won, broken for one lost, muted between others', async () => {
    const { element, texts, flags, marks, tapRows, speakRussian } = await render({
      shifts: [
        { region: 'bavaria', country: 'FRA', previous: 'DEU' },
        { region: 'normandy', country: 'DEU', previous: 'FRA' },
        { region: 'tyrol', country: 'DEU', previous: 'AUT' },
      ],
    });

    expect(texts('.hearts .row')).toEqual([
      'Bavaria They like us best now, Germany before Germany',
      'Normandy They like Germany best now, us before Germany',
      'Tyrol They like Germany best now, Austria before Germany',
    ]);
    expect(flags('.hearts')).toEqual(['FRA', 'DEU', 'FRA', 'DEU', 'AUT', 'DEU'].map(flagOf));
    expect(marks('.hearts')).toEqual(
      [ICONS.influence, ICONS.brokenHeart, ICONS.influence].map(({ path }) => path),
    );
    expect(
      [...element.querySelectorAll('.heart')].map((heart) => heart.getAttribute('data-tone')),
    ).toEqual(['good', 'war', 'muted']);
    await tapRows();
    expect(texts('.more p')).toEqual([
      'They like us best now, Germany before',
      'They like Germany best now, us before',
      'They like Germany best now, Austria before',
    ]);

    await speakRussian();
    expect(texts('.more p')).toEqual([
      'Любимая страна теперь мы, раньше Германия',
      'Любимая страна теперь Германия, раньше были мы',
      'Любимая страна теперь Германия, раньше Австрия',
    ]);
  });

  it.each([
    ['a foreign region won that may rise', 'bavaria', 'FRA', 'DEU', 'They may rise to join us'],
    ['a foreign region lost', 'bavaria', 'DEU', 'FRA', 'They will not rise for us'],
    ['a region of ours lost that may rise', 'normandy', 'DEU', 'FRA', 'They may rise to leave us'],
    ['a region of ours won', 'normandy', 'FRA', 'DEU', 'They will not rise against us'],
  ])('tells what follows in %s', async (_, region, country, previous, words) => {
    const { attitudes, countries } = newGame(TEST_WORLD, 'FRA', TEST_SEED);
    const left = countries[previous];
    if (!left) throw new Error(`${previous} is not in the test world`);
    const { texts, tapRows } = await render(
      { shifts: [{ region, country, previous }] },
      {},
      {
        turn: 2,
        attitudes: { ...attitudes, [region]: { [country]: 80, [previous]: 20 } },
        // The other promises a worse life, without which no region rises for its favourite.
        countries: { ...countries, [previous]: { ...left, reputation: -50 } },
      },
    );
    await tapRows();

    expect(texts('.more p')[1]).toBe(words);
  });

  it('leaves out the heart of a region that rose in the same turn for the country it likes best now', async () => {
    const { texts } = await render({
      rebellions: [{ region: 'bavaria', country: 'FRA', holder: 'DEU' }],
      battles: [defence({})],
      shifts: [
        { region: 'bavaria', country: 'FRA', previous: 'DEU' },
        { region: 'normandy', country: 'DEU', previous: 'FRA' },
      ],
    });

    expect(texts('.hearts .name')).toEqual(['Normandy']);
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
    ['Rebellion put down', { ...ofNormandy, ...lost }],
    ['Lost', ofNormandy],
    ['Rose, but given back to us', { ...ofNormandy, returned: true }],
    ['Rebellion for us put down', lost],
  ])(
    'tells the battle of a rebellion under "%s", with the soldiers gone over',
    async (heading, changes) => {
      const { element, texts, tapRows } = await render({ rebelBattles: [rebels(changes)] });
      await tapRows();

      expect(texts('h3')).toEqual([heading]);
      expect(texts('.more p')).toEqual(['Went over to the rebels: 1,000']);
      expect(element.querySelector('app-hand-over button')).toBeNull();
    },
  );

  it('tells the rebellions that ended without a battle, and why', async () => {
    const { groups, texts, flags, tapRows, speakRussian } = await render({
      brokenOff: [
        { region: 'bavaria', country: 'FRA', holder: 'AUT', orphaned: false },
        { region: 'normandy', country: 'DEU', holder: 'FRA', orphaned: true },
      ],
    });
    await tapRows();

    expect(groups()).toEqual([['Rebellion broken off', 'Bavaria Austria', 'Normandy Germany']]);
    expect(texts('.more p')).toEqual([
      'The region was captured and now belongs to Austria',
      'Germany is destroyed',
    ]);
    expect(flags('.row')).toEqual(['FRA', 'AUT', 'FRA', 'DEU'].map(flagOf));

    await speakRussian();
    expect(texts('h3')).toEqual(['Восстание прервано']);
    expect(texts('.more p')).toEqual([
      'Регион захвачен, теперь его страна — Австрия',
      'Страна уничтожена: Германия',
    ]);
  });

  it('tells a region its rebels won for the player, and gives it back from the report', async () => {
    stubDialogs();
    const start = newGame(TEST_WORLD, 'FRA', TEST_SEED);
    const { fixture, element, groups, texts, sentences, marks, tapRows, speakRussian } =
      await render(
        { rebelBattles: [rebels({ wentOver: 0 })] },
        { bavaria: 17_500 },
        {
          turn: 3,
          ownership: { ...start.ownership, bavaria: 'FRA', tyrol: 'DEU' },
          joined: { bavaria: 'DEU' },
        },
      );
    const button = () => element.querySelector<HTMLButtonElement>('app-hand-over > button');

    await tapRows();
    expect(groups()).toEqual([
      [
        'Rose and joined us',
        `Bavaria Army: ${compact('en', 17_500)}, Germany ${compact('en', 17_500)}`,
      ],
    ]);
    expect(marks('.ours .partisans-mark')).toEqual([ICONS.partisans.path]);
    expect(sentences()).toEqual([
      `Our rebels: ${grouped('en', 31_000)} · enemy: ${grouped('en', 9_000)} ×1.5 · survived: ${grouped('en', 17_500)}`,
    ]);

    button()?.click();
    element.querySelector<HTMLButtonElement>('app-hand-over .confirm')?.click();
    await fixture.whenStable();
    expect(TestBed.inject(GameStore).state()?.ownership['bavaria']).toBe('DEU');
    expect(button()).toBeNull();
    expect(groups()).toEqual([['Rose for us, handed over', 'Bavaria Germany']]);
    await speakRussian();
    expect(texts('h3')).toEqual(['Восстали за нас, мы отдали']);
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

    expect(texts('.news .line')).toEqual([
      'Austria : closes its borders with us',
      'Germany : opens its borders with us',
      'Austria : refuses to open its borders',
      'Germany : offers open borders',
    ]);
    expect(marks('.news')).toEqual(
      [ICONS.closedBorders, ICONS.openBorders, ICONS.closedBorders, ICONS.openBorders].map(
        ({ path }) => path,
      ),
    );
    expect(flags('.news')).toHaveLength(4);

    element.querySelector<HTMLButtonElement>('app-treaty-button > button')?.click();
    await fixture.whenStable();
    expect(TestBed.inject(GameStore).state()?.offers).toEqual(['DEU']);
    await speakRussian();
    expect(texts('.news .line').at(-1)).toBe('Германия : предлагает открыть границы');
  });

  it('tells the alliances left, answered and offered, and accepts one', async () => {
    stubDialogs();
    const { fixture, element, texts, marks, speakRussian } = await render(
      {
        allianceLeft: ['AUT'],
        allianceAnswers: [
          { country: 'DEU', agreed: true },
          { country: 'AUT', agreed: false },
        ],
        allianceOffered: ['DEU'],
      },
      {},
      { allianceOffered: ['DEU'] },
    );

    expect(texts('.news .line')).toEqual([
      'Austria : leaves the alliance with us',
      'Germany : allies with us',
      'Austria : refuses an alliance',
      'Germany : offers an alliance',
    ]);
    expect(new Set(marks('.news'))).toEqual(new Set([ICONS.alliance.path]));

    element.querySelector<HTMLButtonElement>('app-treaty-button > button')?.click();
    await fixture.whenStable();
    expect(TestBed.inject(GameStore).state()?.allianceOffers).toEqual(['DEU']);
    await speakRussian();
    expect(texts('.news .line').at(-1)).toBe('Германия : предлагает союз');
  });

  /**
   * A game of France on turn 4 at war with Germany and Austria, which agree to peace, with `share`
   * of its budget on its welfare.
   */
  const atWar = (share: number, welfare = 63): Partial<GameState> => {
    const { countries } = newGame(TEST_WORLD, 'FRA', TEST_SEED);
    const france = countries['FRA'];
    if (!france) throw new Error('France is in the game');
    return {
      turn: 4,
      wars: [
        { sides: ['AUT', 'FRA'], calmSince: 2 },
        { sides: ['DEU', 'FRA'], calmSince: 2 },
      ],
      countries: {
        ...countries,
        FRA: { ...france, welfare, shares: { ...france.shares, welfare: share } },
      },
    };
  };

  it('tells the peace an enemy offers with what it does to the welfare, the other war going on, and makes it', async () => {
    stubDialogs();
    const { fixture, element, texts, marks, flags, speakRussian } = await render(
      { peaceOffers: ['DEU'] },
      {},
      atWar(30),
    );
    const game = TestBed.inject(GameStore);

    expect(texts('.news .line')).toEqual(['Germany : offers peace']);
    expect(marks('.news .line')).toEqual([ICONS.peace.path]);
    expect(flags('.news .line')).toEqual([flagOf('DEU')]);
    expect(texts('.gain')).toEqual(['Welfare a turn: now −0.1, after peace +0.2']);
    await speakRussian();
    expect(texts('.news .line')).toEqual(['Германия : предлагает заключить мир']);
    expect(texts('.gain')).toEqual(['Благосостояние за ход: сейчас −0,1, после мира +0,2']);

    element.querySelector<HTMLButtonElement>('.make-peace')?.click();
    await fixture.whenStable();
    expect(game.state()?.wars).toHaveLength(2);
    element.querySelector<HTMLButtonElement>('app-make-peace .confirm')?.click();
    await fixture.whenStable();

    expect(game.state()?.wars).toEqual([{ sides: ['AUT', 'FRA'], calmSince: 2 }]);
    expect(texts('.news .line')).toEqual(['Германия : предлагает заключить мир']);
    expect(element.querySelector('.make-peace')).toBeNull();
    expect(element.querySelector('.gain')).toBeNull();
  });

  it('counts the trade that peace brings back in its gain', async () => {
    // An army that eats most of the income, so that a little more of it shows: without the trade
    // the welfare would go up by 0.8.
    const { texts } = await render(
      { peaceOffers: ['DEU'] },
      { normandy: 300_000 },
      { ...atWar(95), wars: [{ sides: ['DEU', 'FRA'], calmSince: 2 }] },
    );

    expect(texts('.gain')).toEqual(['Welfare a turn: now +0.6, after peace +0.9']);
  });

  it('stays open for an Escape that cancels the question of peace', async () => {
    stubDialogs();
    const { fixture, element, closed } = await render({ peaceOffers: ['DEU'] }, {}, atWar(30));
    element.querySelector<HTMLButtonElement>('.make-peace')?.click();
    await fixture.whenStable();

    element
      .querySelector('app-make-peace dialog button')
      ?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

    expect(closed()).toBe(0);
  });

  it('tells no gain where peace changes nothing, as with the welfare at its least', async () => {
    const { element } = await render({ peaceOffers: ['DEU'] }, {}, atWar(0, 1));

    expect(element.querySelector('.make-peace')).not.toBeNull();
    expect(element.querySelector('.gain')).toBeNull();
  });

  it("shows each rebellion for the player and in the player's regions, with who holds the region or whom it would join", async () => {
    const { groups, texts, flags, marks, tapRows, speakRussian } = await render({
      rebellions: [
        { region: 'bavaria', country: 'FRA', holder: 'DEU' },
        { region: 'normandy', country: 'AUT', holder: 'FRA' },
      ],
    });
    await tapRows();

    expect(groups()).toEqual([
      ['Rose to leave us', 'Normandy Austria'],
      ['Rose to join us', 'Bavaria Germany'],
    ]);
    expect(flags('.row')).toEqual(['FRA', 'AUT', 'FRA', 'DEU'].map(flagOf));
    expect(marks('h3')).toEqual([ICONS.partisans.path, ICONS.partisans.path]);
    expect(texts('.more p')).toEqual(
      Array<string>(2).fill('The fight at the end of this turn decides it'),
    );

    await speakRussian();
    expect(texts('.more p')[0]).toBe('Исход решит бой в конце этого хода');
  });

  it('shows the deserters of a turn without battles', async () => {
    const { element } = await render({ deserters: 2_000 });

    expect(element.hidden).toBe(false);
    expect(element.querySelector('.quiet')).toBeNull();
  });

  it('shows any region it names on the map from its open row, closes, and ends a move in the making', async () => {
    const { element, texts, closed, tapRows, speakRussian } = await render({
      brokenOff: [{ region: 'tyrol', country: 'FRA', holder: 'AUT', orphaned: false }],
      rebellions: [{ region: 'normandy', country: 'DEU', holder: 'FRA' }],
      battles: [battle({})],
      shifts: [{ region: 'brittany', country: 'DEU', previous: 'FRA' }],
    });
    const selection = TestBed.inject(SelectionStore);
    const move = TestBed.inject(MoveStore);
    await tapRows();
    const buttons = [...element.querySelectorAll<HTMLButtonElement>('button.on-map')];

    const shown = buttons.map((button) => {
      move.start('brittany');
      button.click();
      expect(move.from()).toBeUndefined();
      return selection.regionShown();
    });
    expect(shown).toEqual(['bavaria', 'tyrol', 'normandy', 'brittany']);
    expect(closed()).toBe(4);

    expect(texts('.on-map')[0]).toBe('Show on the map');
    await speakRussian();
    expect(texts('.on-map')[0]).toBe('Показать на карте');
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

  it('tells what a quiet turn changed, and that nothing happened in it', async () => {
    const { element, speakRussian } = await render({});

    expect(element.hidden).toBe(false);
    expect(element.querySelectorAll('app-report-numbers button')).toHaveLength(3);
    expect(element.querySelector('.quiet')?.textContent).toBe('No events');
    await speakRussian();
    expect(element.querySelector('.quiet')?.textContent).toBe('Событий нет');
  });

  it('stays hidden before the first turn has ended', async () => {
    const { element } = await render();

    expect(element.hidden).toBe(true);
  });
});
