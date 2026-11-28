import { provideHttpClient } from '@angular/common/http';
import { ErrorHandler } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { loadWorld } from '@strategist/core';
import type { Topology } from '@strategist/map-render';
import { describe, expect, it, vi } from 'vitest';

import en from '../../public/i18n/en.json';
import ru from '../../public/i18n/ru.json';
import { App } from './app';
import { CREATE_MAP_VIEW } from './map-host';
import { PREFERENCE_STORAGE, SYSTEM_PREFERENCES } from './preferences';
import { WorldStore } from './world';

const world = loadWorld(
  { regions: [{ id: 'brittany', names: { en: 'Brittany', ru: 'Бретань' } }] },
  {
    countries: [{ id: 'FRA', names: { en: 'France', ru: 'Франция' }, color: '#7fa8d1' }],
    ownership: { brittany: 'FRA' },
  },
);

describe('App', () => {
  it('tells the player when the map renderer cannot start', async () => {
    const failure = new Error('WebGL is not available');
    const errorHandler = { handleError: vi.fn() };
    TestBed.configureTestingModule({
      imports: [
        App,
        TranslocoTestingModule.forRoot({
          langs: { en, ru },
          translocoConfig: { availableLangs: ['en', 'ru'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideHttpClient(),
        { provide: SYSTEM_PREFERENCES, useValue: { language: 'en-GB', prefersDark: false } },
        { provide: PREFERENCE_STORAGE, useValue: { get: () => null, set: () => undefined } },
        { provide: CREATE_MAP_VIEW, useValue: () => Promise.reject(failure) },
        { provide: ErrorHandler, useValue: errorHandler },
      ],
    });
    const store = TestBed.inject(WorldStore);
    vi.spyOn(store, 'load').mockResolvedValue();
    store.loaded.set({ world, topology: {} as Topology });

    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const text = (fixture.nativeElement as HTMLElement).textContent;

    expect(text).toContain(en.app.mapUnavailable);
    expect(text).not.toContain(en.panel.hint);
    expect(errorHandler.handleError).toHaveBeenCalledWith(failure);
  });
});
