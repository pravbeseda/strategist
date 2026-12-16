import { TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';
import { newGame, toSave } from '@strategist/core';
import type { CountryId } from '@strategist/core';
import { describe, expect, it, vi } from 'vitest';

import en from '../../public/i18n/en.json';
import { GameStore } from './game';
import { GameOverDialog } from './game-over-dialog';
import { Preferences } from './preferences';
import { RecordSharing } from './record-sharing';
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

/** The dialog over a game of France at turn 5 whose every region `owner` holds, or a fresh game. */
async function render(owner?: CountryId) {
  stubDialogs();
  TestBed.configureTestingModule({
    imports: [GameOverDialog, TEST_TRANSLOCO],
    providers: TEST_DEVICE,
  });
  if (owner) {
    const fresh = newGame(TEST_WORLD, 'FRA', TEST_SEED);
    TestBed.inject(MemoryGameStorage).saved = toSave({
      ...fresh,
      turn: 5,
      ownership: { brittany: owner, normandy: owner, bavaria: owner, tyrol: owner },
    });
    await loadTestWorld();
  } else {
    await playTestGame();
  }
  const fixture = TestBed.createComponent(GameOverDialog);
  await fixture.whenStable();
  const element = fixture.nativeElement as HTMLElement;
  return {
    fixture,
    element,
    dialog: () => element.querySelector('dialog'),
    text: (selector: string) => element.querySelector(selector)?.textContent.trim(),
  };
}

describe('GameOverDialog', () => {
  it('opens once the player has lost every region, and starts a new game', async () => {
    const { fixture, element, dialog, text } = await render('DEU');
    expect(dialog()?.open).toBe(true);
    expect(text('h2')).toBe('France has fallen');
    expect(text('p')).toBe('Every region is lost.');
    const button = element.querySelector<HTMLButtonElement>('button.confirm');
    expect(button?.textContent.trim()).toBe(en.gameOver.newGame);

    button?.click();
    await fixture.whenStable();

    expect(TestBed.inject(GameStore).choosing()).toBe(true);
    expect(dialog()?.open).toBe(false);
  });

  it('opens once the player holds every region, with the turns it took, and starts a new game', async () => {
    const { fixture, element, dialog, text } = await render('FRA');
    expect(dialog()?.open).toBe(true);
    expect(text('h2')).toBe('France is victorious');
    expect(text('p')).toBe('Every other country is destroyed in 4 turns.');

    element.querySelector<HTMLButtonElement>('button.confirm')?.click();
    await fixture.whenStable();

    expect(TestBed.inject(GameStore).choosing()).toBe(true);
    expect(dialog()?.open).toBe(false);
  });

  it('speaks the active language', async () => {
    const { fixture, text } = await render('FRA');

    TestBed.inject(Preferences).setLanguage('ru');
    TestBed.inject(TranslocoService).setActiveLang('ru');
    await fixture.whenStable();

    expect(text('h2')).toBe('Победа: Франция');
    expect(text('p')).toBe('Все остальные страны уничтожены. Ходов: 4.');
    expect(text('button')).toBe('Поделиться записью партии');
    expect(text('button.confirm')).toBe('Новая игра');
  });

  it('shares the record of the game that has ended, and stays open', async () => {
    const { fixture, element, dialog } = await render('FRA');
    const share = vi.spyOn(TestBed.inject(RecordSharing), 'share').mockResolvedValue(undefined);
    const button = element.querySelector<HTMLButtonElement>('button:not(.confirm)');
    expect(button?.textContent.trim()).toBe(en.gameOver.shareRecord);

    button?.click();
    await fixture.whenStable();

    expect(share).toHaveBeenCalledTimes(1);
    expect(dialog()?.open).toBe(true);
  });

  it('stays closed while the game goes on', async () => {
    const { dialog } = await render();

    expect(dialog()?.open).toBe(false);
  });

  it('waits until the player has closed the report of the turn that lost the country, and opens it again', async () => {
    stubDialogs();
    TestBed.configureTestingModule({
      imports: [GameOverDialog, TEST_TRANSLOCO],
      providers: TEST_DEVICE,
    });
    const fresh = newGame(TEST_WORLD, 'FRA', TEST_SEED);
    TestBed.inject(MemoryGameStorage).saved = toSave({
      ...fresh,
      turn: 2,
      wars: [{ sides: ['DEU', 'FRA'], calmSince: 2 }],
      ownership: { ...fresh.ownership, brittany: 'DEU' },
      army: { ...fresh.army, normandy: 100 },
      // Germany has seen how few hold Normandy, and marches on it.
      intel: { DEU: { normandy: { turn: 1, soldiers: 100 } } },
    });
    await loadTestWorld();
    const fixture = TestBed.createComponent(GameOverDialog);
    const dialog = () => (fixture.nativeElement as HTMLElement).querySelector('dialog');
    const readAgain = () => dialog()?.querySelector<HTMLButtonElement>('button.report');
    const game = TestBed.inject(GameStore);

    game.endTurn();
    await fixture.whenStable();
    expect(game.outcome()).toBe('fallen');
    expect(dialog()?.open).toBe(false);

    game.closeReport();
    await fixture.whenStable();
    expect(dialog()?.open).toBe(true);
    expect(readAgain()?.textContent.trim()).toBe(en.report.title);

    readAgain()?.click();
    await fixture.whenStable();
    expect(game.report()?.battles).toHaveLength(1);
    expect(dialog()?.open).toBe(false);

    game.closeReport();
    await fixture.whenStable();
    expect(dialog()?.open).toBe(true);
  });

  it('offers no report when the last turn has none', async () => {
    const { element } = await render('DEU');

    expect(element.querySelector('button.report')).toBeNull();
  });
});
