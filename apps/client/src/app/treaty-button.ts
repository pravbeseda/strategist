import { Component, computed, inject, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  ALLIANCE,
  allianceOfferChance,
  areAllied,
  BETRAYAL_TURNS,
  BORDERS_PAUSE,
  closeBorders,
  hasOpenBorders,
  leaveAlliance,
  mayAlly,
  mayLeave,
  maySign,
  offerChance,
  relationsBetween,
  TRADE_OPEN_BORDERS,
} from '@strategist/core';
import type { CountryId, GameState, World } from '@strategist/core';

import { ConfirmDialog } from './confirm-dialog';
import { GameStore } from './game';
import { Preferences } from './preferences';
import { WorldStore } from './world';

/** What two countries may sign, each with its texts under this key. */
export type Treaty = 'borders' | 'alliance';

/** What the rules say of a treaty of the player's, whichever it is. */
interface TreatyRules {
  readonly stands: (state: GameState, country: CountryId) => boolean;
  /** Whether the player may end it now. */
  readonly mayEnd: (state: GameState, country: CountryId) => boolean;
  /** The state once the player has ended it. */
  readonly ended: (state: GameState, country: CountryId) => GameState;
  readonly offers: (state: GameState) => readonly CountryId[];
  readonly offered: (state: GameState) => readonly CountryId[];
  readonly maySign: (state: GameState, world: World, country: CountryId) => boolean;
  readonly chance: (state: GameState, country: CountryId) => number;
  /** The turns before the two may sign it again. */
  readonly pause: number;
}

const RULES: Readonly<Record<Treaty, TreatyRules>> = {
  borders: {
    stands: (state, country) => hasOpenBorders(state, state.country, country),
    mayEnd: () => true,
    ended: closeBorders,
    offers: (state) => state.offers,
    offered: (state) => state.offered,
    maySign: (state, world, country) => maySign(state, world, state.country, country),
    chance: offerChance,
    pause: BORDERS_PAUSE,
  },
  alliance: {
    stands: (state, country) => areAllied(state, state.country, country),
    mayEnd: mayLeave,
    ended: leaveAlliance,
    offers: (state) => state.allianceOffers,
    offered: (state) => state.allianceOffered,
    maySign: (state, world, country) => mayAlly(state, world, state.country, country),
    chance: allianceOfferChance,
    pause: ALLIANCE.pause,
  },
};

/**
 * The button of a `treaty` with `country`, open borders or an alliance: to offer one, with the
 * chance that it agrees, to accept its own offer, to take the player's back before it is answered, or
 * to end the treaty, with a question that tells what this does first; nothing where none of these may
 * be done.
 */
@Component({
  selector: 'app-treaty-button',
  imports: [ConfirmDialog, TranslocoPipe],
  template: `
    @switch (action()?.kind) {
      @case ('offer') {
        <button type="button" [disabled]="action()?.hopeless" (click)="offer()">
          {{ treaty() + '.offer' | transloco }}
          <small>{{ 'treaty.chance' | transloco: action() }}</small>
        </button>
      }
      @case ('accept') {
        <button type="button" class="accept" (click)="offer()">
          {{ treaty() + '.offer' | transloco }}
          <small>{{ 'treaty.theirOffer' | transloco }}</small>
        </button>
      }
      @case ('withdraw') {
        <button type="button" (click)="withdraw()">
          {{ treaty() + '.withdraw' | transloco }}
          <small>{{ 'treaty.awaited' | transloco }}</small>
        </button>
      }
      @case ('end') {
        <button type="button" (click)="question.open()">{{ treaty() + '.end' | transloco }}</button>
        <app-confirm-dialog
          #question
          [title]="treaty() + '.endTitle' | transloco: action()"
          [message]="
            (action()?.points ? ('treaty.relations' | transloco: action()) + ' ' : '') +
            (treaty() + '.endText' | transloco: action())
          "
          [confirmLabel]="treaty() + '.endConfirm' | transloco"
          [cancelLabel]="'treaty.cancel' | transloco"
          (confirmed)="end()"
        />
      }
    }
  `,
  styleUrl: './action.css',
  styles: `
    :host {
      display: block;
    }
    /* Takes no room beside other buttons while there is nothing to do. */
    :host(:empty) {
      display: none;
    }
    button {
      height: 100%;
      padding: 3px 4px;
      font-size: min(15px, 4.2vw);
      line-height: 1.2;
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
  `,
})
export class TreatyButton {
  private readonly world = inject(WorldStore);
  private readonly preferences = inject(Preferences);
  private readonly game = inject(GameStore);

  readonly treaty = input.required<Treaty>();
  readonly country = input.required<CountryId>();

  protected readonly action = computed(() => {
    const state = this.game.state();
    const world = this.world.loaded()?.world;
    const country = this.country();
    const rules = RULES[this.treaty()];
    if (!state || !world) return undefined;
    const language = this.preferences.language();
    if (rules.stands(state, country)) {
      if (!rules.mayEnd(state, country)) return undefined;
      const number = new Intl.NumberFormat(language);
      const relations = (of: GameState) => relationsBetween(of, state.country, country);
      return {
        kind: 'end',
        country: world.countries.get(country)?.names[language] ?? country,
        points: relations(state) - relations(rules.ended(state, country)),
        times: number.format(TRADE_OPEN_BORDERS),
        pause: rules.pause,
        betrayal: BETRAYAL_TURNS,
      };
    }
    if (rules.offers(state).includes(country)) return { kind: 'withdraw' };
    if (!rules.maySign(state, world, country)) return undefined;
    if (rules.offered(state).includes(country)) return { kind: 'accept' };
    const chance = rules.chance(state, country);
    const percent = new Intl.NumberFormat(language, { style: 'percent' });
    return { kind: 'offer', chance: percent.format(chance), hopeless: chance === 0 };
  });

  protected offer(): void {
    if (this.treaty() === 'borders') this.game.offerBorders(this.country());
    else this.game.offerAlliance(this.country());
  }

  protected withdraw(): void {
    if (this.treaty() === 'borders') this.game.withdrawOffer(this.country());
    else this.game.withdrawAllianceOffer(this.country());
  }

  protected end(): void {
    if (this.treaty() === 'borders') this.game.closeBorders(this.country());
    else this.game.leaveAlliance(this.country());
  }
}
