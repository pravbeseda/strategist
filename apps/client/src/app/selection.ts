import { Injectable, signal } from '@angular/core';
import type { RegionId } from '@strategist/core';

/** The region the player has selected on the map. */
@Injectable({ providedIn: 'root' })
export class SelectionStore {
  private readonly region = signal<RegionId | undefined>(undefined);
  private readonly hasPicked = signal(false);

  readonly selected = this.region.asReadonly();
  /** Whether the player has picked a region yet; the hint is for the first pick only. */
  readonly picked = this.hasPicked.asReadonly();

  /** Selects a region; picking the selected region again, or none, clears the selection. */
  pick(region: RegionId | undefined): void {
    this.region.update((current) => (region === current ? undefined : region));
    if (region !== undefined) this.hasPicked.set(true);
  }
}
