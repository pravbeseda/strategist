import { Injectable, computed, inject, signal } from '@angular/core';
import { fromSave, NO_SHARES, SHARED_LINES, withShare } from '@strategist/core';
import type { LockedShare, Seed, SharedLine, Shares } from '@strategist/core';

import { GameStore } from './game';
import { PREFERENCE_STORAGE } from './preferences';
import { WorldStore } from './world';

const LOCKS = 'locks';

/** The shares locked in a game, which the seed its record began with names. */
interface Locks {
  readonly game: Seed;
  readonly locked: readonly LockedShare[];
}

/** The player moving one line: from what shares, and to what they stand at now. */
interface Run {
  readonly line: SharedLine;
  readonly turn: number;
  readonly from: Shares;
  readonly to: Shares;
}

/**
 * The shares of the player's budget as the player moves them, one line at a time: the others make
 * room for it as `withShare` gives, from where they stood when the line began to move, so that they
 * come back if it does. Another line, a lock and the next turn begin anew. With them the shares
 * locked in place, which the device keeps for the game, and those the turn began with.
 */
@Injectable({ providedIn: 'root' })
export class SharesStore {
  private readonly game = inject(GameStore);
  private readonly world = inject(WorldStore);
  private readonly storage = inject(PREFERENCE_STORAGE);
  private readonly locks = signal(readLocks(this.storage.get(LOCKS)));
  private readonly run = signal<Run | undefined>(undefined);

  readonly kept = computed((): Shares => {
    const state = this.game.state();
    return state?.countries[state.country]?.shares ?? NO_SHARES;
  });

  private readonly seed = computed(() => this.game.record()?.parts[0]?.start.seed);
  readonly locked = computed((): ReadonlySet<LockedShare> => {
    const locks = this.locks();
    return new Set(locks && locks.game === this.seed() ? locks.locked : []);
  });

  /** The shares the last turn ended with, or the game began with. */
  private readonly recorded = computed((): Shares | undefined => {
    const parts = this.game.record()?.parts;
    const played = parts?.findLast(({ turns }) => turns.length > 0);
    if (played) return played.turns.at(-1)?.shares;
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

  /** The shares with `percent` for `line`, or as near to it as the locks let it come. */
  moved(line: SharedLine, percent: number): Shares {
    return withShare(this.origin(line), line, percent, this.locked());
  }

  /** Spends the shares that `moved` gives. */
  set(line: SharedLine, percent: number): void {
    const turn = this.game.state()?.turn;
    if (turn === undefined) return;
    const from = this.origin(line);
    this.game.setShares(this.moved(line, percent));
    this.run.set({ line, turn, from, to: this.kept() });
  }

  /** Puts the shares back to where they stood as the turn began, the locked ones too. */
  undo(): void {
    this.game.setShares(this.started());
  }

  /** Locks `share` in place, or unlocks it. */
  toggle(share: LockedShare): void {
    const game = this.seed();
    if (game === undefined) return;
    const locked = this.locked();
    const locks = {
      game,
      locked: locked.has(share)
        ? [...locked].filter((other) => other !== share)
        : [...locked, share],
    };
    this.locks.set(locks);
    this.storage.set(LOCKS, JSON.stringify(locks));
    this.run.set(undefined);
  }

  /** What the other shares are worked out from as `line` moves. */
  private origin(line: SharedLine): Shares {
    const kept = this.kept();
    const run = this.run();
    // Shares that no longer stand where the run left them were set by something else.
    return run?.line === line && run.turn === this.game.state()?.turn && run.to === kept
      ? run.from
      : kept;
  }
}

function readLocks(text: string | null): Locks | undefined {
  let value: unknown;
  try {
    value = JSON.parse(text ?? 'null');
  } catch {
    return undefined;
  }
  const { game, locked } = (value ?? {}) as { game?: unknown; locked?: unknown };
  const lockable: readonly unknown[] = [...SHARED_LINES, 'income'];
  const fits = (shares: unknown): shares is LockedShare[] =>
    Array.isArray(shares) && shares.every((share) => lockable.includes(share));
  return typeof game === 'number' && fits(locked) ? { game, locked } : undefined;
}
