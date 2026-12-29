import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';

import { PREFERENCE_STORAGE, Preferences, SYSTEM_PREFERENCES } from './preferences';
import type { PreferenceStorage, SystemPreferences } from './preferences';

function preferences(system: SystemPreferences, stored: Record<string, string> = {}) {
  const storage: PreferenceStorage & { saved: Record<string, string> } = {
    saved: { ...stored },
    get(key) {
      return this.saved[key] ?? null;
    },
    set(key, value) {
      this.saved[key] = value;
    },
  };
  TestBed.configureTestingModule({
    providers: [
      { provide: SYSTEM_PREFERENCES, useValue: system },
      { provide: PREFERENCE_STORAGE, useValue: storage },
    ],
  });
  return { service: TestBed.inject(Preferences), storage };
}

describe('Preferences', () => {
  it('starts from the system language and colour scheme', () => {
    const { service } = preferences({ language: 'ru-RU', prefersDark: true });

    expect(service.language()).toBe('ru');
    expect(service.theme()).toBe('dark');
  });

  it('falls back to English for a system language the game does not have', () => {
    const { service } = preferences({ language: 'de-DE', prefersDark: false });

    expect(service.language()).toBe('en');
    expect(service.theme()).toBe('light');
  });

  it('applies an explicit choice and remembers it for the next start', () => {
    const { service, storage } = preferences({ language: 'en-GB', prefersDark: false });

    service.setLanguage('ru');
    service.setTheme('dark');

    expect([service.language(), service.theme()]).toEqual(['ru', 'dark']);
    expect(storage.saved).toEqual({ language: 'ru', theme: 'dark' });
  });

  it('remembers the open tile of the turn report, and that none is', () => {
    const { service, storage } = preferences({ language: 'en-GB', prefersDark: false });
    expect(service.reportTile()).toBeUndefined();

    service.setReportTile('army');
    expect(service.reportTile()).toBe('army');
    expect(storage.saved).toEqual({ 'report-tile': 'army' });

    service.setReportTile(undefined);
    expect(service.reportTile()).toBeUndefined();
    expect(storage.saved).toEqual({ 'report-tile': '' });
  });

  it.each([
    ['army', 'army'],
    ['', undefined],
    ['spies', undefined],
  ])('starts from the remembered tile "%s" as %s', (stored, tile) => {
    const { service } = preferences(
      { language: 'en-GB', prefersDark: false },
      { 'report-tile': stored },
    );

    expect(service.reportTile()).toBe(tile);
  });

  it('restores a remembered choice over the system defaults', () => {
    const { service } = preferences(
      { language: 'en-GB', prefersDark: false },
      { language: 'ru', theme: 'dark' },
    );

    expect([service.language(), service.theme()]).toEqual(['ru', 'dark']);
  });
});
