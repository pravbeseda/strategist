import type { Provider } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { loadWorld } from '@strategist/core';
import type { Topology } from '@strategist/map-render';

import en from '../../public/i18n/en.json';
import ru from '../../public/i18n/ru.json';
import { PREFERENCE_STORAGE, SYSTEM_PREFERENCES } from './preferences';
import { WorldStore } from './world';

/** A one-region world for component tests. */
export const TEST_WORLD = loadWorld(
  { regions: [{ id: 'brittany', names: { en: 'Brittany', ru: 'Бретань' } }] },
  {
    countries: [{ id: 'FRA', names: { en: 'France', ru: 'Франция' }, color: '#7fa8d1' }],
    ownership: { brittany: 'FRA' },
    population: { brittany: 3_400_000 },
  },
);

/** The app's translations, starting in English and re-rendered on a language switch, as in the app. */
export const TEST_TRANSLOCO = TranslocoTestingModule.forRoot({
  langs: { en, ru },
  translocoConfig: { availableLangs: ['en', 'ru'], defaultLang: 'en', reRenderOnLangChange: true },
});

/** A device in British English with a light theme and nothing saved. */
export const TEST_PREFERENCES: Provider[] = [
  { provide: SYSTEM_PREFERENCES, useValue: { language: 'en-GB', prefersDark: false } },
  { provide: PREFERENCE_STORAGE, useValue: { get: () => null, set: () => undefined } },
];

/** Hands the test world to the app as if it had been downloaded. */
export function loadTestWorld(): void {
  TestBed.inject(WorldStore).loaded.set({ world: TEST_WORLD, topology: {} as Topology });
}
