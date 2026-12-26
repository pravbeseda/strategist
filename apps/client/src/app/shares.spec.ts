import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { newGame, toSave } from '@strategist/core';
import type { Shares } from '@strategist/core';
import { describe, expect, it } from 'vitest';

import { GameStore } from './game';
import { SharesStore } from './shares';
import {
  loadTestWorld,
  MemoryGameStorage,
  MemoryRecordStorage,
  TEST_DEVICE,
  TEST_SEED,
  TEST_WORLD,
} from './testing';

const FULL = { welfare: 14, espionage: 0, culture: 71, training: 15 };

/** France with a budget of 6,589,452 coins, of which `treasury` is a part or a multiple. */
async function open({ treasury = 0, shares = FULL }: { treasury?: number; shares?: Shares } = {}) {
  TestBed.configureTestingModule({ providers: TEST_DEVICE });
  const fresh = newGame(TEST_WORLD, 'FRA', TEST_SEED);
  const france = fresh.countries['FRA'];
  if (!france) throw new Error('no France');
  TestBed.inject(MemoryGameStorage).saved = toSave({
    ...fresh,
    countries: { ...fresh.countries, FRA: { ...france, treasury, shares } },
  });
  await loadTestWorld();
  return { game: TestBed.inject(GameStore), shares: TestBed.inject(SharesStore) };
}

/** The app opened anew on the game and the record the last one saved, its last turn lost. */
async function reopen() {
  const stores = [MemoryGameStorage, MemoryRecordStorage] as const;
  await TestBed.inject(ApplicationRef).whenStable();
  const saved = stores.map((store) => TestBed.inject(store).saved);
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({ providers: TEST_DEVICE });
  stores.forEach((store, index) => {
    TestBed.inject(store).saved = saved[index];
  });
  await loadTestWorld();
  return TestBed.inject(SharesStore);
}

describe('SharesStore', () => {
  it('moves one line, the others keeping theirs', async () => {
    const { shares } = await open({ shares: { ...FULL, culture: 60 } });

    shares.set('espionage', 5);
    expect(shares.kept()).toEqual({ ...FULL, espionage: 5, culture: 60 });
    shares.set('culture', 20);
    expect(shares.kept()).toEqual({ ...FULL, espionage: 5, culture: 20 });
    shares.set('culture', -1);
    expect(shares.kept()).toEqual({ ...FULL, espionage: 5, culture: 0 });
  });

  it('raises nothing once the budget is spent and the treasury empty', async () => {
    const { shares } = await open();

    expect(shares.most()).toEqual(FULL);
    shares.set('espionage', 1);
    expect(shares.kept()).toEqual(FULL);

    shares.set('culture', 70);
    shares.set('espionage', 5);
    expect(shares.kept()).toEqual({ ...FULL, espionage: 1, culture: 70 });
  });

  it('raises a line beyond the budget as far as the treasury pays for the turn, less the orders', async () => {
    const { game, shares } = await open({ treasury: 1_000_000 });

    // The treasury holds 15.2 % of the budget.
    expect(shares.most()).toEqual({ welfare: 29, espionage: 15, culture: 86, training: 30 });
    game.recruit('brittany', 1_000);
    expect(shares.most().espionage).toBeLessThan(15);
    game.recruit('brittany', 0);

    shares.set('espionage', 100);
    expect(shares.kept()).toEqual({ ...FULL, espionage: 15 });
    expect(shares.most()).toEqual({ ...FULL, espionage: 15 });
  });

  it('raises a line to a whole budget at most, whatever the treasury holds', async () => {
    const { shares } = await open({ treasury: 100_000_000 });

    expect(shares.most()).toEqual({ welfare: 100, espionage: 100, culture: 100, training: 100 });
  });

  it('tells what a line would come to without moving it', async () => {
    const { shares } = await open({ shares: { ...FULL, culture: 30 } });

    expect(shares.moved('welfare', 28)).toEqual({ ...FULL, welfare: 28, culture: 30 });
    expect(shares.kept()).toEqual({ ...FULL, culture: 30 });
  });

  it('puts the shares back to the start of the turn', async () => {
    const start = { ...FULL, culture: 0 };
    const { game, shares } = await open({ shares: start });
    expect(shares.started()).toEqual(start);
    expect(shares.changed()).toBe(false);

    shares.set('culture', 30);
    expect(shares.changed()).toBe(true);
    game.endTurn();
    expect(shares.started()).toEqual({ ...start, culture: 30 });
    expect(shares.changed()).toBe(false);

    shares.set('espionage', 9);
    shares.undo();
    expect(shares.kept()).toEqual({ ...start, culture: 30 });
    expect(shares.changed()).toBe(false);
  });

  it('begins a turn with what the last one left of the shares the treasury could not pay for', async () => {
    const { game, shares } = await open({ treasury: 1_000_000 });
    shares.set('espionage', 5);
    shares.set('training', 25);
    const over = { ...FULL, espionage: 5, training: 25 };
    game.endTurn();
    expect(shares.kept()).toEqual(over);

    game.endTurn();
    const left = { ...over, espionage: 0, welfare: 4 };
    expect(shares.kept()).toEqual(left);
    expect(shares.started()).toEqual(left);
    expect(shares.changed()).toBe(false);

    shares.set('training', 10);
    const reopened = await reopen();
    expect(reopened.started()).toEqual(left);
    expect(reopened.changed()).toBe(true);
  });

  it('has nothing to put back before a game starts', async () => {
    const { game, shares } = await open();
    game.newGame();
    await TestBed.inject(ApplicationRef).whenStable();

    expect(shares.changed()).toBe(false);
    expect(shares.most()).toEqual(shares.kept());
  });
});
