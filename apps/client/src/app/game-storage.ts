import { InjectionToken } from '@angular/core';

/** Where a part of the game in progress is kept between runs. */
export interface GameStorage {
  /** The stored value, `undefined` when there is none; its shape is the game store's to check. */
  load(): Promise<unknown>;
  save(value: unknown): Promise<void>;
}

// shortcut: iOS may evict WebView storage, which loses the game; move to Capacitor Preferences or
// files once games run long.
export const GAME_STORAGE = new InjectionToken<GameStorage>('game storage', {
  factory: () => localStore('strategist.game'),
});

/** The record of the game in progress, kept apart so that the save keeps its shape. */
export const RECORD_STORAGE = new InjectionToken<GameStorage>('record storage', {
  factory: () => localStore('strategist.record'),
});

/** The last turn, as the player ended it and as it left the game; played again it tells its report. */
export const LAST_TURN_STORAGE = new InjectionToken<GameStorage>('last turn storage', {
  factory: () => localStore('strategist.last-turn'),
});

/** Where the countries stood on the turns of the game in progress, which the statistics chart. */
export const HISTORY_STORAGE = new InjectionToken<GameStorage>('history storage', {
  factory: () => localStore('strategist.history'),
});

function localStore(key: string): GameStorage {
  return {
    load: () => {
      let text: string | null;
      try {
        text = localStorage.getItem(key);
      } catch {
        return Promise.resolve(undefined); // Storage is blocked (private mode): nothing was kept.
      }
      if (text === null) return Promise.resolve(undefined);
      try {
        return Promise.resolve(JSON.parse(text) as unknown);
      } catch {
        // Unreadable text is handed on as it is, so that it is dropped like any save that does not fit.
        return Promise.resolve(text);
      }
    },
    save: (value) => {
      try {
        localStorage.setItem(key, JSON.stringify(value));
      } catch {
        // Storage is blocked or full: the game goes on unsaved.
      }
      return Promise.resolve();
    },
  };
}
