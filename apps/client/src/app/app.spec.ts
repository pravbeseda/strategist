import { provideHttpClient } from '@angular/common/http';
import { ErrorHandler } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';

import en from '../../public/i18n/en.json';
import { App } from './app';
import { CREATE_MAP_VIEW } from './map-host';
import { loadTestWorld, TEST_PREFERENCES, TEST_TRANSLOCO } from './testing';
import { WorldStore } from './world';

describe('App', () => {
  it('tells the player when the map renderer cannot start', async () => {
    const failure = new Error('WebGL is not available');
    const errorHandler = { handleError: vi.fn() };
    TestBed.configureTestingModule({
      imports: [App, TEST_TRANSLOCO],
      providers: [
        provideHttpClient(),
        ...TEST_PREFERENCES,
        { provide: CREATE_MAP_VIEW, useValue: () => Promise.reject(failure) },
        { provide: ErrorHandler, useValue: errorHandler },
      ],
    });
    vi.spyOn(TestBed.inject(WorldStore), 'load').mockResolvedValue();
    loadTestWorld();

    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const text = (fixture.nativeElement as HTMLElement).textContent;

    expect(text).toContain(en.app.mapUnavailable);
    expect(text).not.toContain(en.panel.hint);
    expect(errorHandler.handleError).toHaveBeenCalledWith(failure);
  });
});
