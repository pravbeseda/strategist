import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';

import { GameStore } from './game';
import { PREFERENCE_STORAGE } from './preferences';
import { SharesStore } from './shares';
import { playTestGame, TEST_DEVICE, TEST_SEED } from './testing';

const FULL = { welfare: 14, espionage: 0, culture: 71, training: 15 };

describe('SharesStore', () => {
  let kept: Record<string, string>;

  /** The app opened anew on what the device keeps, a game of its own playing. */
  async function open() {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        ...TEST_DEVICE,
        {
          provide: PREFERENCE_STORAGE,
          useValue: {
            get: (key: string) => kept[key] ?? null,
            set: (key: string, value: string) => {
              kept[key] = value;
            },
          },
        },
      ],
    });
    await playTestGame();
    return { game: TestBed.inject(GameStore), shares: TestBed.inject(SharesStore) };
  }

  beforeEach(() => {
    kept = {};
  });

  it('gives the percents back to the lines they came from while one line moves', async () => {
    const { game, shares } = await open();
    game.setShares(FULL);

    for (let percent = 1; percent <= 50; percent++) shares.set('espionage', percent);
    expect(shares.kept()).toEqual({ welfare: 7, espionage: 50, culture: 36, training: 7 });
    for (let percent = 49; percent >= 0; percent--) shares.set('espionage', percent);

    expect(shares.kept()).toEqual(FULL);
  });

  it('begins anew from another line, a lock and the next turn', async () => {
    const { game, shares } = await open();
    const after = { welfare: 7, espionage: 0, culture: 36, training: 7 };

    game.setShares(FULL);
    shares.set('espionage', 50);
    shares.set('training', 6);
    shares.set('espionage', 0);
    expect(shares.kept()).toEqual({ ...after, training: 6 });

    game.setShares(FULL);
    shares.set('espionage', 50);
    shares.toggle('training');
    shares.set('espionage', 0);
    expect(shares.kept()).toEqual(after);
    shares.toggle('training');

    game.setShares(FULL);
    shares.set('espionage', 50);
    game.endTurn();
    shares.set('espionage', 0);
    expect(shares.kept()).toEqual(after);
  });

  it('tells what a line would come to without moving it', async () => {
    const { game, shares } = await open();
    game.setShares(FULL);

    expect(shares.moved('welfare', 28)).toEqual({
      ...FULL,
      welfare: 28,
      culture: 59,
      training: 13,
    });
    expect(shares.kept()).toEqual(FULL);
  });

  it('keeps what is locked, the treasury too', async () => {
    const { game, shares } = await open();
    game.setShares({ ...FULL, welfare: 10 });
    shares.toggle('income');
    shares.toggle('culture');

    shares.set('welfare', 12);

    expect(shares.kept()).toEqual({ ...FULL, welfare: 12, training: 13 });
  });

  it('puts the shares back to the start of the turn', async () => {
    const { game, shares } = await open();
    expect(shares.started()).toEqual({ welfare: 6, espionage: 0, culture: 0, training: 0 });
    expect(shares.changed()).toBe(false);

    shares.set('culture', 30);
    expect(shares.changed()).toBe(true);
    game.endTurn();
    expect(shares.started()).toEqual({ welfare: 6, espionage: 0, culture: 30, training: 0 });
    expect(shares.changed()).toBe(false);

    shares.set('espionage', 90);
    shares.undo();
    expect(shares.kept()).toEqual({ welfare: 6, espionage: 0, culture: 30, training: 0 });
    expect(shares.changed()).toBe(false);
  });

  it('keeps the locks of the game, and drops them for another one', async () => {
    const { shares } = await open();
    shares.toggle('income');
    shares.toggle('culture');
    shares.toggle('culture');
    shares.toggle('welfare');
    expect(shares.locked()).toEqual(new Set(['income', 'welfare']));

    const reopened = await open();
    expect(reopened.shares.locked()).toEqual(new Set(['income', 'welfare']));

    kept['locks'] = JSON.stringify({ game: TEST_SEED + 1, locked: ['income'] });
    expect((await open()).shares.locked()).toEqual(new Set());
  });

  it.each(['', '{', 'null', '{"game":2}', '{"game":2,"locked":["army"]}'])(
    'starts without a lock on what it cannot read: %s',
    async (text) => {
      kept['locks'] = text;
      expect((await open()).shares.locked()).toEqual(new Set());
    },
  );

  it('has nothing to put back before a game starts', async () => {
    const { game, shares } = await open();
    game.newGame();
    await TestBed.inject(ApplicationRef).whenStable();

    expect(shares.changed()).toBe(false);
    expect(shares.locked()).toEqual(new Set());
  });
});
