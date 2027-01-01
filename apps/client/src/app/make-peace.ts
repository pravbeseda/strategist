import { Component, computed, inject, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { ALLIANCE, desertedBy, ordersAgainst, turnsToPeace, warBetween } from '@strategist/core';
import type { CountryId } from '@strategist/core';

import { ConfirmDialog } from './confirm-dialog';
import { GameStore } from './game';
import { Preferences } from './preferences';
import { WorldStore } from './world';

/**
 * The button that makes peace with `country`, with a question that tells what this does first;
 * nothing unless the country is at war with the player and agrees to peace.
 */
@Component({
  selector: 'app-make-peace',
  imports: [ConfirmDialog, TranslocoPipe],
  template: `
    @if (agreed(); as agreed) {
      <button type="button" class="make-peace accept" (click)="question.open()">
        {{ 'peace.confirm' | transloco }}
      </button>
      <app-confirm-dialog
        #question
        [title]="'peace.title' | transloco: agreed"
        [message]="
          ((agreed.cancelsOrders ? 'peace.textCancellingOrders' : 'peace.text') | transloco) +
          (agreed.allies ? ' ' + ('peace.deserting' | transloco: agreed) : '') +
          (agreed.joining ? ' ' + ('peace.askingAgain' | transloco: agreed) : '')
        "
        [confirmLabel]="'peace.confirm' | transloco"
        [cancelLabel]="'peace.cancel' | transloco"
        (confirmed)="game.makePeace(country())"
      />
    }
  `,
  styleUrl: './action.css',
  styles: `
    :host {
      display: block;
    }
    /* Takes no room while there is no peace to make. */
    :host(:empty) {
      display: none;
    }
    button {
      padding: 3px 8px;
      font-size: min(15px, 4.2vw);
    }
  `,
})
export class MakePeace {
  private readonly world = inject(WorldStore);
  private readonly preferences = inject(Preferences);
  protected readonly game = inject(GameStore);

  readonly country = input.required<CountryId>();

  protected readonly agreed = computed(() => {
    const state = this.game.state();
    const country = this.country();
    if (!state || turnsToPeace(state, country) !== 0) return undefined;
    const name = (id: CountryId) =>
      this.world.loaded()?.world.countries.get(id)?.names[this.preferences.language()] ?? id;
    return {
      country: name(country),
      /** Those it would leave at war with the country. */
      allies: desertedBy(state, country).map(name).join(', '),
      cost: ALLIANCE.deserting,
      /** Those the player agreed to take in whose consent it takes back. */
      joining: state.petitions
        .filter((petition) => petition.agreed && warBetween(state, petition.country, country))
        .map((petition) => name(petition.country))
        .join(', '),
      cancelsOrders: ordersAgainst(state, country).length > 0,
    };
  });
}
