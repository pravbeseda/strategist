import { TestBed } from '@angular/core/testing';
import { SwUpdate } from '@angular/service-worker';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';

import en from '../../public/i18n/en.json';
import { SERVICE_WORKER_CONTAINER } from './app-update';
import { GameMenu } from './game-menu';
import { GameStore } from './game';
import { RecordSharing } from './record-sharing';
import { SelectionStore } from './selection';
import { playTestGame, stubDialogs, TEST_DEVICE, TEST_TRANSLOCO } from './testing';

/** A service worker that holds the build the page runs, which is the newest the server has. */
const UP_TO_DATE_WORKER: Partial<SwUpdate> = {
  isEnabled: true,
  versionUpdates: of({ type: 'NO_NEW_VERSION_DETECTED', version: { hash: 'build' } }),
  checkForUpdate: () => Promise.resolve(false),
  activateUpdate: () => Promise.resolve(false),
};

async function render({
  started = true,
  worker,
}: { started?: boolean; worker?: Partial<SwUpdate> } = {}) {
  stubDialogs();
  TestBed.configureTestingModule({
    imports: [GameMenu, TEST_TRANSLOCO],
    providers: [
      ...TEST_DEVICE,
      worker
        ? [
            { provide: SwUpdate, useValue: worker },
            { provide: SERVICE_WORKER_CONTAINER, useValue: { controller: {} } },
          ]
        : [],
    ],
  });
  const game = TestBed.inject(GameStore);
  if (started) {
    await playTestGame();
    game.endTurn();
    game.endTurn();
  }
  const fixture = TestBed.createComponent(GameMenu);
  await fixture.whenStable();
  const element = fixture.nativeElement as HTMLElement;
  const click = async (text: string) => {
    const button = [...element.querySelectorAll('button')].find(
      (candidate) => candidate.textContent.trim() === text || candidate.ariaLabel === text,
    );
    if (!button) throw new Error(`no button "${text}"`);
    button.click();
    await fixture.whenStable();
    return button;
  };
  return {
    element,
    game,
    click,
    dialog: () => element.querySelector<HTMLDialogElement>('app-confirm-dialog dialog'),
    toggle: () => element.querySelector<HTMLElement>('.toggle'),
  };
}

