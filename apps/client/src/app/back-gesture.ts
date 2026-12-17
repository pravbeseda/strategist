/** Takes the browser's next request to close something: Android's Back, or Escape. */
interface CloseWatcher {
  onclose: (() => void) | null;
}

/** The part of `window` this needs; TypeScript does not know `CloseWatcher`, which WebKit lacks. */
interface Page {
  readonly CloseWatcher?: new () => CloseWatcher;
  matchMedia(query: string): { readonly matches: boolean };
}

/**
 * Keeps Android's Back from closing the installed app: it is a swipe from the screen's edge, as a
 * quick drag of the map often is. A dialog opened later still takes Back first. In a browser tab
 * Back stays the browser's.
 */
export function holdBack(page: Page): void {
  if (!page.CloseWatcher || !page.matchMedia('(display-mode: standalone)').matches) return;
  // A watcher serves one request.
  new page.CloseWatcher().onclose = () => {
    holdBack(page);
  };
}
