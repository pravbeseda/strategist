import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { loadWorld } from '@strategist/core';
import { describe, expect, it } from 'vitest';

import en from '../../public/i18n/en.json';
import ru from '../../public/i18n/ru.json';
import { PREFERENCE_STORAGE, Preferences, SYSTEM_PREFERENCES } from './preferences';
import { RegionPanel } from './region-panel';
import { SelectionStore } from './selection';
import { WorldStore } from './world';
import type { Topology } from '@strategist/map-render';

const world = loadWorld(
  { regions: [{ id: 'brittany', names: { en: 'Brittany', ru: 'Бретань' } }] },
  {
    countries: [{ id: 'FRA', names: { en: 'France', ru: 'Франция' }, color: '#7fa8d1' }],
    ownership: { brittany: 'FRA' },
  },
);

async function render() {
  TestBed.configureTestingModule({
    imports: [
      RegionPanel,
      TranslocoTestingModule.forRoot({
        langs: { en, ru },
        translocoConfig: { availableLangs: ['en', 'ru'], defaultLang: 'en' },
      }),
    ],
    providers: [
      { provide: SYSTEM_PREFERENCES, useValue: { language: 'en-GB', prefersDark: false } },
      { provide: PREFERENCE_STORAGE, useValue: { get: () => null, set: () => undefined } },
    ],
  });
  TestBed.inject(WorldStore).loaded.set({ world, topology: {} as Topology });
  const fixture = TestBed.createComponent(RegionPanel);
  await fixture.whenStable();
  return fixture;
}

describe('RegionPanel', () => {
  it('asks to pick a region while nothing is selected', async () => {
    const fixture = await render();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain(en.panel.hint);
  });

  it('shows the selected region and its country in the chosen language', async () => {
    const fixture = await render();
    const element = fixture.nativeElement as HTMLElement;

    TestBed.inject(SelectionStore).selected.set('brittany');
    await fixture.whenStable();
    expect(element.textContent).toContain('Brittany');
    expect(element.textContent).toContain('France');

    TestBed.inject(Preferences).setLanguage('ru');
    await fixture.whenStable();
    expect(element.textContent).toContain('Бретань');
    expect(element.textContent).toContain('Франция');
  });
});
