import { Injectable, signal } from '@angular/core';
import type { RegionId } from '@strategist/core';

/** What the player has picked on the map: a region, or their own country from the menu. */
@Injectable({ providedIn: 'root' })
export class SelectionStore {
  private readonly region = signal<RegionId | undefined>(undefined);
  private readonly ownCountry = signal(false);

  readonly selected = this.region.asReadonly();
  /** Whether the player's own country is highlighted on the map. */
  readonly countryShown = this.ownCountry.asReadonly();

  /**
   * Selects a region; picking the selected region again, or none, clears the selection. Any pick
   * ends the highlight of the player's country.
   */
  pick(region: RegionId | undefined): void {
    this.region.update((current) => (region === current ? undefined : region));
    this.ownCountry.set(false);
  }

  /** Clears the selection, keeping the highlight of the player's country. */
  clear(): void {
    this.region.set(undefined);
  }

  /** Highlights the player's own country, or ends the highlight. */
  toggleCountry(): void {
    this.ownCountry.update((shown) => !shown);
  }
}
