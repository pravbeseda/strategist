import { TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';
import { describe, expect, it } from 'vitest';

import en from '../../public/i18n/en.json';
import { GameStore } from './game';
import { Preferences } from './preferences';
import { RecruitDialog } from './recruit-dialog';
import { RecruitStore } from './recruit';
import { playTestGame, setShare, stubDialogs, TEST_DEVICE, TEST_TRANSLOCO } from './testing';

/** Opens the dialog for Brittany, after `before` has shaped the game. */
async function render(before: () => void = () => undefined) {
  stubDialogs();
  TestBed.configureTestingModule({
    imports: [RecruitDialog, TEST_TRANSLOCO],
    providers: TEST_DEVICE,
  });
  await playTestGame();
  before();
  const fixture = TestBed.createComponent(RecruitDialog);
  const recruiting = TestBed.inject(RecruitStore);
  recruiting.start('brittany');
  await fixture.whenStable();
  const element = fixture.nativeElement as HTMLElement;
  const button = (text: string) => {
    const found = [...element.querySelectorAll('button')].find(
      (candidate) => candidate.textContent.trim() === text,
    );
    if (!found) throw new Error(`no button "${text}"`);
    return found;
  };
  const slide = async (size: number) => {
    const input = element.querySelector<HTMLInputElement>('input[type="range"]');
    if (!input) throw new Error('no slider');
    input.value = String(size);
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
  };
  return {
    fixture,
    recruiting,
    button,
    slide,
    dialog: () => element.querySelector('dialog'),
    slider: () => element.querySelector<HTMLInputElement>('input[type="range"]'),
    text: (selector: string) => element.querySelector(selector)?.textContent.trim(),
  };
}

const recruits = () => TestBed.inject(GameStore).state()?.recruits;

describe('RecruitDialog', () => {
  it('opens from 0 to what the region may recruit, at half of it, rounded up', async () => {
    const { dialog, slider, text } = await render();

    expect(dialog()?.open).toBe(true);
    const title = document.getElementById(dialog()?.getAttribute('aria-labelledby') ?? '');
    expect(title?.textContent).toBe('Recruit in Brittany');
    expect(document.activeElement?.textContent.trim()).toBe(en.recruit.confirm);
    // France's first treasury, 6,194,085 coins, pays for 6,194 soldiers.
    expect([slider()?.min, slider()?.max, slider()?.value]).toEqual(['0', '6194', '3097']);
    expect(text('.price')).toBe('Price of a soldier: 1,000');
    expect(text('.cost')).toBe('Cost: 3,097,000');
  });

  it('reopens at the recruitment ordered', async () => {
    const { slider } = await render(() => {
      TestBed.inject(GameStore).recruit('brittany', 1_000);
    });

    expect([slider()?.max, slider()?.value]).toEqual(['6194', '1000']);
  });

  it('tells how the recruits thin the training of the army, once it has any', async () => {
    const untrained = await render();
    expect(untrained.text('.training')).toBeUndefined();
    TestBed.resetTestingModule();

    const { slide, text } = await render(() => {
      const game = TestBed.inject(GameStore);
      setShare('training', 100);
      for (let turn = 0; turn < 10; turn++) game.endTurn();
    });
    const [before, after] = (text('.training') ?? '').match(/\d+/g)?.map(Number) ?? [];
    expect(before).toBeGreaterThan(after ?? Infinity);
    await slide(0);
    expect(text('.training')).toBe(`Army training: ${String(before)} → ${String(before)}`);
  });

  it('orders the size set on the slider', async () => {
    const { fixture, button, dialog, slide, text } = await render();

    await slide(5_000);
    expect(text('.cost')).toBe('Cost: 5,000,000');
    button(en.recruit.confirm).click();
    await fixture.whenStable();

    expect(recruits()).toEqual({ brittany: 5_000 });
    expect(dialog()?.open).toBe(false);
  });

  it('cancels the recruitment with 0', async () => {
    const { fixture, button, slide } = await render(() => {
      TestBed.inject(GameStore).recruit('brittany', 1_000);
    });

    await slide(0);
    button(en.recruit.confirm).click();
    await fixture.whenStable();

    expect(recruits()).toEqual({});
  });

  it('leaves the recruitment as it was when closed with Cancel', async () => {
    const { fixture, recruiting, button, slide } = await render(() => {
      TestBed.inject(GameStore).recruit('brittany', 1_000);
    });

    await slide(5_000);
    button(en.recruit.cancel).click();
    await fixture.whenStable();

    expect(recruits()).toEqual({ brittany: 1_000 });
    expect(recruiting.region()).toBeUndefined();
  });

  it('speaks the chosen language', async () => {
    const { fixture, text } = await render();

    TestBed.inject(Preferences).setLanguage('ru');
    TestBed.inject(TranslocoService).setActiveLang('ru');
    await fixture.whenStable();

    expect(text('h2')).toBe('Набор: Бретань');
    expect(text('.price')).toMatch(/^Цена солдата: 1\s000$/);
    expect(text('.cost')).toMatch(/^Стоимость: 3\s097\s000$/);
  });
});
