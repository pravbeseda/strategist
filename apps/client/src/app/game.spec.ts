import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { newGame, SAVE_VERSION, toSave } from '@strategist/core';
import { describe, expect, it } from 'vitest';

import { GameStore } from './game';
import { GAME_STORAGE } from './game-storage';
import { loadTestWorld, MemoryGameStorage, TEST_DEVICE, TEST_WORLD } from './testing';

async function start(saved?: unknown) {
  TestBed.configureTestingModule({ providers: TEST_DEVICE });
  const storage = TestBed.inject(MemoryGameStorage);
  storage.saved = saved;
  const game = TestBed.inject(GameStore);
  await loadTestWorld();
  return { game, storage };
}

describe('GameStore', () => {
  it('starts and saves a new game when nothing is stored', async () => {
    const { game, storage } = await start();

    expect(game.state()?.turn).toBe(1);
    expect(storage.saved).toEqual(toSave(newGame(TEST_WORLD)));
    expect(game.droppedSave()).toBe(false);
  });

  it('resumes the stored game', async () => {
    const { game } = await start({
      version: SAVE_VERSION,
      turn: 5,
      population: { brittany: 3_500_000 },
    });

    expect(game.state()).toEqual({ turn: 5, population: { brittany: 3_500_000 } });
    expect(game.droppedSave()).toBe(false);
  });

  it('drops a stored game that does not fit, says so, and forgets it after a turn', async () => {
    const { game, storage } = await start({ version: SAVE_VERSION, turn: 5, population: {} });

    expect(game.state()?.turn).toBe(1);
    expect(game.droppedSave()).toBe(true);
    expect(storage.saved).toEqual(toSave(newGame(TEST_WORLD)));

    game.endTurn();
    expect(game.droppedSave()).toBe(false);
  });

  it('keeps the saves in order when the storage is slow', async () => {
    const writes: number[] = [];
    TestBed.configureTestingModule({ providers: TEST_DEVICE });
    TestBed.overrideProvider(GAME_STORAGE, {
      useValue: {
        load: () => Promise.resolve(undefined),
        // The second turn's save is the slowest.
        save: ({ turn }: { turn: number }) =>
          new Promise<void>((resolve) =>
            setTimeout(
              () => {
                writes.push(turn);
                resolve();
              },
              turn === 2 ? 20 : 0,
            ),
          ),
      },
    });
    const game = TestBed.inject(GameStore);
    await loadTestWorld();

    game.endTurn();
    game.endTurn();
    await TestBed.inject(ApplicationRef).whenStable();

    expect(writes).toEqual([1, 2, 3]);
  });

  it('saves every turn and every new game', async () => {
    const { game, storage } = await start();

    game.endTurn();
    await TestBed.inject(ApplicationRef).whenStable();
    expect((storage.saved as { turn: number }).turn).toBe(2);

    game.newGame();
    await TestBed.inject(ApplicationRef).whenStable();
    expect(game.state()?.turn).toBe(1);
    expect(storage.saved).toEqual(toSave(newGame(TEST_WORLD)));
  });
});
