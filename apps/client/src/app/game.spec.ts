import { TestBed } from '@angular/core/testing';
import { newGame, SAVE_VERSION, toSave } from '@strategist/core';
import { describe, expect, it } from 'vitest';

import { GameStore } from './game';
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

  it('saves every turn and every new game', async () => {
    const { game, storage } = await start();

    game.endTurn();
    expect((storage.saved as { turn: number }).turn).toBe(2);

    game.newGame();
    expect(game.state()?.turn).toBe(1);
    expect(storage.saved).toEqual(toSave(newGame(TEST_WORLD)));
  });
});
