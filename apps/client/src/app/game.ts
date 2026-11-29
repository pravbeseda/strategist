import { ErrorHandler, Injectable, PendingTasks, effect, inject, signal } from '@angular/core';
import { endTurn, fromSave, newGame, toSave } from '@strategist/core';
import type { GameState, World } from '@strategist/core';

import { GAME_STORAGE } from './game-storage';
import { WorldStore } from './world';

/** The game in progress: resumed from storage when a world loads, and saved after every change. */
@Injectable({ providedIn: 'root' })
export class GameStore {
  private readonly world = inject(WorldStore);
  private readonly storage = inject(GAME_STORAGE);
  private readonly pendingTasks = inject(PendingTasks);
  private readonly errorHandler = inject(ErrorHandler);
  private readonly game = signal<GameState | undefined>(undefined);
  private readonly dropped = signal(false);
  /** The saves in flight, one after another, so that a slow storage cannot keep an older game. */
  private saving = Promise.resolve();

  readonly state = this.game.asReadonly();
  /** Whether a stored game did not fit and a new one started; the next turn or new game clears it. */
  readonly droppedSave = this.dropped.asReadonly();

  constructor() {
    effect(() => {
      const loaded = this.world.loaded();
      if (loaded) this.pendingTasks.run(() => this.resume(loaded.world));
    });
  }

  endTurn(): void {
    const state = this.game();
    if (state) this.play(endTurn(state));
  }

  /** Starts over; does nothing before the game has started, so that resuming cannot undo it. */
  newGame(): void {
    const loaded = this.world.loaded();
    if (loaded && this.game()) this.play(newGame(loaded.world));
  }

  private async resume(world: World): Promise<void> {
    const saved = await this.storage.load();
    const restored = saved === undefined ? undefined : fromSave(world, saved);
    this.play(restored ?? newGame(world), saved !== undefined && !restored);
  }

  private play(state: GameState, dropped = false): void {
    this.game.set(state);
    this.dropped.set(dropped);
    const save = toSave(state);
    this.saving = this.saving
      .then(() => this.storage.save(save))
      .catch((error: unknown) => {
        this.errorHandler.handleError(error);
      });
    this.pendingTasks.run(() => this.saving);
  }
}
