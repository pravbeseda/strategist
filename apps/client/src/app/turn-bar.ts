import { Component, inject } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

import { GameStore } from './game';
import { ICONS } from './icons';
import { InfluenceStore } from './influence';

/**
 * The button that opens the report of the last turn again, the one that turns the map to the
 * influence of the player and back, the turn number and, until the game has ended, the button that
 * ends the turn.
 */
@Component({
  selector: 'app-turn-bar',
  imports: [TranslocoPipe],
  template: `
    @if (game.state(); as state) {
      <button
        type="button"
        class="report"
        [attr.aria-label]="'report.title' | transloco"
        [attr.aria-expanded]="game.report() !== undefined"
        [disabled]="!game.hasReport()"
        (click)="game.toggleReport()"
      >
        <svg class="icon" viewBox="0 0 512 512" aria-hidden="true">
          <path [attr.d]="reportIcon" />
        </svg>
      </button>
      <button
        type="button"
        class="influence"
        [attr.aria-label]="'influence.title' | transloco"
        [attr.aria-pressed]="influence.shown()"
        (click)="influence.toggle()"
      >
        <svg class="icon" viewBox="0 0 512 512" aria-hidden="true">
          <path [attr.d]="influenceIcon" />
        </svg>
      </button>
      <span class="turn" aria-live="polite">{{
        'turn.number' | transloco: { turn: state.turn }
      }}</span>
      @if (!game.outcome()) {
        <button type="button" class="next" (click)="game.endTurn()">
          {{ 'turn.next' | transloco }}
        </button>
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
      padding: 0 min(14px, 3vw);
      font-size: min(15px, 4.2vw);
      font-weight: 600;
      white-space: nowrap;
    }
    button {
      min-height: 40px;
      border: 0;
      font: inherit;
      cursor: pointer;
    }
    .next {
      padding: 0 min(14px, 3vw);
      background: var(--accent);
      color: var(--on-accent);
      font-size: min(15px, 4.2vw);
      font-weight: 600;
      white-space: nowrap;
    }
    .report,
    .influence {
      flex: none;
      display: grid;
      place-items: center;
      width: 40px;
      padding: 0;
      border-right: 1px solid var(--border);
      background: transparent;
      color: inherit;
    }
    .report[aria-expanded='true'],
    .influence[aria-pressed='true'] {
      background: var(--accent);
      color: var(--on-accent);
    }
    .report:disabled {
      cursor: default;
    }
    .report:disabled .icon {
      opacity: 0.35;
    }
    .icon {
      width: 18px;
      height: 18px;
      fill: currentColor;
    }
    button:focus-visible {
      outline: 2px solid var(--text);
      outline-offset: -2px;
    }
  `,
})
export class TurnBar {
  protected readonly game = inject(GameStore);
  protected readonly influence = inject(InfluenceStore);
  protected readonly reportIcon = ICONS.report.path;
  protected readonly influenceIcon = ICONS.influence.path;
}
