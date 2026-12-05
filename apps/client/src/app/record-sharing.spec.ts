import { ErrorHandler } from '@angular/core';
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

describe('RecordSharing', () => {
  let errors: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    errors = vi.fn();
    TestBed.configureTestingModule({
      providers: [...TEST_DEVICE, { provide: ErrorHandler, useValue: { handleError: errors } }],
    });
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

  it("shares the record as a file named after the player's country and the turn", async () => {
    const share = shareSheet(true);
    const game = await secondTurn();

    await TestBed.inject(RecordSharing).share();

    const [data] = share.mock.calls[0] as unknown as [ShareData];
    const [file] = data.files ?? [];
    expect(file?.name).toBe('strategist-FRA-turn-2.json');
    expect(file?.type).toBe('application/json');
    expect(JSON.parse((await file?.text()) ?? '')).toEqual(game.record());
  });

  it('downloads the file where the browser cannot share it', async () => {
    shareSheet(false);
    const created = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:record');
    vi.spyOn(URL, 'revokeObjectURL').mockReturnValue(undefined);
    const clicked = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockReturnValue(undefined);
    await secondTurn();

    await TestBed.inject(RecordSharing).share();

    const link = clicked.mock.contexts[0] as HTMLAnchorElement;
    expect(link.download).toBe('strategist-FRA-turn-2.json');
    expect(link.href).toBe('blob:record');
    expect((created.mock.calls[0]?.[0] as File).name).toBe('strategist-FRA-turn-2.json');
  });

  it('downloads it where the browser has no share sheet at all', async () => {
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:record');
    vi.spyOn(URL, 'revokeObjectURL').mockReturnValue(undefined);
    const clicked = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockReturnValue(undefined);
    await secondTurn();

    await TestBed.inject(RecordSharing).share();

    expect(clicked).toHaveBeenCalledTimes(1);
  });

  it('takes the player closing the share sheet for no error, and reports any other', async () => {
    const closed = new DOMException('Share canceled', 'AbortError');
    const failed = new DOMException('Permission denied', 'NotAllowedError');
    const share = shareSheet(
      true,
      vi.fn(() => Promise.reject(closed)),
    );
    await secondTurn();
    const sharing = TestBed.inject(RecordSharing);

    await sharing.share();
    expect(errors).not.toHaveBeenCalled();

    share.mockImplementation(() => Promise.reject(failed));
    await sharing.share();
    expect(errors).toHaveBeenCalledWith(failed);
  });

  it('shares nothing before a game has started', async () => {
    const share = shareSheet(true);
    await loadTestWorld();

    await TestBed.inject(RecordSharing).share();

    expect(share).not.toHaveBeenCalled();
  });
});
