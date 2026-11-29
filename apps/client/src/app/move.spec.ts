import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';

import { GameStore } from './game';
import { MoveStore } from './move';
import { playTestGame, TEST_DEVICE } from './testing';

async function move() {
  TestBed.configureTestingModule({ providers: TEST_DEVICE });
  await playTestGame();
  return TestBed.inject(MoveStore);
}

describe('MoveStore', () => {
  it('offers the regions a detachment may march to', async () => {
    const moving = await move();
    expect(moving.targets()).toEqual([]);

    moving.start('brittany');

    expect(moving.from()).toBe('brittany');
    expect(moving.targets()).toEqual(['normandy']);
  });

  it('takes a pick on a target, and ends the move on any other pick', async () => {
    const moving = await move();
    moving.start('brittany');

    expect(moving.pick('normandy')).toBe(true);
    expect(moving.to()).toBe('normandy');

    moving.start('brittany');
    expect(moving.pick('bavaria')).toBe(false);
    expect(moving.from()).toBeUndefined();
  });

  it('sends the detachment and ends the move', async () => {
    const moving = await move();
    moving.start('brittany');
    moving.pick('normandy');

    moving.send(5_000);

    expect(TestBed.inject(GameStore).state()?.orders).toEqual([
      { from: 'brittany', to: 'normandy', size: 5_000 },
    ]);
    expect([moving.from(), moving.to()]).toEqual([undefined, undefined]);
  });
});
