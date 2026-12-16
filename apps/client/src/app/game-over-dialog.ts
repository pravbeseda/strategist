import { Component, ElementRef, computed, effect, inject, viewChild } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

import { GameStore } from './game';
import { Preferences } from './preferences';
import { RecordSharing } from './record-sharing';

/**
 * Tells the player how the game has ended, once they have closed the report of the turn that ended
 * it: their country has fallen, having lost every region, or is victorious, holding them all after
 * the turns it took; and offers that report again, its record to share, and a new game.
 */
@Component({
  selector: 'app-game-over-dialog',
  imports: [TranslocoPipe],
  template: `
    <dialog #dialog aria-labelledby="game-over-title">
      @if (game.outcome(); as outcome) {
        @if (game.country(); as country) {
          <h2 id="game-over-title">
            {{
              'gameOver.' + outcome + '.title'
                | transloco: { country: country.names[preferences.language()] }
            }}
          </h2>
          <p>{{ 'gameOver.' + outcome + '.text' | transloco: { turns: turnsPlayed() } }}</p>
          <div class="actions">
            @if (game.hasReport()) {
              <button type="button" class="report" (click)="readReport(dialog)">
                {{ 'report.title' | transloco }}
              </button>
            }
            <button type="button" (click)="shareRecord()">
              {{ 'gameOver.shareRecord' | transloco }}
            </button>
            <button type="button" class="confirm" autofocus (click)="startOver(dialog)">
              {{ 'gameOver.newGame' | transloco }}
            </button>
          </div>
        }
      }
    </dialog>
  `,
  styleUrl: './dialog.css',
})
export class GameOverDialog {
  protected readonly game = inject(GameStore);
  protected readonly preferences = inject(Preferences);
  private readonly sharing = inject(RecordSharing);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  /** The turns played: the game has moved on to the one after the last. */
  protected readonly turnsPlayed = computed(() => (this.game.state()?.turn ?? 1) - 1);

  constructor() {
    effect(() => {
      const dialog = this.dialog().nativeElement;
      const read = this.game.report() === undefined;
      if (this.game.outcome() && read && !dialog.open) dialog.showModal();
    });
  }

  /** Makes way for the report; the dialog opens again once the player has closed it. */
  protected readReport(dialog: HTMLDialogElement): void {
    this.game.toggleReport();
    dialog.close();
  }

  protected shareRecord(): void {
    void this.sharing.share();
  }

  protected startOver(dialog: HTMLDialogElement): void {
    dialog.close();
    this.game.newGame();
  }
}
