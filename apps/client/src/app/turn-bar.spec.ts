import { TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';
import { describe, expect, it } from 'vitest';

import en from '../../public/i18n/en.json';
import { loadTestWorld, TEST_PREFERENCES, TEST_TRANSLOCO } from './testing';
import { TurnBar } from './turn-bar';

async function render() {
  TestBed.configureTestingModule({
    imports: [TurnBar, TEST_TRANSLOCO],
    providers: TEST_PREFERENCES,
  });
  loadTestWorld();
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
