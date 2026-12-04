import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { newGame, SAVE_VERSION, toSave } from '@strategist/core';
import { describe, expect, it } from 'vitest';

import { GameStore } from './game';
import { GAME_STORAGE } from './game-storage';
import { loadTestWorld, MemoryGameStorage, TEST_DEVICE, TEST_SEED, TEST_WORLD } from './testing';

async function start(saved?: unknown) {
  TestBed.configureTestingModule({ providers: TEST_DEVICE });
  const storage = TestBed.inject(MemoryGameStorage);
  storage.saved = saved;
  const game = TestBed.inject(GameStore);
  await loadTestWorld();
  return { game, storage };
}

describe('GameStore', () => {
  it('asks for a country when nothing is stored, and saves nothing yet', async () => {
    const { game, storage } = await start();

    expect(game.state()).toBeUndefined();
    expect(game.choosing()).toBe(true);
    expect(game.droppedSave()).toBe(false);
    expect(storage.saved).toBeUndefined();
  });

  it('starts and saves a game as the chosen country', async () => {
    const { game, storage } = await start();

    game.start('DEU');

    expect(game.state()).toEqual(newGame(TEST_WORLD, 'DEU', TEST_SEED));
    expect(game.choosing()).toBe(false);
    await TestBed.inject(ApplicationRef).whenStable();
    expect(storage.saved).toEqual(toSave(newGame(TEST_WORLD, 'DEU', TEST_SEED)));
  });

  it('resumes the stored game', async () => {
    const stored = {
      turn: 5,
      country: 'FRA',
      wars: [{ country: 'DEU', calmSince: 2 }],
      seed: 9,
      countries: { FRA: { treasury: 12_345.6 }, DEU: { treasury: 78.9 } },
      ownership: { brittany: 'FRA', normandy: 'FRA', bavaria: 'DEU' },
      population: { brittany: 3.5e6, normandy: 3.3e6, bavaria: 1.3e7 },
      army: { brittany: 13_600, normandy: 13_200, bavaria: 52_400 },
      orders: [],
      recruits: { normandy: 12 },
    };
    const { game } = await start({ version: SAVE_VERSION, ...stored });

    expect(game.state()).toEqual(stored);
    expect(game.choosing()).toBe(false);
    expect(game.droppedSave()).toBe(false);
  });

  it('drops a stored game that does not fit, and says so until a game starts', async () => {
    const { game } = await start({
      version: SAVE_VERSION,
      turn: 5,
      country: 'FRA',
      population: {},
    });

    expect(game.state()).toBeUndefined();
    expect(game.choosing()).toBe(true);
    expect(game.droppedSave()).toBe(true);

    game.start('FRA');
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

    game.start('FRA');
    game.endTurn();
    game.endTurn();
    await TestBed.inject(ApplicationRef).whenStable();

    expect(writes).toEqual([1, 2, 3]);
  });

  it('saves every turn, and keeps the save while a new game waits for its country', async () => {
    const { game, storage } = await start();
    game.start('FRA');

    game.endTurn();
    await TestBed.inject(ApplicationRef).whenStable();
    expect((storage.saved as { turn: number }).turn).toBe(2);

    game.newGame();
    await TestBed.inject(ApplicationRef).whenStable();
    expect(game.state()).toBeUndefined();
    expect(game.choosing()).toBe(true);
    expect((storage.saved as { turn: number }).turn).toBe(2);

    game.start('DEU');
    await TestBed.inject(ApplicationRef).whenStable();
    expect(storage.saved).toEqual(toSave(newGame(TEST_WORLD, 'DEU', TEST_SEED)));
  });

  it('saves an order and its calling back', async () => {
    const { game, storage } = await start();
    const order = { from: 'brittany', to: 'normandy', size: 6_800 };
    game.start('FRA');

    game.order(order);
    await TestBed.inject(ApplicationRef).whenStable();
    expect((storage.saved as { orders: unknown }).orders).toEqual([order]);

    game.cancelOrder('brittany', 'normandy');
    await TestBed.inject(ApplicationRef).whenStable();
    expect((storage.saved as { orders: unknown }).orders).toEqual([]);
  });

  it('reports the battles of the turn just ended, until closed or a new game asks for a country', async () => {
    const { game } = await start();
    game.start('FRA');
    game.order({ from: 'normandy', to: 'bavaria', size: 13_200 });

    game.endTurn();
    expect(game.report()).toEqual({
      battles: [
        {
          region: 'bavaria',
          attacker: 'FRA',
          defender: 'DEU',
          attackers: 13_200,
          defenders: 52_400,
          attackersLeft: 0,
          defendersLeft: 45_800,
          captured: false,
        },
      ],
      deserters: 0,
    });
    game.closeReport();
    expect(game.report()).toBeUndefined();

    game.endTurn();
    expect(game.report()?.battles.map(({ attacker, region }) => [attacker, region])).toEqual([
      ['DEU', 'normandy'],
    ]);
    game.newGame();
    expect(game.report()).toBeUndefined();
  });

  it("reports the player's deserters, and nothing after a quiet turn", async () => {
    const fresh = newGame(TEST_WORLD, 'FRA', TEST_SEED);
    const { game } = await start(
      toSave({
        ...fresh,
        countries: { ...fresh.countries, FRA: { treasury: 0 } },
        army: { ...fresh.army, brittany: 1_000_000 },
      }),
    );

    // 6,700,000 coins of taxes against 10,132,000 of upkeep: 343,200 soldiers go unpaid.
    game.endTurn();
    expect(game.report()).toEqual({ battles: [], deserters: 343_200 });

    game.closeReport();
    game.endTurn();
    expect(game.report()).toBeUndefined();
  });

  it('knows when the player has lost every region', async () => {
    const fresh = newGame(TEST_WORLD, 'FRA', TEST_SEED);
    const { game } = await start(
      toSave({ ...fresh, ownership: { brittany: 'DEU', normandy: 'DEU', bavaria: 'DEU' } }),
    );

    expect(game.defeated()).toBe(true);
  });
});
