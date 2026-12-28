import {
  Component,
  ElementRef,
  Injector,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  ARMY,
  armyUpkeep,
  countryTotals,
  disbandable,
  mustered,
  recruitable,
  setDisbanding,
  setRecruitment,
} from '@strategist/core';
import type { GameState } from '@strategist/core';

import { openModal } from './dialog';
import { GameStore } from './game';
import { Preferences } from './preferences';
import { RecruitStore } from './recruit';
import { WorldStore } from './world';

/**
 * Sets a region's recruitment with a slider, from 0, which cancels it, to the most the region may
 * recruit: at the recruitment ordered, or at half the most for a new one. It sets a disbanding the
 * same way, with what the army costs before and after it.
 */
@Component({
  selector: 'app-recruit-dialog',
  imports: [TranslocoPipe],
  template: `
    <dialog #dialog aria-labelledby="recruit-title" (close)="closed(dialog.returnValue)">
      @if (details(); as details) {
        <h2 id="recruit-title">
          {{ details.muster + '.title' | transloco: { region: details.region } }}
        </h2>
        @if (details.muster === 'recruit') {
          <p class="price">{{ 'recruit.price' | transloco: { coins: grouped(price) } }}</p>
        }
        <label class="size">
          <input
            type="range"
            min="0"
            [max]="details.most"
            [value]="size()"
            (input)="resize($event)"
          />
          <span>{{
            'recruit.size' | transloco: { soldiers: grouped(size()), most: grouped(details.most) }
          }}</span>
        </label>
        @if (details.muster === 'recruit') {
          <p class="cost">{{ 'recruit.cost' | transloco: { coins: grouped(size() * price) } }}</p>
        }
        @if (upkeep(); as costs) {
          <p class="upkeep">{{ 'disband.upkeep' | transloco: costs }}</p>
        }
        @if (training(); as levels) {
          <p class="training">{{ 'recruit.training' | transloco: levels }}</p>
        }
        <div class="actions">
          <button type="button" (click)="dialog.close('cancel')">
            {{ 'recruit.cancel' | transloco }}
          </button>
          <button #confirm type="button" class="confirm" (click)="dialog.close('set')">
            {{ details.muster + '.confirm' | transloco }}
          </button>
        </div>
      }
    </dialog>
  `,
  styleUrl: './dialog.css',
  styles: `
    .price,
    .cost,
    .upkeep,
    .training {
      font-variant-numeric: tabular-nums;
    }
    .price {
      margin-bottom: 10px;
    }
  `,
})
export class RecruitDialog {
  private readonly recruiting = inject(RecruitStore);
  private readonly game = inject(GameStore);
  private readonly world = inject(WorldStore);
  private readonly preferences = inject(Preferences);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly confirmButton = viewChild<ElementRef<HTMLButtonElement>>('confirm');
  private readonly injector = inject(Injector);

  protected readonly price = ARMY.recruitPrice;
  protected readonly size = signal(0);
  protected readonly details = computed(() => {
    const id = this.recruiting.region();
    const state = this.game.state();
    const region = id === undefined ? undefined : this.world.loaded()?.world.regions.get(id);
    if (!state || !region) return undefined;
    const muster = this.recruiting.muster();
    const [most, ordered] =
      muster === 'recruit'
        ? [recruitable(state, region.id), state.recruits[region.id]]
        : [disbandable(state, region.id), state.disbanding[region.id]];
    return { region: region.names[this.preferences.language()], muster, most, ordered };
  });

  /** The level of the army, and the one all the recruits ordered leave it, unless it has none. */
  protected readonly training = computed(() => {
    const id = this.recruiting.region();
    const state = this.game.state();
    const details = this.details();
    if (!state || id === undefined || details?.muster !== 'recruit') return undefined;
    const level = (of: GameState) => Math.round(of.countries[of.country]?.training ?? 0);
    const before = level(state);
    // Between two regions the slider may still stand past what the new one recruits.
    const size = Math.min(this.size(), details.most);
    const after = level(mustered(setRecruitment(state, id, size)));
    return before > 0 ? { before: String(before), after: String(after) } : undefined;
  });

  /** What the army costs a turn without the disbanding being set, and with it. */
  protected readonly upkeep = computed(() => {
    const id = this.recruiting.region();
    const state = this.game.state();
    const details = this.details();
    if (!state || id === undefined || details?.muster !== 'disband') return undefined;
    const cost = (size: number) => {
      const { army, population } = countryTotals(
        mustered(setDisbanding(state, id, size)),
        state.country,
      );
      return this.grouped(Math.round(armyUpkeep(army, population)));
    };
    return { before: cost(0), after: cost(Math.min(this.size(), details.most)) };
  });

  constructor() {
    // A region to recruit in opens the dialog.
    effect(() => {
      const details = this.details();
      const dialog = this.dialog().nativeElement;
      if (!details || dialog.open) return;
      this.size.set(details.ordered ?? Math.ceil(details.most / 2));
      openModal(dialog, {
        target: () => this.confirmButton()?.nativeElement,
        injector: this.injector,
      });
    });
  }

  protected grouped(count: number): string {
    return new Intl.NumberFormat(this.preferences.language()).format(count);
  }

  protected resize(event: Event): void {
    this.size.set(Number((event.target as HTMLInputElement).value));
  }

  protected closed(returnValue: string): void {
    if (returnValue === 'set') this.recruiting.set(this.size());
    else this.recruiting.cancel();
  }
}
