import { Injectable, computed, inject, signal } from '@angular/core';
import type { CountryId, RegionId } from '@strategist/core';

import { WorldStore } from './world';

/** The country the player has in mind for a new game, before pressing Play. */
@Injectable({ providedIn: 'root' })
export class CountryChoice {
  private readonly world = inject(WorldStore);
  private readonly chosen = signal<{ country: CountryId; atRandom: boolean } | undefined>(
    undefined,
  );

  readonly country = computed(() => this.chosen()?.country);
  /** Whether the country came from Random rather than a pick on the map, so may lie off screen. */
  readonly pickedAtRandom = computed(() => this.chosen()?.atRandom ?? false);

  /** Chooses the country that owns the region; a pick beside the map chooses none. */
  pickRegion(region: RegionId | undefined): void {
    const owner =
      region === undefined ? undefined : this.world.loaded()?.world.ownership.get(region);
    this.chosen.set(owner === undefined ? undefined : { country: owner, atRandom: false });
  }

  /**
   * Chooses one of the countries that hold land, as a pick on the map can, with equal chances and
   * never the one already chosen.
   */
  pickRandom(): void {
    const owners = new Set(this.world.loaded()?.world.ownership.values());
    const countries = [...owners].filter((country) => country !== this.country());
    const country = countries[Math.floor(Math.random() * countries.length)];
    if (country !== undefined) this.chosen.set({ country, atRandom: true });
  }

  clear(): void {
    this.chosen.set(undefined);
  }
}
