import { Injectable, inject, signal } from '@angular/core';
import type { RegionId } from '@strategist/core';

import { GameStore } from './game';

/** The recruitment being set: `Recruit` in the region panel opens it, and the dialog sets it. */
@Injectable({ providedIn: 'root' })
export class RecruitStore {
  private readonly game = inject(GameStore);
  private readonly opened = signal<RegionId | undefined>(undefined);

  /** The region whose recruitment the player is setting. */
  readonly region = this.opened.asReadonly();

  start(region: RegionId): void {
    this.opened.set(region);
  }

  /** Orders `size` recruits in the region, 0 cancelling its recruitment, and ends. */
  set(size: number): void {
    const region = this.region();
    if (region !== undefined) this.game.recruit(region, size);
    this.cancel();
  }

  cancel(): void {
    this.opened.set(undefined);
  }
}
