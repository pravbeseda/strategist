import { TestBed } from '@angular/core/testing';
import { SwUpdate } from '@angular/service-worker';
import type { VersionEvent } from '@angular/service-worker';
import { Subject } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';

import { AppUpdate, RELOAD_PAGE, SERVICE_WORKER_CONTAINER } from './app-update';

interface Worker {
  /**
   * What the server has beside the newest build the worker holds: `broken` is a newer build that
   * fails to download, `unreachable` no answer at all.
   */
  readonly server: 'newer' | 'broken' | 'same' | 'unreachable';
  /** Whether the worker holds a build newer than the page runs, downloaded when the page loaded. */
  readonly holdsNewer?: boolean;
  /** Whether the worker serves the page: not one loaded past it, as a forced reload does. */
  readonly servesPage?: boolean;
}

/** A service worker that answers a check as Angular's does, and the spy on the page's reload. */
function setUp({ server, holdsNewer = false, servesPage = true }: Worker) {
  const versionUpdates = new Subject<VersionEvent>();
  const version = { hash: 'build', appData: { version: '261217-1430' } };
  const worker: Pick<
    SwUpdate,
    'isEnabled' | 'versionUpdates' | 'checkForUpdate' | 'activateUpdate'
  > = {
    isEnabled: true,
    versionUpdates,
    checkForUpdate: () => {
      if (server === 'same') versionUpdates.next({ type: 'NO_NEW_VERSION_DETECTED', version });
      if (server === 'newer' || server === 'broken') {
        versionUpdates.next({ type: 'VERSION_DETECTED', version });
      }
      return Promise.resolve(server === 'newer');
    },
    activateUpdate: () => Promise.resolve(server === 'newer' || holdsNewer),
  };
  const reload = vi.fn();
  TestBed.configureTestingModule({
    providers: [
      { provide: SwUpdate, useValue: worker },
      { provide: SERVICE_WORKER_CONTAINER, useValue: { controller: servesPage ? {} : null } },
      { provide: RELOAD_PAGE, useValue: reload },
    ],
  });
  return { update: TestBed.inject(AppUpdate), worker, versionUpdates, reload };
}

describe('AppUpdate', () => {
  it('reloads the page into a newer build the server has', async () => {
    const { update, reload } = setUp({ server: 'newer' });

    await update.check();

    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('reloads the page into a newer build the worker holds already', async () => {
    const { update, reload } = setUp({ server: 'same', holdsNewer: true });

    await update.check();

    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('reloads the page into a newer build the worker holds with no network', async () => {
    const { update, reload } = setUp({ server: 'unreachable', holdsNewer: true });

    await update.check();

    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('tells that the page runs the latest build', async () => {
    const { update, reload } = setUp({ server: 'same' });

    await update.check();

    expect(update.status()).toBe('latest');
    expect(reload).not.toHaveBeenCalled();
  });

  it('tells that the check failed when the server did not answer', async () => {
    const { update, reload } = setUp({ server: 'unreachable' });

    await update.check();

    expect(update.status()).toBe('failed');
    expect(reload).not.toHaveBeenCalled();
  });

  it('tells that the check failed when the worker could not download the newer build', async () => {
    const { update, reload } = setUp({ server: 'broken' });

    await update.check();

    expect(update.status()).toBe('failed');
    expect(reload).not.toHaveBeenCalled();
  });

  it('tells that the check failed when the worker refuses it', async () => {
    const { update, worker } = setUp({ server: 'same' });
    worker.checkForUpdate = () => Promise.reject(new Error('no worker'));

    await update.check();

    expect(update.status()).toBe('failed');
  });

  it('is checking until the worker answers', async () => {
    const { update } = setUp({ server: 'same' });
    expect(update.status()).toBe('idle');

    const checked = update.check();
    expect(update.status()).toBe('checking');

    await checked;
    expect(update.status()).toBe('latest');
  });

  it('names the newer build while the worker downloads it', async () => {
    const { update } = setUp({ server: 'newer' });

    const checked = update.check();
    expect(update.status()).toBe('updating');
    expect(update.newVersion()).toBe('261217-1430');
    expect(update.running()).toBe(true);

    await checked;
  });

  it('is still checking while the worker downloads a build that names no version', async () => {
    const { update, versionUpdates } = setUp({ server: 'same' });

    const checked = update.check();
    versionUpdates.next({ type: 'VERSION_DETECTED', version: { hash: 'build' } });
    expect(update.status()).toBe('checking');

    await checked;
  });

  it('forgets the result of a check, but not a check in flight', async () => {
    const { update } = setUp({ server: 'same' });

    const checked = update.check();
    update.forget();
    expect(update.status()).toBe('checking');

    await checked;
    update.forget();
    expect(update.status()).toBe('idle');
  });

  it('does not forget a download in flight', async () => {
    const { update } = setUp({ server: 'broken' });

    const checked = update.check();
    update.forget();
    expect(update.status()).toBe('updating');

    await checked;
    expect(update.status()).toBe('failed');
  });

  it('is available where a service worker serves the page', () => {
    expect(setUp({ server: 'same' }).update.available).toBe(true);
  });

  it('is not available on a page loaded past the service worker', () => {
    expect(setUp({ server: 'same', servesPage: false }).update.available).toBe(false);
  });

  it('is not available where no service worker is registered', () => {
    TestBed.configureTestingModule({
      providers: [{ provide: SwUpdate, useValue: { isEnabled: false } }],
    });

    expect(TestBed.inject(AppUpdate).available).toBe(false);
  });
});
