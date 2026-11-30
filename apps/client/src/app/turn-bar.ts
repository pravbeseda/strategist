import { Component, inject } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

import { GameStore } from './game';
import { Preferences } from './preferences';
import { SelectionStore } from './selection';

/**
 * The player's country, which highlights it on the map, the turn number and, while the country
 * stands, the button that ends the turn.
 */
@Component({
  selector: 'app-turn-bar',
  imports: [TranslocoPipe],
  template: `
    @if (game.state(); as state) {
      @if (game.country(); as country) {
        @let name = country.names[preferences.language()];
        <button
          type="button"
          class="country"
          [attr.aria-label]="'turn.country' | transloco: { country: name }"
          [attr.aria-pressed]="selection.countryShown()"
          [title]="name"
          (click)="selection.toggleCountry()"
        >
          <span class="swatch" [style.background]="country.color"></span>
        </button>
      }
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
    .country {
      display: flex;
      align-items: center;
      padding: 0 8px 0 14px;
      background: transparent;
    }
    .country[aria-pressed='true'] {
      background: var(--border);
    }
    .swatch {
      width: 12px;
      height: 12px;
      border-radius: 2px;
      border: 1px solid var(--border);
    }
    .country + .turn {
      padding-left: 0;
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
  protected readonly selection = inject(SelectionStore);
}
