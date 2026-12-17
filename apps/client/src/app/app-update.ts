import { computed, DOCUMENT, Injectable, InjectionToken, inject, signal } from '@angular/core';
import { SwUpdate } from '@angular/service-worker';
import type { VersionEvent } from '@angular/service-worker';

/** The browser's service workers, the page's `controller` among them; none where it has no such. */
export const SERVICE_WORKER_CONTAINER = new InjectionToken<
  Pick<ServiceWorkerContainer, 'controller'> | undefined
>('service worker container', {
  factory: () => inject(DOCUMENT).defaultView?.navigator.serviceWorker,
});

/** Loads the page again, from the newest build the service worker holds. */
export const RELOAD_PAGE = new InjectionToken<() => void>('reload page', {
  factory: () => {
    const { location } = inject(DOCUMENT);
    return () => {
      location.reload();
    };
  },
});

/** Where a check for a newer build stands; one that downloaded has no status, as the page reloads. */
export type UpdateStatus = 'idle' | 'checking' | 'updating' | 'latest' | 'failed';

/** The version `scripts/build.ts` stamps into the worker's manifest of a build. */
function versionOf({ appData }: { readonly appData?: object }): string | undefined {
  return appData && 'version' in appData && typeof appData.version === 'string'
    ? appData.version
    : undefined;
}

/**
 * Brings the page up to the newest build at the player's word. Left alone, the service worker looks
 * for a build only when the page loads and serves it from the load after, and an installed app that
 * comes back from the background loads nothing.
 */
@Injectable({ providedIn: 'root' })
export class AppUpdate {
  private readonly worker = inject(SwUpdate);
  private readonly container = inject(SERVICE_WORKER_CONTAINER);
  private readonly reloadPage = inject(RELOAD_PAGE);
  private readonly state = signal<UpdateStatus>('idle');
  private readonly downloading = signal<string | undefined>(undefined);

  readonly status = this.state.asReadonly();
  /** The version of the build the worker downloads while the status is `updating`. */
  readonly newVersion = this.downloading.asReadonly();
  readonly running = computed(() => this.state() === 'checking' || this.state() === 'updating');

  /**
   * Whether a service worker serves the page, to be asked for a build: on the web only, not from
   * the dev server, and not on a page loaded past the worker, as a forced reload does. Such a page
   * would wait for an answer without end.
   */
  get available(): boolean {
    return this.worker.isEnabled && Boolean(this.container?.controller);
  }

  /** Asks the server for a newer build and reloads the page into one; tells the outcome otherwise. */
  async check(): Promise<void> {
    this.state.set('checking');
    // The worker answers a check that did not reach the server like one that found nothing newer;
    // only its events tell that the server answered.
    const told = new Set<VersionEvent['type']>();
    const events = this.worker.versionUpdates.subscribe((event) => {
      told.add(event.type);
      if (event.type !== 'VERSION_DETECTED') return;
      const version = versionOf(event.version);
      if (version === undefined) return;
      this.downloading.set(version);
      this.state.set('updating');
    });
    try {
      await this.worker.checkForUpdate();
      // Not the check's answer: nothing is new to a worker that downloaded the build when the page
      // loaded, while the page still runs the one before.
      if (await this.worker.activateUpdate()) this.reloadPage();
      else this.state.set(told.has('NO_NEW_VERSION_DETECTED') ? 'latest' : 'failed');
    } catch {
      this.state.set('failed');
    } finally {
      events.unsubscribe();
    }
  }

  /** Drops the outcome of a finished check, so that the next look at it offers a check again. */
  forget(): void {
    if (!this.running()) this.state.set('idle');
  }
}
