import { Component, ElementRef, inject, InjectionToken, viewChild } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { SUPPORTED_LOCALES } from '@strategist/core';

import { ICON_AUTHORS } from './icons';
import { Preferences } from './preferences';
import type { Theme } from './preferences';

/** Set by the build to its UTC time as `yymmdd-HHMM`; absent from the dev server and the tests. */
declare const BUILD_VERSION: string | undefined;

/** The version of the client, the time it was built at; `dev` outside a build. */
export const VERSION = new InjectionToken<string>('version', {
  factory: () => (typeof BUILD_VERSION === 'string' ? BUILD_VERSION : 'dev'),
});

/**
 * The settings, opened from the menu: the language and the theme switchers, the credits the icons'
 * and the flags' licenses ask for, and the version of the client; Esc closes it.
 */
@Component({
  selector: 'app-settings-dialog',
  imports: [TranslocoPipe],
  template: `
    <dialog #dialog aria-labelledby="settings-title">
      <h2 id="settings-title">{{ 'settings.title' | transloco }}</h2>
      <div class="setting">
        <span id="settings-language">{{ 'settings.language' | transloco }}</span>
        <div class="group" role="group" aria-labelledby="settings-language">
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
      </div>
      <div class="setting">
        <span id="settings-theme">{{ 'settings.theme' | transloco }}</span>
        <div class="group" role="group" aria-labelledby="settings-theme">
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
      </div>
      <p class="credit">{{ 'settings.iconCredit' | transloco: { authors: iconAuthors } }}</p>
      <p class="credit">{{ 'settings.flagCredit' | transloco }}</p>
      <p class="version">{{ 'settings.version' | transloco: { version } }}</p>
      <div class="actions">
        <button type="button" autofocus (click)="dialog.close()">
          {{ 'settings.close' | transloco }}
        </button>
      </div>
    </dialog>
  `,
  styleUrl: './dialog.css',
  styles: `
    dialog h2 {
      margin-bottom: 12px;
    }
    .setting {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      margin-bottom: 12px;
    }
    .group {
      display: flex;
      border-radius: 10px;
      overflow: hidden;
      border: 1px solid var(--border);
    }
    .group button {
      min-width: 44px;
      padding: 0;
      border: 0;
      border-radius: 0;
      color: var(--muted);
    }
    .group button[aria-pressed='true'] {
      background: var(--accent);
      color: var(--on-accent);
    }
    .group button:focus-visible {
      outline-offset: -2px;
    }
    .credit,
    .version {
      margin: 16px 0 0;
      font-size: 12px;
    }
    .version {
      margin-top: 4px;
    }
    .actions {
      margin-top: 16px;
    }
  `,
})
export class SettingsDialog {
  protected readonly preferences = inject(Preferences);
  protected readonly languages = SUPPORTED_LOCALES;
  protected readonly iconAuthors = ICON_AUTHORS.join(', ');
  protected readonly version = inject(VERSION);
  protected readonly themes: readonly { id: Theme; icon: string; label: string }[] = [
    { id: 'light', icon: '☀', label: 'settings.light' },
    { id: 'dark', icon: '☾', label: 'settings.dark' },
  ];
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  open(): void {
    this.dialog().nativeElement.showModal();
  }
}
