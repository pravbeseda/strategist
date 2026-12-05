import { TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';
import { newGame, toSave } from '@strategist/core';
import { describe, expect, it } from 'vitest';

import en from '../../public/i18n/en.json';
import {
  loadTestWorld,
  MemoryGameStorage,
  playTestGame,
  TEST_DEVICE,
  TEST_SEED,
  TEST_TRANSLOCO,
  TEST_WORLD,
} from './testing';
import { TurnBar } from './turn-bar';

async function render() {
  TestBed.configureTestingModule({
    imports: [TurnBar, TEST_TRANSLOCO],
    providers: TEST_DEVICE,
  });
  await playTestGame();
  const fixture = TestBed.createComponent(TurnBar);
  await fixture.whenStable();
  return fixture;
}

describe('TurnBar', () => {
  const button = (element: HTMLElement, text: string) =>
    [...element.querySelectorAll('button')].find((candidate) =>
      candidate.textContent.includes(text),
    );

  it('shows the turn and moves the game on', async () => {
    const fixture = await render();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.textContent).toContain('Turn 1');

    button(element, en.turn.next)?.click();
    await fixture.whenStable();

    expect(element.textContent).toContain('Turn 2');
  });

  it('speaks the chosen language', async () => {
    const fixture = await render();
    const element = fixture.nativeElement as HTMLElement;
    expect(button(element, en.turn.next)).toBeDefined();

    TestBed.inject(TranslocoService).setActiveLang('ru');
    await fixture.whenStable();

    expect(element.textContent).toContain('Ход 1');
    expect(button(element, 'Следующий ход')).toBeDefined();
  });

  it.each([
    ['lost every region', 'DEU'],
    ['taken every region', 'FRA'],
  ])('offers no next turn once the player has %s', async (_, owner) => {
    TestBed.configureTestingModule({ imports: [TurnBar, TEST_TRANSLOCO], providers: TEST_DEVICE });
    const fresh = newGame(TEST_WORLD, 'FRA', TEST_SEED);
    TestBed.inject(MemoryGameStorage).saved = toSave({
      ...fresh,
      ownership: { brittany: owner, normandy: owner, bavaria: owner },
    });
    await loadTestWorld();
    const fixture = TestBed.createComponent(TurnBar);
    await fixture.whenStable();

    expect(button(fixture.nativeElement as HTMLElement, en.turn.next)).toBeUndefined();
  });
});
