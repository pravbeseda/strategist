import { TestBed } from '@angular/core/testing';
import { newGame, toSave } from '@strategist/core';
import { describe, expect, it } from 'vitest';

import en from '../../public/i18n/en.json';
import { FallenDialog } from './fallen-dialog';
import { GameStore } from './game';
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

async function render(defeated: boolean) {
  stubDialogs();
  TestBed.configureTestingModule({
    imports: [FallenDialog, TEST_TRANSLOCO],
    providers: TEST_DEVICE,
  });
  if (defeated) {
    const fresh = newGame(TEST_WORLD, 'FRA', TEST_SEED);
    TestBed.inject(MemoryGameStorage).saved = toSave({
      ...fresh,
      ownership: { brittany: 'DEU', normandy: 'DEU', bavaria: 'DEU' },
    });
    await loadTestWorld();
  } else {
    await playTestGame();
  }
  const fixture = TestBed.createComponent(FallenDialog);
  await fixture.whenStable();
  const element = fixture.nativeElement as HTMLElement;
  return { fixture, element, dialog: () => element.querySelector('dialog') };
}

describe('FallenDialog', () => {
  it('opens once the player has lost every region, and starts a new game', async () => {
    const { fixture, element, dialog } = await render(true);
    expect(dialog()?.open).toBe(true);
    expect(element.querySelector('h2')?.textContent.trim()).toBe('France has fallen');
    const button = element.querySelector<HTMLButtonElement>('button');
    expect(button?.textContent.trim()).toBe(en.fallen.newGame);

    button?.click();
    await fixture.whenStable();

    expect(TestBed.inject(GameStore).choosing()).toBe(true);
    expect(dialog()?.open).toBe(false);
  });

  it('stays closed while the player holds a region', async () => {
    const { dialog } = await render(false);

    expect(dialog()?.open).toBe(false);
  });

  it('waits until the player has closed the report of the turn that lost the country', async () => {
    stubDialogs();
    TestBed.configureTestingModule({
      imports: [FallenDialog, TEST_TRANSLOCO],
      providers: TEST_DEVICE,
    });
    const fresh = newGame(TEST_WORLD, 'FRA', TEST_SEED);
    TestBed.inject(MemoryGameStorage).saved = toSave({
      ...fresh,
      turn: 2,
      wars: [{ country: 'DEU', calmSince: 2 }],
      ownership: { brittany: 'DEU', normandy: 'FRA', bavaria: 'DEU' },
      army: { ...fresh.army, normandy: 100 },
    });
    await loadTestWorld();
    const fixture = TestBed.createComponent(FallenDialog);
    const dialog = () => (fixture.nativeElement as HTMLElement).querySelector('dialog');
    const game = TestBed.inject(GameStore);

    game.endTurn();
    await fixture.whenStable();
    expect(game.defeated()).toBe(true);
    expect(dialog()?.open).toBe(false);

    game.closeReport();
    await fixture.whenStable();
    expect(dialog()?.open).toBe(true);
  });
});
