import { Component, computed, inject, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { ALLIANCE, areAllied, mayAgree } from '@strategist/core';
import type { CountryId } from '@strategist/core';

import { ConfirmDialog } from './confirm-dialog';
import { GameStore } from './game';
import { Preferences } from './preferences';
import { WorldStore } from './world';

/**
 * The buttons that answer the call of `country` for the player's help, each with a question that tells
 * what it does first where it does more than send the other away; nothing without a call.
 */
@Component({
  selector: 'app-call-answer',
  imports: [ConfirmDialog, TranslocoPipe],
  template: `
    @if (call(); as call) {
      <button type="button" class="accept" [disabled]="call.full" (click)="agreeing.open()">
        {{ 'call.agree' | transloco }}
        @if (call.full) {
          <small>{{ 'call.full' | transloco: call }}</small>
        }
      </button>
      <button type="button" (click)="call.obliged ? refusing.open() : answer(false)">
        {{ 'call.refuse' | transloco }}
      </button>
      <app-confirm-dialog
        #agreeing
        [title]="'call.agreeTitle' | transloco: call"
        [message]="
          ((call.allied ? 'call.agreeAlly' : 'call.agreeNeighbour') | transloco: call) +
          ' ' +
          ('call.agreeText' | transloco: call)
        "
        [confirmLabel]="'call.agree' | transloco"
        [cancelLabel]="'call.cancel' | transloco"
        (confirmed)="answer(true)"
      />
      <app-confirm-dialog
        #refusing
        [title]="'call.refuseTitle' | transloco: call"
        [message]="'call.refuseText' | transloco: call"
        [confirmLabel]="'call.refuse' | transloco"
        [cancelLabel]="'call.cancel' | transloco"
        (confirmed)="answer(false)"
      />
    }
  `,
  styleUrl: './action.css',
  styles: `
    :host {
      display: flex;
      gap: 8px;
    }
    /* Takes no room while nobody calls. */
    :host(:empty) {
      display: none;
    }
    /* A closed question is no item of the row. */
    app-confirm-dialog {
      display: contents;
    }
    button {
      flex: 1 1 0;
      padding: 3px 8px;
      font-size: min(15px, 4.2vw);
      line-height: 1.2;
    }
    small {
      display: block;
      font-size: min(12px, 3.4vw);
      font-weight: 500;
    }
    button:disabled {
      opacity: 0.5;
      cursor: default;
    }
  `,
})
export class CallAnswer {
  private readonly world = inject(WorldStore);
  private readonly preferences = inject(Preferences);
  private readonly game = inject(GameStore);

  readonly country = input.required<CountryId>();

  protected readonly call = computed(() => {
    const state = this.game.state();
    const country = this.country();
    const call = state?.calls.find((other) => other.country === country);
    if (!state || !call) return undefined;
    const language = this.preferences.language();
    const name = (id: CountryId) =>
      this.world.loaded()?.world.countries.get(id)?.names[language] ?? id;
    return {
      country: name(country),
      enemy: name(call.enemy),
      obliged: call.obliged,
      allied: areAllied(state, state.country, country),
      full: !mayAgree(state, country),
      most: ALLIANCE.most,
      turns: ALLIANCE.callTurns,
      breaking: ALLIANCE.breaking,
      refusing: ALLIANCE.refusing,
    };
  });

  protected answer(agreed: boolean): void {
    this.game.answerCall(this.country(), agreed);
  }
}
