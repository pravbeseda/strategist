import { Injectable, InjectionToken, inject, signal } from '@angular/core';
import { SUPPORTED_LOCALES } from '@strategist/core';
import type { Locale } from '@strategist/core';

export type Theme = 'light' | 'dark';

/** The tiles of the turn report that open to their causes. */
export const REPORT_TILES = ['treasury', 'population', 'army'] as const;
export type ReportTile = (typeof REPORT_TILES)[number];

export interface SystemPreferences {
  /** A BCP 47 tag such as `ru-RU`. */
  readonly language: string;
  readonly prefersDark: boolean;
}

export const SYSTEM_PREFERENCES = new InjectionToken<SystemPreferences>('system preferences', {
  factory: () => ({
    language: navigator.language,
    prefersDark: matchMedia('(prefers-color-scheme: dark)').matches,
  }),
});

export interface PreferenceStorage {
  get(key: string): string | null;
  set(key: string, value: string): void;
}

// shortcut: iOS may evict WebView storage, which only resets the choices to the system defaults;
// move to Capacitor Preferences when settings start to matter.
export const PREFERENCE_STORAGE = new InjectionToken<PreferenceStorage>('preference storage', {
  factory: () => ({
    get: (key) => {
      try {
        return localStorage.getItem(key);
      } catch {
        return null;
      }
    },
    set: (key, value) => {
      try {
        localStorage.setItem(key, value);
      } catch {
        // Storage is blocked (private mode): the choice lasts until the page closes.
      }
    },
  }),
});

const isLocale = (value: string | null): value is Locale =>
  SUPPORTED_LOCALES.some((locale) => locale === value);
const isTheme = (value: string | null): value is Theme => value === 'light' || value === 'dark';

/**
 * The player's language and theme, the system defaults until the player picks one explicitly, and
 * the tile of the turn report they left open.
 */
@Injectable({ providedIn: 'root' })
export class Preferences {
  private readonly storage = inject(PREFERENCE_STORAGE);
  private readonly system = inject(SYSTEM_PREFERENCES);

  readonly language = signal<Locale>(this.initialLanguage());
  readonly theme = signal<Theme>(this.initialTheme());
  readonly reportTile = signal<ReportTile | undefined>(
    REPORT_TILES.find((tile) => tile === this.storage.get('report-tile')),
  );

  setLanguage(language: Locale): void {
    this.language.set(language);
    this.storage.set('language', language);
  }

  setTheme(theme: Theme): void {
    this.theme.set(theme);
    this.storage.set('theme', theme);
  }

  setReportTile(tile: ReportTile | undefined): void {
    this.reportTile.set(tile);
    this.storage.set('report-tile', tile ?? '');
  }

  private initialLanguage(): Locale {
    const saved = this.storage.get('language');
    if (isLocale(saved)) return saved;
    const system = this.system.language.toLowerCase().split('-')[0] ?? null;
    return isLocale(system) ? system : 'en';
  }

  private initialTheme(): Theme {
    const saved = this.storage.get('theme');
    if (isTheme(saved)) return saved;
    return this.system.prefersDark ? 'dark' : 'light';
  }
}
