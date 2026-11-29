import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';

import en from '../../public/i18n/en.json';
import { GameStore } from './game';
import { MoveDialog } from './move-dialog';
import { MoveStore } from './move';
import { playTestGame, stubDialogs, TEST_DEVICE, TEST_TRANSLOCO } from './testing';

/** Opens the dialog for a detachment from Brittany, after `before` has shaped the garrison. */
async function render(before: () => void = () => undefined) {
  stubDialogs();
  TestBed.configureTestingModule({ imports: [MoveDialog, TEST_TRANSLOCO], providers: TEST_DEVICE });
  await playTestGame();
  before();
  const fixture = TestBed.createComponent(MoveDialog);
  const moving = TestBed.inject(MoveStore);
  moving.start('brittany');
  moving.pick('normandy');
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
    slider: () => element.querySelector<HTMLInputElement>('input[type="range"]'),
  };
}

describe('MoveDialog', () => {
  it('opens on a chosen target with half the garrison, rounded up', async () => {
    const { dialog, slider } = await render(() => {
      TestBed.inject(GameStore).order({ from: 'brittany', to: 'normandy', size: 1 });
    });

    expect(dialog()?.open).toBe(true);
    const title = document.getElementById(dialog()?.getAttribute('aria-labelledby') ?? '');
    expect(title?.textContent).toBe('Send soldiers to Normandy');
    expect(document.activeElement?.textContent.trim()).toBe(en.move.send);
    expect([slider()?.min, slider()?.max, slider()?.value]).toEqual(['1', '13599', '6800']);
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
