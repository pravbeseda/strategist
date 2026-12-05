import {
  ErrorHandler,
  Injectable,
  InjectionToken,
  PendingTasks,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import {
  cancelOrder,
  endTurn,
  fromSave,
  giveOrder,
  isDefeated,
  isVictorious,
  makePeace,
  newGame,
  setRecruitment,
  toSave,
} from '@strategist/core';
import type { CountryId, GameState, Order, RegionId, Seed, Turn, World } from '@strategist/core';

import { GAME_STORAGE } from './game-storage';
import { WorldStore } from './world';

/** Draws the seed of a new game; a token so that tests can play the same game every time. */
export const DRAW_SEED = new InjectionToken<() => Seed>('draw seed', {
  factory: () => () => Math.floor(Math.random() * 2 ** 32),
});

/**
 * What a turn tells the player: the wars declared, the battles fought, the countries destroyed, the
 * soldiers deserted.
 */
export type Report = Omit<Turn, 'state'>;

/**
 * The game in progress: resumed from storage when a world loads, started once the player has chosen
 * a country, and saved after every change.
 */
@Injectable({ providedIn: 'root' })
export class GameStore {
  private readonly world = inject(WorldStore);
  private readonly storage = inject(GAME_STORAGE);
  private readonly pendingTasks = inject(PendingTasks);
  private readonly errorHandler = inject(ErrorHandler);
  private readonly drawSeed = inject(DRAW_SEED);
  private readonly game = signal<GameState | undefined>(undefined);
  private readonly lastReport = signal<Report | undefined>(undefined);
  private readonly askingForCountry = signal(false);
  private readonly dropped = signal(false);
  /** The saves in flight, one after another, so that a slow storage cannot keep an older game. */
  private saving = Promise.resolve();

  readonly state = this.game.asReadonly();
  /** The country the player governs, while a game is on. */
  readonly country = computed(() => {
    const id = this.game()?.country;
    return id === undefined ? undefined : this.world.loaded()?.world.countries.get(id);
  });
  /** The owner of every region: the game's, or the scenario's before a game starts. */
  readonly ownership = computed(
    () => {
      const state = this.game();
      return state
        ? new Map(Object.entries(state.ownership))
        : this.world.loaded()?.world.ownership;
    },
    // Only a battle changes the map, so an order or a turn without one keeps the renderer's borders.
    { equal: sameOwners },
  );
  /** What the turn just ended has to tell, if anything, until the player closes it; not saved. */
  readonly report = this.lastReport.asReadonly();
  /**
   * How the game has ended, if it has: the player's country fallen, every region lost, or
   * victorious, every region held.
   */
  readonly outcome = computed((): 'fallen' | 'victory' | undefined => {
    const state = this.game();
    if (state === undefined) return undefined;
    if (isDefeated(state)) return 'fallen';
    return isVictorious(state) ? 'victory' : undefined;
  });
  /** Whether the player is choosing a country for a new game; there is no game meanwhile. */
  readonly choosing = this.askingForCountry.asReadonly();
  /** Whether a stored game did not fit; starting a game clears it. */
  readonly droppedSave = this.dropped.asReadonly();

  constructor() {
    effect(() => {
      const loaded = this.world.loaded();
      if (loaded) this.pendingTasks.run(() => this.resume(loaded.world));
    });
  }

  /** Starts a game as the player of `country`. */
  start(country: CountryId): void {
    const loaded = this.world.loaded();
    if (loaded) this.play(newGame(loaded.world, country, this.drawSeed()));
  }

  endTurn(): void {
    const state = this.game();
    const loaded = this.world.loaded();
    if (!state || !loaded) return;
    const { state: next, ...report } = endTurn(state, loaded.world);
    this.play(next);
    const told =
      report.declarations.length > 0 || report.battles.length > 0 || report.deserters > 0;
    this.lastReport.set(told ? report : undefined);
  }

  closeReport(): void {
    this.lastReport.set(undefined);
  }

  /** Queues a detachment; the order must follow the rules, as `orderTargets` gives them. */
  order(order: Order): void {
    const state = this.game();
    const loaded = this.world.loaded();
    if (state && loaded) this.play(giveOrder(state, loaded.world, order));
  }

  /** Drops the order on the route. */
  cancelOrder(from: RegionId, to: RegionId): void {
    const state = this.game();
    if (state) this.play(cancelOrder(state, from, to));
  }

  /** Orders `size` recruits in the player's `region`, 0 cancelling it, as `recruitable` allows. */
  recruit(region: RegionId, size: number): void {
    const state = this.game();
    if (state) this.play(setRecruitment(state, region, size));
  }

  /** Makes peace with `country`, which `turnsToPeace` must give 0. */
  makePeace(country: CountryId): void {
    const state = this.game();
    if (state) this.play(makePeace(state, country));
  }

  /**
   * Goes back to choosing a country. The game stays saved until the next one starts. Does nothing
   * before the game has started, so that resuming cannot undo it.
   */
  newGame(): void {
    if (!this.game()) return;
    this.game.set(undefined);
    this.lastReport.set(undefined);
    this.askingForCountry.set(true);
  }

  private async resume(world: World): Promise<void> {
    const saved = await this.storage.load();
    const restored = saved === undefined ? undefined : fromSave(world, saved);
    if (restored) {
      this.play(restored);
      return;
    }
    this.askingForCountry.set(true);
    this.dropped.set(saved !== undefined);
  }

  private play(state: GameState): void {
    this.game.set(state);
    this.askingForCountry.set(false);
    this.dropped.set(false);
    const save = toSave(state);
    this.saving = this.saving
      .then(() => this.storage.save(save))
      .catch((error: unknown) => {
        this.errorHandler.handleError(error);
      });
    this.pendingTasks.run(() => this.saving);
  }
}

function sameOwners(
  a: ReadonlyMap<RegionId, CountryId> | undefined,
  b: ReadonlyMap<RegionId, CountryId> | undefined,
): boolean {
  if (a === b) return true;
  if (!a || !b || a.size !== b.size) return false;
  return [...a].every(([region, owner]) => b.get(region) === owner);
}
