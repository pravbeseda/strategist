import { Component, ElementRef, effect, inject, viewChild } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

import { GameStore } from './game';
import { Preferences } from './preferences';

/**
 * Tells the player their country has fallen, once it has lost every region and the player has
 * closed the report of the turn that lost it, and offers a new game.
 */
@Component({
  selector: 'app-fallen-dialog',
  imports: [TranslocoPipe],
  template: `
    <dialog #dialog aria-labelledby="fallen-title">
      @if (game.country(); as country) {
        <h2 id="fallen-title">
          {{ 'fallen.title' | transloco: { country: country.names[preferences.language()] } }}
        </h2>
        <p>{{ 'fallen.text' | transloco }}</p>
        <div class="actions">
          <button type="button" class="confirm" autofocus (click)="startOver(dialog)">
            {{ 'fallen.newGame' | transloco }}
          </button>
        </div>
      }
    </dialog>
  `,
  styleUrl: './dialog.css',
})
export class FallenDialog {
  protected readonly game = inject(GameStore);
  protected readonly preferences = inject(Preferences);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  constructor() {
    effect(() => {
      const dialog = this.dialog().nativeElement;
      const read = this.game.report() === undefined;
      if (this.game.defeated() && read && !dialog.open) dialog.showModal();
    });
  }

  protected startOver(dialog: HTMLDialogElement): void {
    dialog.close();
    this.game.newGame();
  }
}
