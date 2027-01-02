import { TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';
import { newGame, toSave } from '@strategist/core';
import type { Borders, GameState } from '@strategist/core';
import { describe, expect, it } from 'vitest';

import en from '../../public/i18n/en.json';
import { GameStore } from './game';
import { MoveDialog } from './move-dialog';
import { Preferences } from './preferences';
import { MoveStore } from './move';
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

/**
 * Opens the dialog for a detachment on `route`, after `before` has shaped the garrison, in a new
 * game or in the `saved` one.
 */
async function render(
  before: () => void = () => undefined,
  route = { from: 'brittany', to: 'normandy' },
  saved?: GameState,
) {
  stubDialogs();
  TestBed.configureTestingModule({ imports: [MoveDialog, TEST_TRANSLOCO], providers: TEST_DEVICE });
  if (saved) {
    TestBed.inject(MemoryGameStorage).saved = toSave(saved);
    await loadTestWorld();
  } else {
    await playTestGame();
  }
  before();
  const fixture = TestBed.createComponent(MoveDialog);
  const moving = TestBed.inject(MoveStore);
  moving.start(route.from);
  moving.pick(route.to);
  await fixture.whenStable();
  const element = fixture.nativeElement as HTMLElement;
  const button = (text: string) => {
    const found = [...element.querySelectorAll('button')].find(
      (candidate) => candidate.textContent.trim() === text,
    );
    if (!found) throw new Error(`no button "${text}"`);
    return found;
  };
  return {
    fixture,
    moving,
    button,
    dialog: () => element.querySelector('dialog'),
    title: () => element.querySelector('#move-title')?.textContent,
    defenders: () => element.querySelector('.defenders')?.textContent.trim(),
    forces: () => element.querySelector('.forces')?.textContent.trim(),
    guards: () => element.querySelector('.guards')?.textContent.trim(),
    wars: () => element.querySelector('.wars')?.textContent.trim(),
    betrayal: () => element.querySelector('.betrayal')?.textContent.trim(),
    capture: () => element.querySelector('.capture')?.textContent.trim(),
    welfare: () => element.querySelector('.capture-welfare')?.textContent.trim(),
    culture: () => element.querySelector('.capture-culture')?.textContent.trim(),
    espionage: () => element.querySelector('.capture-espionage')?.textContent.trim(),
    slider: () => element.querySelector<HTMLInputElement>('input[type="range"]'),
  };
}

describe('MoveDialog', () => {
  it('opens on a chosen target with half the garrison, rounded up', async () => {
    const { dialog, slider, defenders, capture } = await render(() => {
      TestBed.inject(GameStore).order({ from: 'brittany', to: 'normandy', size: 1 });
    });

    expect(dialog()?.open).toBe(true);
    const title = document.getElementById(dialog()?.getAttribute('aria-labelledby') ?? '');
    expect(title?.textContent).toBe('Send soldiers to Normandy');
    expect(document.activeElement?.textContent.trim()).toBe(en.move.send);
    expect([slider()?.min, slider()?.max, slider()?.value]).toEqual(['1', '13599', '6800']);
    expect(defenders()).toBeUndefined();
    expect(capture()).toBeUndefined();
  });

  it('reads Attack for a foreign target, its defenders unknown', async () => {
    const { dialog, defenders } = await render(undefined, { from: 'normandy', to: 'bavaria' });

    const title = document.getElementById(dialog()?.getAttribute('aria-labelledby') ?? '');
    expect(title?.textContent).toBe('Attack Bavaria');
    expect(defenders()).toBe('Defenders: unknown');
  });

  /** France at war with Germany, which has 9,375 in Brittany beside its 13,600 and holds Bavaria. */
  const fighting = (): GameState => ({
    ...newGame(TEST_WORLD, 'FRA', TEST_SEED),
    turn: 4,
    wars: [{ sides: ['DEU', 'FRA'], calmSince: 2 }],
    army: { brittany: 5_000, normandy: 10_000, bavaria: 4_000, tyrol: 0 },
    abroad: { brittany: { DEU: 9_375 }, bavaria: { FRA: 7_500 } },
  });

  it('tells the odds of a battle as the detachment grows, for its own region and for another', async () => {
    const { fixture, title, forces, slider } = await render(
      undefined,
      { from: 'normandy', to: 'brittany' },
      fighting(),
    );
    const resize = async (size: number) => {
      const input = slider();
      if (!input) throw new Error('no slider');
      input.value = String(size);
      input.dispatchEvent(new Event('input'));
      await fixture.whenStable();
    };

    // 5,000 and as many more, each worth 1.875, against 9,375.
    expect(title()).toBe('Send soldiers to Brittany');
    expect(forces()).toBe('Forces: 2 : 1');
    await resize(10_000);
    expect(forces()).toBe('Forces: 3 : 1');

    TestBed.resetTestingModule();
    const attack = await render(undefined, { from: 'normandy', to: 'bavaria' }, fighting());
    // 7,500 there and 5,000 more against 4,000, each worth 1.875.
    expect(attack.title()).toBe('Reinforce the battle for Bavaria');
    expect(attack.forces()).toBe('Forces: 1.7 : 1');
  });

  /** France and Germany, or Germany and Austria, allied on turn 41. */
  const allied = (
    sides: readonly [string, string],
    changes: Partial<GameState> = {},
  ): GameState => ({
    ...newGame(TEST_WORLD, 'FRA', TEST_SEED),
    turn: 41,
    relations: [
      {
        ...{ sides, peaceSince: 1, grievance: 0, sharedEnemy: 0, gratitude: 0 },
        missions: [0, 0],
        alliance: { kind: 'standing', since: 2 },
      },
    ],
    ...changes,
  });
  const route = { from: 'normandy', to: 'bavaria' };

  it('sends soldiers to the land of an ally without a war, and into its battle with one told', async () => {
    const guard = await render(undefined, route, allied(['DEU', 'FRA']));
    expect(guard.title()).toBe('Send soldiers to our ally: Bavaria');
    expect([guard.wars(), guard.defenders(), guard.capture(), guard.welfare()]).toEqual([
      undefined,
      undefined,
      undefined,
      undefined,
    ]);

    TestBed.resetTestingModule();
    const battle = await render(
      undefined,
      route,
      allied(['DEU', 'FRA'], {
        wars: [{ sides: ['AUT', 'DEU'], calmSince: 2 }],
        abroad: { bavaria: { AUT: 9_000 } },
      }),
    );
    expect(battle.wars()).toBe('Begins a war with: Austria');
  });

  it('tells everyone an attack begins a war with, and who guards the region', async () => {
    const { wars, guards } = await render(
      undefined,
      route,
      allied(['AUT', 'DEU'], { abroad: { bavaria: { AUT: 9_000 } } }),
    );

    expect(wars()).toBe('Begins a war with: Germany, Austria');
    expect(guards()).toBe('Guarded by: Austria');
  });

  it('offers all of an army abroad to withdraw', async () => {
    const { title, slider, forces } = await render(
      undefined,
      { from: 'bavaria', to: 'normandy' },
      fighting(),
    );

    expect(title()).toBe('Send soldiers to Normandy');
    expect([slider()?.max, slider()?.value]).toEqual(['7500', '7500']);
    expect(forces()).toBeUndefined();
  });

  it('tells what a war on a partner costs the reputation, for some turns after the borders closed too, in either language', async () => {
    const route = { from: 'normandy', to: 'bavaria' };
    const partners = (borders: Borders): GameState => ({
      ...newGame(TEST_WORLD, 'FRA', TEST_SEED),
      turn: 9,
      relations: [
        {
          ...{ sides: ['DEU', 'FRA'], peaceSince: 1, grievance: 0, sharedEnemy: 0, gratitude: 0 },
          missions: [0, 0],
          borders,
        },
      ],
    });
    const { fixture, betrayal } = await render(
      undefined,
      route,
      partners({ kind: 'open', since: 5 }),
    );

    expect(betrayal()).toBe('War on a partner: reputation −30');
    TestBed.inject(Preferences).setLanguage('ru');
    TestBed.inject(TranslocoService).setActiveLang('ru');
    await fixture.whenStable();
    expect(betrayal()).toBe('Война с партнёром: репутация −30');

    TestBed.resetTestingModule();
    const lately = await render(undefined, route, partners({ kind: 'closed', since: 5 }));
    expect(lately.betrayal()).toBe('War on a partner: reputation −30');
    TestBed.resetTestingModule();
    const longAgo = await render(undefined, route, partners({ kind: 'closed', since: 4 }));
    expect(longAgo.betrayal()).toBeUndefined();
  });

  it('tells what the capture of a foreign region costs the reputation, in either language', async () => {
    const { fixture, capture } = await render(undefined, { from: 'normandy', to: 'bavaria' });

    expect(capture()).toBe('Capture: reputation −2');

    TestBed.inject(TranslocoService).setActiveLang('ru');
    await fixture.whenStable();
    expect(capture()).toBe('Захват: репутация −2');
  });

  it("tells the attack on a region that was the player's first as a liberation, at no cost to the reputation", async () => {
    const start = newGame(TEST_WORLD, 'FRA', TEST_SEED);
    const { fixture, capture, dialog } = await render(
      undefined,
      { from: 'brittany', to: 'normandy' },
      {
        ...start,
        ownership: { ...start.ownership, normandy: 'DEU' },
        attitudes: { ...start.attitudes, normandy: { DEU: 50 } },
      },
    );
    const title = () => dialog()?.querySelector('h2')?.textContent;

    expect(title()).toBe('Liberate Normandy');
    expect(capture()).toBe('Liberation: no loss of reputation');

    TestBed.inject(TranslocoService).setActiveLang('ru');
    await fixture.whenStable();
    expect(capture()).toBe('Освобождение: репутация не пострадает');
  });

  it('tells that the people support the capture where they like the player best', async () => {
    const start = newGame(TEST_WORLD, 'FRA', TEST_SEED);
    const { fixture, capture } = await render(
      undefined,
      { from: 'normandy', to: 'bavaria' },
      { ...start, attitudes: { ...start.attitudes, bavaria: { DEU: 40, FRA: 50 } } },
    );

    expect(capture()).toBe('Capture: the people support us, no loss of reputation');

    TestBed.inject(TranslocoService).setActiveLang('ru');
    await fixture.whenStable();
    expect(capture()).toBe('Захват: народ нас поддерживает, репутация не пострадает');
  });

  it('tells what the capture of a region does to the welfare, the culture and the spies, unless it moves none of them', async () => {
    const start = newGame(TEST_WORLD, 'FRA', TEST_SEED);
    const lived = (welfare: number, culture: number, espionage: number) => ({
      ...start,
      turn: 2,
      countries: Object.fromEntries(
        Object.entries(start.countries).map(([country, values]) => [
          country,
          country === 'DEU' ? { ...values, welfare, culture } : { ...values, espionage },
        ]),
      ),
    });
    const route = { from: 'normandy', to: 'bavaria' };
    const poor = await render(undefined, route, lived(33, 30, 50));

    // 13,100,000 people 30 points worse off among 19,800,000.
    expect(poor.welfare()).toBe('Capture: welfare −19.8');
    expect(poor.culture()).toBe('Capture: culture +19.8');
    // The spies have no network among them: 50 × 13.1 / 19.8.
    expect(poor.espionage()).toBe('Capture: espionage −33.1');
    TestBed.inject(Preferences).setLanguage('ru');
    TestBed.inject(TranslocoService).setActiveLang('ru');
    await poor.fixture.whenStable();
    expect(poor.welfare()).toBe('Захват: благосостояние −19,8');
    expect(poor.culture()).toBe('Захват: культура +19,8');
    expect(poor.espionage()).toBe('Захват: шпионаж −33,1');

    TestBed.resetTestingModule();
    const same = await render(undefined, route, lived(63, 0, 0));
    expect([same.welfare(), same.culture(), same.espionage()]).toEqual([
      undefined,
      undefined,
      undefined,
    ]);
  });

  it('shows the defenders a repelled attack sighted, with its turn', async () => {
    // One attacker falls with one of Bavaria's 52,400, and leaves Normandy too strong
    // for half of them.
    const { defenders } = await render(
      () => {
        const game = TestBed.inject(GameStore);
        game.order({ from: 'normandy', to: 'bavaria', size: 1 });
        game.endTurn();
      },
      { from: 'normandy', to: 'bavaria' },
    );

    expect(defenders()).toBe(`Defenders: ${new Intl.NumberFormat('en').format(52_399)} (turn 1)`);
  });

  it("shows the defenders the player's spies see this turn, without a turn", async () => {
    // France spends a fifth of its budget on its one border, and Germany starts at a hundredth.
    const { defenders } = await render(
      () => {
        const game = TestBed.inject(GameStore);
        setShare('espionage', 20);
        game.endTurn();
      },
      { from: 'normandy', to: 'bavaria' },
    );

    expect(defenders()).toBe(`Defenders: ${new Intl.NumberFormat('en').format(52_400)}`);
  });

  it('sends the size set on the slider', async () => {
    const { fixture, button, dialog, slider } = await render();
    const input = slider();
    if (!input) throw new Error('no slider');

    input.value = '5000';
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    button(en.move.send).click();
    await fixture.whenStable();

    expect(TestBed.inject(GameStore).state()?.orders).toEqual([
      { from: 'brittany', to: 'normandy', size: 5_000 },
    ]);
    expect(dialog()?.open).toBe(false);
  });

  it('ends the move without an order when cancelled', async () => {
    const { fixture, moving, button } = await render();

    button(en.move.cancel).click();
    await fixture.whenStable();

    expect(TestBed.inject(GameStore).state()?.orders).toEqual([]);
    expect(moving.from()).toBeUndefined();
  });
});
