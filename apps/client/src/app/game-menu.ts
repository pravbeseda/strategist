import { Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

import { AppUpdate } from './app-update';
import type { UpdateStatus } from './app-update';
import { ConfirmDialog } from './confirm-dialog';
import { CountryFlag } from './country-flag';
import { GameStore } from './game';
import { Preferences } from './preferences';
import { RecordSharing } from './record-sharing';
import { SelectionStore } from './selection';
import { SettingsDialog } from './settings-dialog';

/**
 * The menu behind the player's flag (☰ before a game): the country on the map, the record of the
 * game to share, a new game, the settings and, where a service worker serves the page, a check for
 * updates, which keeps the menu open to tell its outcome.
 */
@Component({
  selector: 'app-game-menu',
  imports: [ConfirmDialog, CountryFlag, SettingsDialog, TranslocoPipe],
  template: `
    <button
      type="button"
      class="toggle"
      [attr.aria-label]="'menu.open' | transloco"
      [attr.aria-expanded]="open()"
      aria-controls="game-menu"
      (click)="toggle()"
    >
      @if (game.country(); as country) {
        <app-country-flag class="flag" [country]="country.id" />
      } @else {
        ☰
      }
    </button>
    @if (open()) {
      <div id="game-menu" class="items">
        @if (game.country(); as country) {
          <p class="country">{{ country.names[preferences.language()] }}</p>
          <button
            type="button"
            [attr.aria-pressed]="selection.countryShown()"
            (click)="showCountry()"
          >
            {{ 'menu.showCountry' | transloco }}
          </button>
          <button type="button" (click)="shareRecord()">
            {{ 'menu.shareRecord' | transloco }}
          </button>
        }
        <button type="button" [disabled]="!game.state()" (click)="askNewGame()">
          {{ 'menu.newGame' | transloco }}
        </button>
        <button type="button" (click)="openSettings()">
          {{ 'menu.settings' | transloco }}
        </button>
        @if (update.available) {
          <button
            type="button"
            aria-live="polite"
            [disabled]="update.running()"
            (click)="update.check()"
          >
            {{ updateLabels[update.status()] | transloco: { version: update.newVersion() } }}
          </button>
        }
      </div>
    }
    <app-confirm-dialog
      [title]="'newGame.title' | transloco"
      [message]="'newGame.text' | transloco"
      [confirmLabel]="'newGame.confirm' | transloco"
      [cancelLabel]="'newGame.cancel' | transloco"
      (confirmed)="game.newGame()"
    />
    <app-settings-dialog />
  `,
  styles: `
    :host {
      display: flex;
    }
    button {
      min-height: 40px;
      font: inherit;
      font-weight: 600;
      color: var(--text);
      cursor: pointer;
    }
    .toggle {
      min-width: 44px;
      display: grid;
      place-items: center;
      padding: 0;
      border: 0;
      border-radius: 9px;
      background: transparent;
      font-size: 18px;
    }
    .toggle[aria-expanded='true'] {
      background: var(--border);
    }
    .flag {
      width: 22px;
      height: 22px;
    }
    /* Under the bar the menu button stands in. */
    .items {
      position: absolute;
      top: calc(100% + 8px);
      left: 0;
      display: flex;
      flex-direction: column;
      overflow: hidden;
      border-radius: 10px;
      background: var(--surface);
      border: 1px solid var(--border);
      box-shadow: var(--shadow);
    }
    .country {
      margin: 0;
      padding: 10px 16px 6px;
      color: var(--muted);
      white-space: nowrap;
    }
    .items button:disabled {
      color: var(--muted);
      cursor: default;
    }
    .items button {
      padding: 0 16px;
      border: 0;
      background: transparent;
      text-align: left;
      white-space: nowrap;
    }
    button:focus-visible {
      outline: 2px solid var(--accent);
      outline-offset: -2px;
    }
  `,
  host: {
    '(document:keydown.escape)': 'open.set(false)',
    '(document:pointerdown)': 'closeOnOutsidePress($event)',
  },
})
export class GameMenu {
  protected readonly game = inject(GameStore);
  protected readonly preferences = inject(Preferences);
  protected readonly selection = inject(SelectionStore);
  private readonly sharing = inject(RecordSharing);
  protected readonly update = inject(AppUpdate);
  protected readonly updateLabels: Record<UpdateStatus, string> = {
    idle: 'menu.checkUpdates',
    checking: 'menu.checkingUpdates',
    updating: 'menu.updating',
    latest: 'menu.upToDate',
    failed: 'menu.updateCheckFailed',
  };
  protected readonly open = signal(false);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly confirm = viewChild.required(ConfirmDialog);
  private readonly settings = viewChild.required(SettingsDialog);

  protected toggle(): void {
    this.open.update((open) => !open);
    // The outcome of a check is told in the menu it was asked from.
    this.update.forget();
  }

  protected showCountry(): void {
    this.open.set(false);
    this.selection.toggleCountry();
  }

  protected shareRecord(): void {
    this.open.set(false);
    void this.sharing.share();
  }

  protected askNewGame(): void {
    this.open.set(false);
    this.confirm().open();
  }

  protected openSettings(): void {
    this.open.set(false);
    this.settings().open();
  }

  protected closeOnOutsidePress(event: PointerEvent): void {
    if (!(event.target instanceof Node) || !this.host.contains(event.target)) this.open.set(false);
  }
}
