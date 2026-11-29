import { TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';
import { describe, expect, it } from 'vitest';

import en from '../../public/i18n/en.json';
import { playTestGame, TEST_DEVICE, TEST_TRANSLOCO } from './testing';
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
  it('shows the turn and moves the game on', async () => {
    const fixture = await render();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.textContent).toContain('Turn 1');

    element.querySelector('button')?.click();
    await fixture.whenStable();

    expect(element.textContent).toContain('Turn 2');
  });

  it("shows the player's country as a swatch of its colour, named for it", async () => {
    const fixture = await render();
    const swatch = (fixture.nativeElement as HTMLElement).querySelector('.swatch');

    expect(swatch?.getAttribute('aria-label')).toBe('Your country: France');
    expect((swatch as HTMLElement | null)?.style.background).toBe('rgb(127, 168, 209)');
  });

  it('speaks the chosen language', async () => {
    const fixture = await render();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('button')?.textContent).toContain(en.turn.next);

    TestBed.inject(TranslocoService).setActiveLang('ru');
    await fixture.whenStable();

    expect(element.textContent).toContain('Ход 1');
    expect(element.querySelector('button')?.textContent).toContain('Следующий ход');
  });
});
