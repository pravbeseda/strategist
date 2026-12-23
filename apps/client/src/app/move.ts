import { Injectable, computed, inject, signal } from '@angular/core';
import { orderTargets } from '@strategist/core';
import type { RegionId } from '@strategist/core';

import { GameStore } from './game';
import { SelectionStore } from './selection';
import { WorldStore } from './world';

/**
 * The move order in the making: `Move` in the region panel starts it from a region, a pick on the
 * map chooses its target, and the dialog sizes and sends the detachment.
 */
@Injectable({ providedIn: 'root' })
export class MoveStore {
  private readonly world = inject(WorldStore);
  private readonly game = inject(GameStore);
  private readonly selection = inject(SelectionStore);
  private readonly origin = signal<RegionId | undefined>(undefined);
  private readonly target = signal<RegionId | undefined>(undefined);

  /** The region a detachment would leave, while the player is giving the order. */
  readonly from = this.origin.asReadonly();
  /** The target chosen, while the player sizes the detachment. */
  readonly to = this.target.asReadonly();
  /** Where a detachment from `from` may march. */
  readonly targets = computed(() => {
    const from = this.from();
    const state = this.game.state();
    const loaded = this.world.loaded();
    return from !== undefined && state && loaded ? orderTargets(state, loaded.world, from) : [];
  });

  start(from: RegionId): void {
    this.origin.set(from);
    this.target.set(undefined);
  }

  /**
   * Takes a pick on one of the targets, which ends the highlight as any pick on the map does, and
   * returns `true`; any other pick ends the move.
   */
  pick(region: RegionId | undefined): boolean {
    if (region !== undefined && this.targets().includes(region)) {
      this.target.set(region);
      this.selection.endHighlight();
      return true;
    }
    this.cancel();
    return false;
  }

  send(size: number): void {
    const from = this.from();
    const to = this.to();
    if (from !== undefined && to !== undefined) this.game.order({ from, to, size });
    this.cancel();
  }

  cancel(): void {
    this.origin.set(undefined);
    this.target.set(undefined);
  }
}
