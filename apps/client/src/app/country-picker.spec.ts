import { TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';
import { afterEach, describe, expect, it, vi } from 'vitest';

import en from '../../public/i18n/en.json';
import { CountryChoice } from './country-choice';
import { CountryPicker } from './country-picker';
import { GameStore } from './game';
import { MoveStore } from './move';
import { SelectionStore } from './selection';
import { loadTestWorld, MemoryGameStorage, TEST_DEVICE, TEST_TRANSLOCO } from './testing';

async function render(saved?: unknown) {
  TestBed.configureTestingModule({
    imports: [CountryPicker, TEST_TRANSLOCO],
    providers: TEST_DEVICE,
  });
  TestBed.inject(MemoryGameStorage).saved = saved;
  await loadTestWorld();
  const fixture = TestBed.createComponent(CountryPicker);
  await fixture.whenStable();
  const element = fixture.nativeElement as HTMLElement;
  const button = (text: string) => {
    const found = [...element.querySelectorAll('button')].find(
      (candidate) => candidate.textContent.trim() === text,
    );
    if (!found) throw new Error(`no button "${text}"`);
    return found;
  };
  return { fixture, element, button };
}

describe('CountryPicker', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('asks for a country, and cannot start a game before one is chosen', async () => {
    const { element, button } = await render();

    expect(element.textContent).toContain(en.choose.hint);
    expect(button(en.choose.play).disabled).toBe(true);
  });

  it('says in place of the request that a stored game did not fit', async () => {
    const { element } = await render({ version: 0 });

    expect(element.textContent).toContain(en.choose.saveDropped);
  });

  it('shows the chosen country with its flag, and starts the game as it with Play', async () => {
    const { fixture, element, button } = await render();

    TestBed.inject(SelectionStore).pick('brittany');
    TestBed.inject(MoveStore).start('brittany');
    TestBed.inject(CountryChoice).pickRegion('bavaria');
    await fixture.whenStable();
    expect(element.textContent).toContain('Germany');
    expect(element.querySelector('.country img')?.getAttribute('src')).toBe(
      'data/scenarios/europe-modern/flags/DEU.svg',
    );

    button(en.choose.play).click();
    await fixture.whenStable();

    expect(TestBed.inject(GameStore).state()?.country).toBe('DEU');
    expect(TestBed.inject(CountryChoice).country()).toBeUndefined();
    // The new game starts without the last game's selection or an order in the making.
    expect(TestBed.inject(SelectionStore).selected()).toBeUndefined();
    expect(TestBed.inject(MoveStore).from()).toBeUndefined();
  });

  it('chooses a country at random', async () => {
    const { fixture, element, button } = await render();
    vi.spyOn(Math, 'random').mockReturnValue(0.99);

    button(en.choose.random).click();
    await fixture.whenStable();

    expect(element.textContent).toContain('Austria');
    expect(button(en.choose.play).disabled).toBe(false);
  });

  it('speaks the chosen language', async () => {
    const { fixture, element } = await render();

    TestBed.inject(TranslocoService).setActiveLang('ru');
    await fixture.whenStable();

    expect(element.textContent).toContain('Выберите страну');
    expect(element.textContent).toContain('Случайная');
  });
});