describe('GameMenu', () => {
  it('keeps New game behind the menu button', async () => {
    const { element, click } = await render();
    expect(element.textContent).not.toContain(en.menu.newGame);

    await click(en.menu.open);

    expect(element.textContent).toContain(en.menu.newGame);
  });

  it("shows the player's flag on the menu button", async () => {
    const { toggle } = await render();

    const flag = toggle()?.querySelector('img');
    expect(flag?.getAttribute('src')).toBe('data/scenarios/europe-modern/flags/FRA.svg');
    expect(flag?.getAttribute('alt')).toBe('');
  });

  it('shows ☰ on the menu button before a game', async () => {
    const { toggle } = await render({ started: false });

    expect(toggle()?.querySelector('img')).toBeNull();
    expect(toggle()?.textContent.trim()).toBe('☰');
  });

  it("highlights the player's country on the map from the menu, which closes", async () => {
    const { element, click } = await render();

    await click(en.menu.open);
    await click(en.menu.showCountry);

    expect(TestBed.inject(SelectionStore).countryShown()).toBe(true);
    expect(element.textContent).not.toContain(en.menu.newGame);
    await click(en.menu.open);
    const item = [...element.querySelectorAll('button')].find(
      (button) => button.textContent.trim() === en.menu.showCountry,
    );
    expect(item?.getAttribute('aria-pressed')).toBe('true');
  });

  it('shares the record of the game from the menu, which closes', async () => {
    const { element, click } = await render();
    const share = vi.spyOn(TestBed.inject(RecordSharing), 'share').mockResolvedValue(undefined);

    await click(en.menu.open);
    await click(en.menu.shareRecord);

    expect(share).toHaveBeenCalledTimes(1);
    expect(element.textContent).not.toContain(en.menu.newGame);
  });

  it('offers the record to share only once the game has started', async () => {
    const { element, click } = await render({ started: false });

    await click(en.menu.open);

    expect(element.textContent).not.toContain(en.menu.shareRecord);
  });

  it('opens the settings from the menu, which closes', async () => {
    const { element, click } = await render();

    await click(en.menu.open);
    await click(en.menu.settings);

    expect(element.querySelector<HTMLDialogElement>('app-settings-dialog dialog')?.open).toBe(true);
    expect(element.textContent).not.toContain(en.menu.newGame);
  });

  it("names the player's country at the top of the menu", async () => {
    const { element, click } = await render();

    await click(en.menu.open);

    expect(element.querySelector('.country')?.textContent.trim()).toBe('France');
  });

  it('asks before starting a new game and keeps the game when cancelled', async () => {
    const { game, click, dialog } = await render();

    await click(en.menu.open);
    await click(en.menu.newGame);
    expect(dialog()?.open).toBe(true);

    await click(en.newGame.cancel);
    expect(dialog()?.open).toBe(false);
    expect(game.state()?.turn).toBe(3);
  });

  it('offers a new game only once the game has started', async () => {
    const { click } = await render({ started: false });

    await click(en.menu.open);
    const newGame = await click(en.menu.newGame);

    expect(newGame.disabled).toBe(true);
  });

  it('keeps the game on Escape after an earlier new game was confirmed', async () => {
    const { game, click, dialog } = await render();
    await click(en.menu.open);
    await click(en.menu.newGame);
    await click(en.newGame.confirm);
    game.start('FRA');
    game.endTurn();
    game.endTurn();

    await click(en.menu.open);
    await click(en.menu.newGame);
    dialog()?.close();

    expect(game.state()?.turn).toBe(3);
  });

  it('goes back to choosing a country once a new game is confirmed', async () => {
    const { game, click } = await render();

    await click(en.menu.open);
    await click(en.menu.newGame);
    await click(en.newGame.confirm);

    expect(game.state()).toBeUndefined();
    expect(game.choosing()).toBe(true);
  });

  it('offers no check for updates where no service worker serves the page', async () => {
    const { element, click } = await render();

    await click(en.menu.open);

    expect(element.textContent).not.toContain(en.menu.checkUpdates);
  });

  it('checks for updates from the menu, which stays open to tell the outcome', async () => {
    const { element, click } = await render({ worker: UP_TO_DATE_WORKER });

    await click(en.menu.open);
    await click(en.menu.checkUpdates);

    expect(element.textContent).toContain(en.menu.upToDate);
    expect(element.textContent).not.toContain(en.menu.checkUpdates);
    expect(element.textContent).toContain(en.menu.newGame);
  });

  it('names a check for updates in flight and takes no other until it ends', async () => {
    const answer = Promise.withResolvers<boolean>();
    const { click } = await render({
      worker: { ...UP_TO_DATE_WORKER, checkForUpdate: () => answer.promise },
    });

    await click(en.menu.open);
    const item = await click(en.menu.checkUpdates);

    expect(item.textContent.trim()).toBe(en.menu.checkingUpdates);
    expect(item.disabled).toBe(true);

    answer.resolve(false);
    await vi.waitFor(() => {
      expect(item.textContent.trim()).toBe(en.menu.upToDate);
    });
    expect(item.disabled).toBe(false);
  });

  it('names the version it updates to while that downloads', async () => {
    const answer = Promise.withResolvers<boolean>();
    const { click } = await render({
      worker: {
        ...UP_TO_DATE_WORKER,
        versionUpdates: of({
          type: 'VERSION_DETECTED',
          version: { hash: 'newer', appData: { version: '261217-1430' } },
        }),
        checkForUpdate: () => answer.promise,
      },
    });

    await click(en.menu.open);
    const item = await click(en.menu.checkUpdates);

    expect(item.textContent.trim()).toBe('Updating to 261217-1430');
    expect(item.disabled).toBe(true);

    answer.resolve(false);
    await vi.waitFor(() => {
      expect(item.disabled).toBe(false);
    });
  });

  it('tells that a check for updates failed', async () => {
    const { element, click } = await render({
      worker: { ...UP_TO_DATE_WORKER, checkForUpdate: () => Promise.reject(new Error('refused')) },
    });

    await click(en.menu.open);
    await click(en.menu.checkUpdates);

    expect(element.textContent).toContain(en.menu.updateCheckFailed);
  });

  it('offers a check for updates again once the menu is opened anew', async () => {
    const { element, click } = await render({ worker: UP_TO_DATE_WORKER });
    await click(en.menu.open);
    await click(en.menu.checkUpdates);

    await click(en.menu.open);
    await click(en.menu.open);

    expect(element.textContent).toContain(en.menu.checkUpdates);
    expect(element.textContent).not.toContain(en.menu.upToDate);
  });
});
