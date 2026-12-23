import { Component, computed, inject, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  BETRAYAL_TURNS,
  BORDERS_PAUSE,
  closeBorders,
  hasOpenBorders,
  maySign,
  offerChance,
  relationsBetween,
  TRADE_OPEN_BORDERS,
} from '@strategist/core';
import type { CountryId } from '@strategist/core';

import { ConfirmDialog } from './confirm-dialog';
import { GameStore } from './game';
import { Preferences } from './preferences';
import { WorldStore } from './world';

/**
 * The button of a treaty of open borders with `country`: to offer one, with the chance that it
 * agrees, to accept its own offer, to take the player's back before it is answered, or to close the
 * borders, with a question that tells what this does first; nothing where none of these may be done.
 */
@Component({
  selector: 'app-open-borders',
  imports: [ConfirmDialog, TranslocoPipe],
  template: `
    @switch (action()?.kind) {
      @case ('offer') {
        <button
          type="button"
          [disabled]="action()?.hopeless"
          (click)="game.offerBorders(country())"
        >
          {{ 'borders.offer' | transloco }}
          <small>{{ 'borders.chance' | transloco: action() }}</small>
        </button>
      }
      @case ('accept') {
        <button type="button" class="accept" (click)="game.offerBorders(country())">
          {{ 'borders.offer' | transloco }}
          <small>{{ 'borders.theirOffer' | transloco }}</small>
        </button>
      }
      @case ('withdraw') {
        <button type="button" (click)="game.withdrawOffer(country())">
          {{ 'borders.withdraw' | transloco }}
          <small>{{ 'borders.awaited' | transloco }}</small>
        </button>
      }
      @case ('close') {
        <button type="button" (click)="question.open()">{{ 'borders.close' | transloco }}</button>
        <app-confirm-dialog
          #question
          [title]="'borders.closeTitle' | transloco: action()"
          [message]="
            (action()?.points ? ('borders.closeRelations' | transloco: action()) + ' ' : '') +
            ('borders.closeText' | transloco: action())
          "
          [confirmLabel]="'borders.closeConfirm' | transloco"
          [cancelLabel]="'borders.cancel' | transloco"
          (confirmed)="game.closeBorders(country())"
        />
      }
    }
  `,
  styles: `
    :host {
      display: block;
    }
    /* Takes no room beside other buttons while there is nothing to do. */
    :host(:empty) {
      display: none;
    }
    button {
      box-sizing: border-box;
      width: 100%;
      height: 100%;
      min-height: 44px;
      padding: 3px 4px;
      border: 1px solid var(--border);
      border-radius: 8px;
      background: transparent;
      color: var(--text);
      font: inherit;
      font-size: min(15px, 4.2vw);
      font-weight: 600;
      line-height: 1.2;
      cursor: pointer;
    }
    .accept {
      border-color: transparent;
      background: var(--accent);
      color: var(--on-accent);
    }
    small {
      display: block;
      color: var(--muted);
      font-size: min(12px, 3.4vw);
      font-weight: 500;
    }
    .accept small {
      color: inherit;
    }
    button:disabled {
      opacity: 0.5;
      cursor: default;
    }
    button:focus-visible {
      outline: 2px solid var(--accent);
      outline-offset: 2px;
    }
  `,
})
export class OpenBorders {
  private readonly world = inject(WorldStore);
  private readonly preferences = inject(Preferences);
  protected readonly game = inject(GameStore);

  readonly country = input.required<CountryId>();

  protected readonly action = computed(() => {
    const state = this.game.state();
    const world = this.world.loaded()?.world;
    const country = this.country();
    if (!state || !world) return undefined;
    const language = this.preferences.language();
    if (hasOpenBorders(state, state.country, country)) {
      const number = new Intl.NumberFormat(language);
      const relations = (of: typeof state) => relationsBetween(of, state.country, country);
      return {
        kind: 'close',
        country: world.countries.get(country)?.names[language] ?? country,
        points: relations(state) - relations(closeBorders(state, country)),
        times: number.format(TRADE_OPEN_BORDERS),
        pause: BORDERS_PAUSE,
        betrayal: BETRAYAL_TURNS,
      };
    }
    if (state.offers.includes(country)) return { kind: 'withdraw' };
    if (!maySign(state, world, state.country, country)) return undefined;
    if (state.offered.includes(country)) return { kind: 'accept' };
    const chance = offerChance(state, country);
    const percent = new Intl.NumberFormat(language, { style: 'percent' });
    return { kind: 'offer', chance: percent.format(chance), hopeless: chance === 0 };
  });
}
