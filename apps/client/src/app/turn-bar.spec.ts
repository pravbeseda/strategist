import { TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';
import { newGame, toSave } from '@strategist/core';
import { describe, expect, it } from 'vitest';

import en from '../../public/i18n/en.json';
import { SelectionStore } from './selection';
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

  it("shows the player's country as a swatch of its colour that highlights it on the map", async () => {
    const fixture = await render();
    const country = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('.country');
    expect(country?.getAttribute('aria-label')).toBe('Your country: France');
    expect(country?.querySelector<HTMLElement>('.swatch')?.style.background).toBe(
      'rgb(127, 168, 209)',
    );

    country?.click();
    await fixture.whenStable();

    expect(TestBed.inject(SelectionStore).countryShown()).toBe(true);
    expect(country?.getAttribute('aria-pressed')).toBe('true');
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

  it('offers no next turn once the player has lost every region', async () => {
    TestBed.configureTestingModule({ imports: [TurnBar, TEST_TRANSLOCO], providers: TEST_DEVICE });
    const fresh = newGame(TEST_WORLD, 'FRA', TEST_SEED);
    TestBed.inject(MemoryGameStorage).saved = toSave({
      ...fresh,
      ownership: { brittany: 'DEU', normandy: 'DEU', bavaria: 'DEU' },
    });
    await loadTestWorld();
    const fixture = TestBed.createComponent(TurnBar);
    await fixture.whenStable();

    expect(button(fixture.nativeElement as HTMLElement, en.turn.next)).toBeUndefined();
  });
});
