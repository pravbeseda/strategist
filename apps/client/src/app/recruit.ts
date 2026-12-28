import { Injectable, computed, inject, signal } from '@angular/core';
import type { RegionId } from '@strategist/core';

import { GameStore } from './game';

/** What the dialog sets for a region: the soldiers it recruits, or those it sends home. */
export type Muster = 'recruit' | 'disband';

/**
 * The recruitment or the disbanding being set: `Recruit` and `Disband` in the region panel open it,
 * and the dialog sets it.
 */
@Injectable({ providedIn: 'root' })
export class RecruitStore {
  private readonly game = inject(GameStore);
  private readonly opened = signal<{ region: RegionId; muster: Muster } | undefined>(undefined);

  /** The region whose soldiers the player is setting. */
  readonly region = computed(() => this.opened()?.region);
  readonly muster = computed(() => this.opened()?.muster ?? 'recruit');

  start(region: RegionId, muster: Muster = 'recruit'): void {
    this.opened.set({ region, muster });
  }

  /** Orders `size` soldiers recruited in the region or sent home, 0 cancelling that, and ends. */
  set(size: number): void {
    const region = this.region();
    if (region !== undefined) this.game[this.muster()](region, size);
    this.cancel();
  }

  cancel(): void {
    this.opened.set(undefined);
  }
}
