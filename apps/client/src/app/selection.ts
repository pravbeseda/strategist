import { Injectable, signal } from '@angular/core';
import type { RegionId } from '@strategist/core';

/**
 * What the player has picked: a region on the map, and what the map highlights for them, their own
 * country from the menu or a region from the turn report.
 */
@Injectable({ providedIn: 'root' })
export class SelectionStore {
  private readonly region = signal<RegionId | undefined>(undefined);
  private readonly ownCountry = signal(false);
  /** Never equal to its last value, so that a region shown again is centred on again. */
  private readonly highlighted = signal<RegionId | undefined>(undefined, { equal: () => false });

  readonly selected = this.region.asReadonly();
  /** Whether the player's own country is highlighted on the map. */
  readonly countryShown = this.ownCountry.asReadonly();
  /** The region highlighted on the map, if one is. */
  readonly regionShown = this.highlighted.asReadonly();

  /**
   * Selects a region; picking the selected region again, or none, clears the selection. Any pick
   * ends the highlight.
   */
  pick(region: RegionId | undefined): void {
    this.region.update((current) => (region === current ? undefined : region));
    this.endHighlight();
  }

  /** Clears the selection, keeping the highlight. */
  clear(): void {
    this.region.set(undefined);
  }

  /** Highlights the player's own country, or ends the highlight. */
  toggleCountry(): void {
    this.ownCountry.update((shown) => !shown);
    this.highlighted.set(undefined);
  }

  /** Highlights a region in place of what is highlighted. */
  showRegion(region: RegionId): void {
    this.ownCountry.set(false);
    this.highlighted.set(region);
  }

  endHighlight(): void {
    this.ownCountry.set(false);
    this.highlighted.set(undefined);
  }
}
