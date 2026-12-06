import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { GameStore } from './game';
import { RecordSharing } from './record-sharing';
import { loadTestWorld, playTestGame, TEST_DEVICE } from './testing';

/** Gives the browser a share sheet that takes files when `takesFiles`, and returns its `share`. */
function shareSheet(takesFiles: boolean, share = vi.fn(() => Promise.resolve())) {
  Object.defineProperty(navigator, 'canShare', {
    configurable: true,
    value: (data: ShareData) => takesFiles && (data.files?.length ?? 0) > 0,
  });
  Object.defineProperty(navigator, 'share', { configurable: true, value: share });
  return share;
}

/** Takes the downloads away, and returns the spies on the files they read and the clicks. */
function downloads() {
  const created = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:record');
  vi.spyOn(URL, 'revokeObjectURL').mockReturnValue(undefined);
  const clicked = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockReturnValue(undefined);
  return { created, clicked };
}

describe('RecordSharing', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: TEST_DEVICE });
  });

  afterEach(() => {
    Reflect.deleteProperty(navigator, 'canShare');
    Reflect.deleteProperty(navigator, 'share');
    vi.restoreAllMocks();
  });

  /** Plays a game of France into its second turn. */
  async function secondTurn() {
    await playTestGame();
    const game = TestBed.inject(GameStore);
    game.endTurn();
    return game;
  }

  it("shares the record as a text file named after the player's country and the turn", async () => {
    const share = shareSheet(true);
    const game = await secondTurn();

    await TestBed.inject(RecordSharing).share();

    const [data] = share.mock.calls[0] as unknown as [ShareData];
    const [file] = data.files ?? [];
    expect(file?.name).toBe('strategist-FRA-turn-2.txt');
    expect(file?.type).toBe('text/plain');
    expect(JSON.parse((await file?.text()) ?? '')).toEqual(game.record());
  });

  it('downloads the file where the browser cannot share it', async () => {
    shareSheet(false);
    const { created, clicked } = downloads();
    await secondTurn();

    await TestBed.inject(RecordSharing).share();

    const link = clicked.mock.contexts[0] as HTMLAnchorElement;
    expect(link.download).toBe('strategist-FRA-turn-2.json');
    expect(link.href).toBe('blob:record');
    expect((created.mock.calls[0]?.[0] as File).type).toBe('application/json');
  });

  it('downloads it where the browser has no share sheet at all', async () => {
    const { clicked } = downloads();
    await secondTurn();

    await TestBed.inject(RecordSharing).share();

    expect(clicked).toHaveBeenCalledTimes(1);
  });

  it('downloads it where the share sheet refuses the file, and nothing where the player closes it', async () => {
    const share = shareSheet(
      true,
      vi.fn(() => Promise.reject(new DOMException('Share canceled', 'AbortError'))),
    );
    const { clicked } = downloads();
    await secondTurn();
    const sharing = TestBed.inject(RecordSharing);

    await sharing.share();
    expect(clicked).not.toHaveBeenCalled();

    share.mockImplementation(() =>
      Promise.reject(new DOMException('Permission denied', 'NotAllowedError')),
    );
    await sharing.share();
    expect(clicked).toHaveBeenCalledTimes(1);
  });

  it('shares nothing before a game has started', async () => {
    const share = shareSheet(true);
    await loadTestWorld();

    await TestBed.inject(RecordSharing).share();

    expect(share).not.toHaveBeenCalled();
  });
});
