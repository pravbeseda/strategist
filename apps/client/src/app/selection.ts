import { Injectable, signal } from '@angular/core';
import type { RegionId } from '@strategist/core';

/** The region the player has selected on the map. */
@Injectable({ providedIn: 'root' })
export class SelectionStore {
  readonly selected = signal<RegionId | undefined>(undefined);
}
