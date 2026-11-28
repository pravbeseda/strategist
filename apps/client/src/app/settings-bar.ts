import { Component, inject } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { SUPPORTED_LOCALES } from '@strategist/core';

import { Preferences } from './preferences';
import type { Theme } from './preferences';

/** Language and theme switchers; the future settings screen takes them over. */
@Component({
  selector: 'app-settings-bar',
  imports: [TranslocoPipe],
  template: `
    <div class="group" role="group" [attr.aria-label]="'settings.language' | transloco">
      @for (language of languages; track language) {
        <button
          type="button"
          [attr.data-language]="language"
          [attr.aria-pressed]="preferences.language() === language"
          (click)="preferences.setLanguage(language)"
        >
          {{ language.toUpperCase() }}
        </button>
      }
    </div>
    <div class="group" role="group" [attr.aria-label]="'settings.theme' | transloco">
      @for (theme of themes; track theme.id) {
        <button
          type="button"
          [attr.data-theme-choice]="theme.id"
          [attr.aria-pressed]="preferences.theme() === theme.id"
          [attr.aria-label]="theme.label | transloco"
          [attr.title]="theme.label | transloco"
          (click)="preferences.setTheme(theme.id)"
        >
          {{ theme.icon }}
        </button>
      }
    </div>
  `,
  styles: `
    :host {
      display: flex;
      gap: 8px;
    }
    .group {
      display: flex;
      border-radius: 10px;
      overflow: hidden;
      background: var(--surface);
      border: 1px solid var(--border);
      box-shadow: var(--shadow);
    }
    button {
      min-width: 44px;
      min-height: 40px;
      border: 0;
      background: transparent;
      color: var(--muted);
      font: inherit;
      font-weight: 600;
      cursor: pointer;
    }
    button[aria-pressed='true'] {
      background: var(--accent);
      color: var(--on-accent);
    }
    button:focus-visible {
      outline: 2px solid var(--accent);
      outline-offset: -2px;
    }
  `,
})
export class SettingsBar {
  protected readonly preferences = inject(Preferences);
  protected readonly languages = SUPPORTED_LOCALES;
  protected readonly themes: readonly { id: Theme; icon: string; label: string }[] = [
    { id: 'light', icon: '☀', label: 'settings.light' },
    { id: 'dark', icon: '☾', label: 'settings.dark' },
  ];
}
