import { describe, expect, it } from 'vitest';

import { holdBack } from './back-gesture';

/** A page that can be told to go back, as Android does on a swipe from the screen's edge. */
function page(displayMode: string) {
  const watchers: FakeCloseWatcher[] = [];
  class FakeCloseWatcher {
    onclose: (() => void) | null = null;
    constructor() {
      watchers.push(this);
    }
  }
  return {
    CloseWatcher: FakeCloseWatcher,
    matchMedia: (query: string) => ({ matches: query === `(display-mode: ${displayMode})` }),
    /** Whether something on the page took the request; the app closes otherwise. */
    back: () => {
      const watcher = watchers.pop();
      watcher?.onclose?.();
      return watcher !== undefined;
    },
  };
}

describe('holdBack', () => {
  it('keeps the installed app open however many times the player goes back', () => {
    const installed = page('standalone');
    holdBack(installed);
    expect([installed.back(), installed.back(), installed.back()]).toEqual([true, true, true]);
  });

  it('leaves Back to the browser in a tab', () => {
    const tab = page('browser');
    holdBack(tab);
    expect(tab.back()).toBe(false);
  });

  it('does nothing in a browser without close watchers', () => {
    const { matchMedia } = page('standalone');
    expect(() => {
      holdBack({ matchMedia });
    }).not.toThrow();
  });
});
