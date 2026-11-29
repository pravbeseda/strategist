import { Injectable, inject, signal } from '@angular/core';
import type { CountryId, RegionId } from '@strategist/core';

import { WorldStore } from './world';

/** The country the player has in mind for a new game, before pressing Play. */
@Injectable({ providedIn: 'root' })
export class CountryChoice {
  private readonly world = inject(WorldStore);
  private readonly chosen = signal<CountryId | undefined>(undefined);

  readonly country = this.chosen.asReadonly();

  /** Chooses the country that owns the region; a pick beside the map chooses none. */
  pickRegion(region: RegionId | undefined): void {
    const ownership = this.world.loaded()?.world.ownership;
    this.chosen.set(region === undefined ? undefined : ownership?.get(region));
  }

  /** Chooses one of the countries with equal chances, never the one already chosen. */
  pickRandom(): void {
    const countries = [...(this.world.loaded()?.world.countries.keys() ?? [])].filter(
      (country) => country !== this.chosen(),
    );
    if (countries.length > 0) {
      this.chosen.set(countries[Math.floor(Math.random() * countries.length)]);
    }
  }

  clear(): void {
    this.chosen.set(undefined);
  }
}
