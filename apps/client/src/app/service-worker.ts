/**
 * Whether the page keeps its files in a service worker to start offline: only a page served over
 * the web does. The desktop app serves them from its `app:` scheme, and the mobile apps from
 * Capacitor, which shows on Android as `https://localhost` with a `Capacitor` global.
 */
export function needsServiceWorker(page: {
  readonly location: { readonly protocol: string };
  readonly Capacitor?: unknown;
}) {
  return /^https?:$/.test(page.location.protocol) && !('Capacitor' in page);
}
