import { TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';
import { describe, expect, it } from 'vitest';

import en from '../../public/i18n/en.json';
import { GameStore } from './game';
import { Preferences } from './preferences';
import { RegionPanel } from './region-panel';
import { SelectionStore } from './selection';
import { loadTestWorld, MemoryGameStorage, TEST_DEVICE, TEST_TRANSLOCO } from './testing';

async function render(saved?: unknown) {
  TestBed.configureTestingModule({
    imports: [RegionPanel, TEST_TRANSLOCO],
    providers: TEST_DEVICE,
  });
  TestBed.inject(MemoryGameStorage).saved = saved;
  await loadTestWorld();
  const fixture = TestBed.createComponent(RegionPanel);
  await fixture.whenStable();
  return fixture;
}

const grouped = (language: string, people: number) =>
  new Intl.NumberFormat(language).format(people);

describe('RegionPanel', () => {
  it('asks to pick a region while nothing is selected', async () => {
    const fixture = await render();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain(en.panel.hint);
  });

  it('says in place of the hint that a stored game did not fit', async () => {
    const fixture = await render({ version: 0 });

    expect((fixture.nativeElement as HTMLElement).textContent).toContain(en.panel.saveDropped);
  });

  it('hides itself once a picked region is picked again', async () => {
    const fixture = await render();
    const element = fixture.nativeElement as HTMLElement;
    const selection = TestBed.inject(SelectionStore);

    selection.pick('brittany');
    selection.pick('brittany');
    await fixture.whenStable();

    expect(element.hidden).toBe(true);
    expect(element.textContent).not.toContain(en.panel.hint);
  });

  it('shows the selected region, its country and its population in the chosen language', async () => {
    const fixture = await render();
    const element = fixture.nativeElement as HTMLElement;

    TestBed.inject(SelectionStore).pick('brittany');
    await fixture.whenStable();
    expect(element.textContent).toContain('Brittany');
    expect(element.textContent).toContain('France');
    expect(element.textContent).toContain(grouped('en', 3_400_000));

    TestBed.inject(Preferences).setLanguage('ru');
    await fixture.whenStable();
    expect(element.textContent).toContain('Бретань');
    expect(element.textContent).toContain('Франция');
    expect(element.textContent).toContain(grouped('ru', 3_400_000));
  });

  it("shows the selected region's army in the chosen language", async () => {
    const fixture = await render();
    const element = fixture.nativeElement as HTMLElement;

    TestBed.inject(SelectionStore).pick('brittany');
    await fixture.whenStable();
    expect(element.querySelector('.army')?.textContent).toBe(`Army: ${grouped('en', 13_600)}`);

    // Without the app shell, the language and the translations switch separately.
    TestBed.inject(Preferences).setLanguage('ru');
    TestBed.inject(TranslocoService).setActiveLang('ru');
    await fixture.whenStable();
    expect(element.querySelector('.army')?.textContent).toBe(`Гарнизон: ${grouped('ru', 13_600)}`);
  });

  it('updates the population after a turn', async () => {
    const fixture = await render();
    const element = fixture.nativeElement as HTMLElement;
    TestBed.inject(SelectionStore).pick('brittany');
    const game = TestBed.inject(GameStore);

    game.endTurn();
    await fixture.whenStable();

    const people = Math.round(game.state()?.population['brittany'] ?? 0);
    expect(people).toBeGreaterThan(3_400_000);
    expect(element.textContent).toContain(grouped('en', people));
  });
});
