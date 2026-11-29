import { Injectable, inject, linkedSignal } from '@angular/core';
import { endTurn, newGame } from '@strategist/core';

import { WorldStore } from './world';

/** The game in progress; a new one starts whenever a world is loaded. */
@Injectable({ providedIn: 'root' })
export class GameStore {
  private readonly world = inject(WorldStore);
  private readonly game = linkedSignal(() => {
    const loaded = this.world.loaded();
    return loaded && newGame(loaded.world);
  });

  readonly state = this.game.asReadonly();

  endTurn(): void {
    this.game.update((state) => state && endTurn(state));
  }
}
