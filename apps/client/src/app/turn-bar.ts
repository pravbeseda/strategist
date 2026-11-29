import { Component, inject } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

import { GameStore } from './game';
import { Preferences } from './preferences';

/** The player's country, the turn number and the button that ends the turn. */
@Component({
  selector: 'app-turn-bar',
  imports: [TranslocoPipe],
  template: `
    @if (game.state(); as state) {
      @if (game.country(); as country) {
        @let name = country.names[preferences.language()];
        <span
          class="swatch"
          role="img"
          [style.background]="country.color"
          [attr.aria-label]="'turn.country' | transloco: { country: name }"
          [title]="name"
        ></span>
      }
      <span class="turn" aria-live="polite">{{
        'turn.number' | transloco: { turn: state.turn }
      }}</span>
      <button type="button" (click)="game.endTurn()">{{ 'turn.next' | transloco }}</button>
    }
  `,
  styles: `
    :host {
      display: flex;
      align-items: center;
      border-radius: 10px;
      overflow: hidden;
      background: var(--surface);
      border: 1px solid var(--border);
      box-shadow: var(--shadow);
      color: var(--text);
    }
    .swatch {
      flex: none;
      width: 12px;
      height: 12px;
      margin-left: 14px;
      border-radius: 2px;
      border: 1px solid var(--border);
    }
    .swatch + .turn {
      padding-left: 8px;
    }
    .turn {
      padding: 0 14px;
      font-weight: 600;
      white-space: nowrap;
    }
    button {
      min-height: 40px;
      padding: 0 14px;
      border: 0;
      background: var(--accent);
      color: var(--on-accent);
      font: inherit;
      font-weight: 600;
      white-space: nowrap;
      cursor: pointer;
    }
    button:focus-visible {
      outline: 2px solid var(--text);
      outline-offset: -2px;
    }
  `,
})
export class TurnBar {
  protected readonly game = inject(GameStore);
  protected readonly preferences = inject(Preferences);
}
