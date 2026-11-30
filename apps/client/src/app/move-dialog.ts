import {
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { orderedOut } from '@strategist/core';

import { GameStore } from './game';
import { MoveStore } from './move';
import { Preferences } from './preferences';
import { WorldStore } from './world';

/**
 * Sizes the detachment of a move order with a slider, up to the soldiers not yet ordered out and
 * half of them at first, and sends it; into a foreign region, as an attack on the garrison it shows.
 */
@Component({
  selector: 'app-move-dialog',
  imports: [TranslocoPipe],
  template: `
    <dialog #dialog aria-labelledby="move-title" (close)="closed(dialog.returnValue)">
      @if (details(); as details) {
        <h2 id="move-title">{{ details.title | transloco: { region: details.target } }}</h2>
        @if (details.defenders !== undefined) {
          <p class="defenders">
            {{ 'move.defenders' | transloco: { soldiers: grouped(details.defenders) } }}
          </p>
        }
        <label class="size">
          <input
            type="range"
            min="1"
            [max]="details.available"
            [value]="size()"
            (input)="resize($event)"
          />
          <span>{{
            'move.size'
              | transloco: { soldiers: grouped(size()), available: grouped(details.available) }
          }}</span>
        </label>
        <div class="actions">
          <button type="button" (click)="dialog.close('cancel')">
            {{ 'move.cancel' | transloco }}
          </button>
          <button #send type="button" class="confirm" (click)="dialog.close('send')">
            {{ 'move.send' | transloco }}
          </button>
        </div>
      }
    </dialog>
  `,
  styleUrl: './dialog.css',
  styles: `
    .defenders {
      margin-bottom: 10px;
      font-variant-numeric: tabular-nums;
    }
    .size {
      display: flex;
      flex-direction: column;
      gap: 6px;
      margin-bottom: 16px;
      font-variant-numeric: tabular-nums;
    }
    input {
      width: min(300px, calc(100vw - 72px));
      accent-color: var(--accent);
    }
  `,
})
export class MoveDialog {
  private readonly move = inject(MoveStore);
  private readonly game = inject(GameStore);
  private readonly world = inject(WorldStore);
  private readonly preferences = inject(Preferences);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly sendButton = viewChild<ElementRef<HTMLButtonElement>>('send');
  private readonly injector = inject(Injector);

  protected readonly size = signal(1);
  protected readonly details = computed(() => {
    const from = this.move.from();
    const to = this.move.to();
    const state = this.game.state();
    const target = to === undefined ? undefined : this.world.loaded()?.world.regions.get(to);
    if (!state || from === undefined || !target) return undefined;
    const foreign = state.ownership[target.id] !== state.country;
    return {
      title: foreign ? 'move.attack' : 'move.title',
      target: target.names[this.preferences.language()],
      available: (state.army[from] ?? 0) - orderedOut(state, from),
      defenders: foreign ? (state.army[target.id] ?? 0) : undefined,
    };
  });

  constructor() {
    // A chosen target opens the dialog.
    effect(() => {
      const details = this.details();
      const dialog = this.dialog().nativeElement;
      if (!details || dialog.open) return;
      this.size.set(Math.ceil(details.available / 2));
      // An Escape keeps the last answer in WebKit, as the specification says; clear it per order.
      dialog.returnValue = '';
      dialog.showModal();
      // The content renders after the dialog opens, too late for `autofocus`.
      afterNextRender(() => this.sendButton()?.nativeElement.focus(), { injector: this.injector });
    });
  }

  protected grouped(count: number): string {
    return new Intl.NumberFormat(this.preferences.language()).format(count);
  }

  protected resize(event: Event): void {
    this.size.set(Number((event.target as HTMLInputElement).value));
  }

  protected closed(returnValue: string): void {
    if (returnValue === 'send') this.move.send(this.size());
    else this.move.cancel();
  }
}
