import { Component, computed, inject, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import type { CountryId } from '@strategist/core';

import { ConfirmDialog } from './confirm-dialog';
import { GameStore } from './game';
import { Petitions } from './petitions';

/**
 * The buttons that answer the petition of `country` to join the player: one that agrees, after a
 * question that tells what it brings, and one that refuses, or the one that takes the consent back
 * before the turn ends; nothing without a petition.
 */
@Component({
  selector: 'app-petition-answer',
  imports: [ConfirmDialog, TranslocoPipe],
  template: `
    @if (petition(); as petition) {
      @if (petition.agreed) {
        <button type="button" (click)="game.consent(country(), false)">
          {{ 'petition.withdraw' | transloco }}
        </button>
      } @else {
        <button type="button" class="accept" (click)="question.open()">
          {{ 'petition.agree' | transloco }}
        </button>
        <button type="button" (click)="game.declinePetition(country())">
          {{ 'petition.refuse' | transloco }}
        </button>
        <app-confirm-dialog
          #question
          [title]="'petition.title' | transloco: petition.params"
          [message]="
            ('petition.text' | transloco) +
            ' ' +
            ('petition.dowry' | transloco: petition.params) +
            (petition.brings === 'war' ? ' ' + ('petition.wars' | transloco: petition.params) : '')
          "
          [confirmLabel]="'petition.agree' | transloco"
          [cancelLabel]="'petition.cancel' | transloco"
          (confirmed)="game.consent(country(), true)"
        />
      }
    }
  `,
  styleUrl: './action.css',
  styles: `
    :host {
      display: flex;
      gap: 8px;
    }
    /* Takes no room while nobody asks. */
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
  `,
})
export class PetitionAnswer {
  protected readonly game = inject(GameStore);
  private readonly petitions = inject(Petitions);

  readonly country = input.required<CountryId>();

  protected readonly petition = computed(() => this.petitions.of(this.country()));
}
