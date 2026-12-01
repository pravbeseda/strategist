import { Component, inject } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

import { GameStore } from './game';

/** The turn number and, while the player's country stands, the button that ends the turn. */
@Component({
  selector: 'app-turn-bar',
  imports: [TranslocoPipe],
  template: `
    @if (game.state(); as state) {
      <span class="turn" aria-live="polite">{{
        'turn.number' | transloco: { turn: state.turn }
      }}</span>
      @if (!game.defeated()) {
        <button type="button" (click)="game.endTurn()">{{ 'turn.next' | transloco }}</button>
      }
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
}
