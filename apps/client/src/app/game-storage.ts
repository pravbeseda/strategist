import { InjectionToken } from '@angular/core';

/** Where the game in progress is kept between runs. */
export interface GameStorage {
  /** The stored game, `undefined` when there is none; its shape is the game store's to check. */
  load(): Promise<unknown>;
  save(game: unknown): Promise<void>;
}

const KEY = 'strategist.game';

// shortcut: iOS may evict WebView storage, which loses the game; move to Capacitor Preferences or
// files once games run long.
export const GAME_STORAGE = new InjectionToken<GameStorage>('game storage', {
  factory: () => ({
    load: () => {
      let text: string | null;
      try {
        text = localStorage.getItem(KEY);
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
    save: (game) => {
      try {
        localStorage.setItem(KEY, JSON.stringify(game));
      } catch {
        // Storage is blocked or full: the game goes on unsaved.
      }
      return Promise.resolve();
    },
  }),
});
