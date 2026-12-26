import { Injectable, computed, inject } from '@angular/core';
import {
  budget,
  freeTreasury,
  fromSave,
  mostShare,
  NO_SHARES,
  SHARED_LINES,
  withRecruits,
} from '@strategist/core';
import type { SharedLine, Shares } from '@strategist/core';

import { GameStore } from './game';
import { WorldStore } from './world';

/**
 * The shares of the player's budget as the player moves them, one line at a time: the others keep
 * theirs, and what the line takes comes from what is left for the treasury, then from what the
 * treasury holds, as far as `mostShare` lets it. With them the shares the turn began with.
 */
@Injectable({ providedIn: 'root' })
export class SharesStore {
  private readonly game = inject(GameStore);
  private readonly world = inject(WorldStore);

  readonly kept = computed((): Shares => {
    const state = this.game.state();
    return state?.countries[state.country]?.shares ?? NO_SHARES;
  });

  /** The shares the last turn ended with, or the game began with. */
  private readonly recorded = computed((): Shares | undefined => {
    const parts = this.game.record()?.parts;
    const played = parts?.findLast(({ turns }) => turns.length > 0);
    const last = played?.turns.at(-1)?.shares;
    if (last) return { ...last, ...this.game.cuts() };
    const world = this.world.loaded()?.world;
    const start = world && fromSave(world, parts?.[0]?.start);
    return start?.countries[start.country]?.shares;
  });
  readonly started = computed(() => this.recorded() ?? this.kept());
  readonly changed = computed(() => {
    const kept = this.kept();
    const started = this.started();
    return SHARED_LINES.some((line) => kept[line] !== started[line]);
  });

  /** The most percent each line may be raised to. */
  readonly most = computed((): Shares => {
    const state = this.game.state();
    const world = this.world.loaded()?.world;
    const kept = this.kept();
    if (!state || !world) return kept;
    const { disposable } = budget(withRecruits(state, state.recruits), world, state.country);
    const most = (line: SharedLine) => mostShare(kept, line, disposable, freeTreasury(state));
    return {
      welfare: most('welfare'),
      espionage: most('espionage'),
      culture: most('culture'),
      training: most('training'),
    };
  });

  /** The shares with `percent` for `line`, or as near to it as it may come. */
  moved(line: SharedLine, percent: number): Shares {
    return { ...this.kept(), [line]: Math.min(this.most()[line], Math.max(0, percent)) };
  }

  /** Spends the shares that `moved` gives. */
  set(line: SharedLine, percent: number): void {
    this.game.setShares(this.moved(line, percent));
  }

  /** Puts the shares back to where they stood as the turn began. */
  undo(): void {
    this.game.setShares(this.started());
  }
}
