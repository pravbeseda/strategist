import { Component, computed, inject, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  ALLIANCE,
  handOver,
  heirOf,
  heirsOf,
  joiningCost,
  relationsBetween,
  staysOnGuard,
} from '@strategist/core';
import type { CountryId, GameState, RegionId, World } from '@strategist/core';

import { ConfirmDialog } from './confirm-dialog';
import { GameStore } from './game';
import { Preferences } from './preferences';
import { WorldStore } from './world';

/**
 * A button for each country the player may hand a region over to, with a question that tells what
 * this does first: for the one that waits for the region this turn, its `heirOf`, for the others
 * with a claim to it, or for all; nothing for a region no one may get.
 */
@Component({
  selector: 'app-hand-over',
  imports: [ConfirmDialog, TranslocoPipe],
  template: `
    @for (offer of offers(); track offer.to) {
      <button type="button" (click)="question.open()">
        {{ offer.texts + '.button' | transloco: offer }}
      </button>
      <app-confirm-dialog
        #question
        [title]="offer.texts + '.title' | transloco: offer"
        [message]="offer.texts + '.text' | transloco: offer"
        [confirmLabel]="offer.texts + '.confirm' | transloco"
        [cancelLabel]="'giveBack.cancel' | transloco"
        (confirmed)="game.handOver(region(), offer.to)"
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
export class HandOver {
  private readonly world = inject(WorldStore);
  private readonly preferences = inject(Preferences);
  protected readonly game = inject(GameStore);

  readonly region = input.required<RegionId>();
  readonly to = input<'waiting' | 'others' | 'all'>('all');

  protected readonly offers = computed(() => {
    const state = this.game.state();
    const world = this.world.loaded()?.world;
    const region = this.region();
    if (!state || !world) return [];
    const waiting = heirOf(state, region);
    const language = this.preferences.language();
    const whole = new Intl.NumberFormat(language);
    return heirsOf(state, world, region)
      .filter((to) => this.to() === 'all' || (to === waiting) === (this.to() === 'waiting'))
      .map((to) => ({
        to,
        texts: to === waiting ? waitingTexts(state, region) : claimTexts(state, region, to),
        region: world.regions.get(region)?.names[language] ?? region,
        country: world.countries.get(to)?.names[language] ?? to,
        soldiers: whole.format(state.army[region] ?? 0),
        points: whole.format(gainOf(state, world, region, to)),
        cost:
          state.spoils[region] === undefined
            ? joiningCost(state, state.country, to)
            : ALLIANCE.keeping,
      }));
  });
}

/** What handing `region` over to `to` adds to their relations with the player. */
function gainOf(state: GameState, world: World, region: RegionId, to: CountryId): number {
  const after = handOver(state, world, region, to);
  return relationsBetween(after, state.country, to) - relationsBetween(state, state.country, to);
}

/** The texts for a country that waits for a region, which it resents to lose. */
const waitingTexts = (state: GameState, region: RegionId): string =>
  state.spoils[region] === undefined ? 'giveBack' : 'spoils';

/** The texts for a country with a claim to a region: a destroyed one, an ally or any other. */
function claimTexts(state: GameState, region: RegionId, to: CountryId): string {
  if (!Object.values(state.ownership).includes(to)) return 'revive';
  return staysOnGuard(state, region, to) ? 'handOverToAlly' : 'handOver';
}
