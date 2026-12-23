import { Component, computed, inject, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { formerHolder, giveBack, joiningCost, relationsBetween } from '@strategist/core';
import type { RegionId } from '@strategist/core';

import { ConfirmDialog } from './confirm-dialog';
import { GameStore } from './game';
import { Preferences } from './preferences';
import { WorldStore } from './world';

/**
 * The button that gives a region that has just joined the player back to its `formerHolder`, with a
 * question that tells what this does first; nothing for any other region.
 */
@Component({
  selector: 'app-give-back',
  imports: [ConfirmDialog, TranslocoPipe],
  template: `
    @if (offer(); as offer) {
      <button type="button" (click)="question.open()">
        {{ 'giveBack.button' | transloco: offer }}
      </button>
      <app-confirm-dialog
        #question
        [title]="'giveBack.title' | transloco: offer"
        [message]="'giveBack.text' | transloco: offer"
        [confirmLabel]="'giveBack.confirm' | transloco"
        [cancelLabel]="'giveBack.cancel' | transloco"
        (confirmed)="game.giveBack(region())"
      />
    }
  `,
  styles: `
    button {
      box-sizing: border-box;
      width: 100%;
      min-height: 44px;
      margin-top: 8px;
      padding: 3px 8px;
      border: 1px solid var(--border);
      border-radius: 8px;
      background: transparent;
      color: var(--text);
      font: inherit;
      font-weight: 600;
      cursor: pointer;
    }
    button:focus-visible {
      outline: 2px solid var(--accent);
      outline-offset: 2px;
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
    const former = state && formerHolder(state, region);
    if (!state || !world || former === undefined) return undefined;
    const language = this.preferences.language();
    const after = giveBack(state, world, region);
    const gained =
      relationsBetween(after, state.country, former) -
      relationsBetween(state, state.country, former);
    return {
      region: world.regions.get(region)?.names[language] ?? region,
      country: world.countries.get(former)?.names[language] ?? former,
      points: new Intl.NumberFormat(language).format(gained),
      cost: joiningCost(state, state.country, former),
    };
  });
}
