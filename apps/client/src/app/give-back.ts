import { Component, computed, inject, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { ALLIANCE, giveBack, heirOf, joiningCost, relationsBetween } from '@strategist/core';
import type { RegionId } from '@strategist/core';

import { ConfirmDialog } from './confirm-dialog';
import { GameStore } from './game';
import { Preferences } from './preferences';
import { WorldStore } from './world';

/**
 * The button that gives a region that has just joined the player back, or one they have just won to
 * the ally its people like best, its `heirOf`, with a question that tells what this does first;
 * nothing for any other region.
 */
@Component({
  selector: 'app-give-back',
  imports: [ConfirmDialog, TranslocoPipe],
  template: `
    @if (offer(); as offer) {
      <button type="button" (click)="question.open()">
        {{ offer.texts + '.button' | transloco: offer }}
      </button>
      <app-confirm-dialog
        #question
        [title]="offer.texts + '.title' | transloco: offer"
        [message]="offer.texts + '.text' | transloco: offer"
        [confirmLabel]="offer.texts + '.confirm' | transloco"
        [cancelLabel]="'giveBack.cancel' | transloco"
        (confirmed)="game.giveBack(region())"
      />
    }
  `,
  styleUrl: './action.css',
  styles: `
    button {
      margin-top: 8px;
      padding: 3px 8px;
    }
  `,
})
export class GiveBack {
  private readonly world = inject(WorldStore);
  private readonly preferences = inject(Preferences);
  protected readonly game = inject(GameStore);

  readonly region = input.required<RegionId>();

  protected readonly offer = computed(() => {
    const state = this.game.state();
    const world = this.world.loaded()?.world;
    const region = this.region();
    const heir = state && heirOf(state, region);
    if (!state || !world || heir === undefined) return undefined;
    const language = this.preferences.language();
    const after = giveBack(state, world, region);
    const gained =
      relationsBetween(after, state.country, heir) - relationsBetween(state, state.country, heir);
    const won = state.spoils[region] !== undefined;
    return {
      texts: won ? 'spoils' : 'giveBack',
      region: world.regions.get(region)?.names[language] ?? region,
      country: world.countries.get(heir)?.names[language] ?? heir,
      points: new Intl.NumberFormat(language).format(gained),
      cost: won ? ALLIANCE.keeping : joiningCost(state, state.country, heir),
    };
  });
}
