import { Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

import { ConfirmDialog } from './confirm-dialog';
import { GameStore } from './game';
import { Preferences } from './preferences';

/** The ☰ menu in the top-left corner: game actions, for now a new game. */
@Component({
  selector: 'app-game-menu',
  imports: [ConfirmDialog, TranslocoPipe],
  template: `
    <button
      type="button"
      class="toggle"
      [attr.aria-label]="'menu.open' | transloco"
      [attr.aria-expanded]="open()"
      aria-controls="game-menu"
      (click)="open.set(!open())"
    >
      ☰
    </button>
    @if (open()) {
      <div id="game-menu" class="items">
        @if (game.country(); as country) {
          <p class="country">{{ country.names[preferences.language()] }}</p>
        }
        <button type="button" [disabled]="!game.state()" (click)="askNewGame()">
          {{ 'menu.newGame' | transloco }}
        </button>
      </div>
    }
    <app-confirm-dialog
      [title]="'newGame.title' | transloco"
      [message]="'newGame.text' | transloco"
      [confirmLabel]="'newGame.confirm' | transloco"
      [cancelLabel]="'newGame.cancel' | transloco"
      (confirmed)="game.newGame()"
    />
  `,
  styles: `
    :host {
      display: block;
    }
    button {
      min-height: 40px;
      font: inherit;
      font-weight: 600;
      color: var(--text);
      cursor: pointer;
    }
    .toggle,
    .items {
      border-radius: 10px;
      background: var(--surface);
      border: 1px solid var(--border);
      box-shadow: var(--shadow);
    }
    .toggle {
      min-width: 44px;
      font-size: 18px;
    }
    .items {
      margin-top: 8px;
      display: flex;
      flex-direction: column;
      overflow: hidden;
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
    '(document:click)': 'closeOnOutsideClick($event)',
  },
})
export class GameMenu {
  protected readonly game = inject(GameStore);
  protected readonly preferences = inject(Preferences);
  protected readonly open = signal(false);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly confirm = viewChild.required(ConfirmDialog);

  protected askNewGame(): void {
    this.open.set(false);
    this.confirm().open();
  }

  protected closeOnOutsideClick(event: MouseEvent): void {
    if (!(event.target instanceof Node) || !this.host.contains(event.target)) this.open.set(false);
  }
}
