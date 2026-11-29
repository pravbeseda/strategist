import { Injectable, signal } from '@angular/core';
import type { RegionId } from '@strategist/core';

/** What the player has picked on the map: a region, or their own country from the turn bar. */
@Injectable({ providedIn: 'root' })
export class SelectionStore {
  private readonly region = signal<RegionId | undefined>(undefined);
  private readonly hasPicked = signal(false);
  private readonly ownCountry = signal(false);

  readonly selected = this.region.asReadonly();
  /** Whether the player has picked a region yet; the hint is for the first pick only. */
  readonly picked = this.hasPicked.asReadonly();
  /** Whether the player's own country is highlighted on the map. */
  readonly countryShown = this.ownCountry.asReadonly();

  /**
   * Selects a region; picking the selected region again, or none, clears the selection. Any pick
   * ends the highlight of the player's country.
   */
  pick(region: RegionId | undefined): void {
    this.region.update((current) => (region === current ? undefined : region));
    if (region !== undefined) this.hasPicked.set(true);
    this.ownCountry.set(false);
  }

  /** Highlights the player's own country, or ends the highlight. */
  toggleCountry(): void {
    this.ownCountry.update((shown) => !shown);
  }
}
