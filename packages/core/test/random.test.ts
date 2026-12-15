import { describe, expect, it } from 'vitest';

import { between, Dice, shuffle } from '../src/random.ts';

describe('Dice', () => {
  it('gives the numbers its seed decides, and the seed after them', () => {
    const dice = new Dice(7);

    expect(dice.seed).toBe(7);
    expect([dice.roll(), dice.roll()]).toEqual([0.011704753153026104, 0.06195825757458806]);
    expect(dice.seed).toBe(3_663_131_633);
    expect(dice.roll()).toBe(0.97690763277933);
  });

  it('goes on from the seed after its rolls, past the largest seed too', () => {
    const whole = new Dice(2 ** 32 - 1);
    const first = whole.roll();
    const rest = new Dice(whole.seed);

    expect(first).toBe(0.8964226141106337);
    expect(whole.seed).toBe(1_831_565_812);
    expect(rest.roll()).toBe(whole.roll());
  });
});

describe('between', () => {
  it('rises in a straight line from 0 to 1, and stays within them', () => {
    expect([0, 2, 3, 4, 6, 9].map((value) => between(value, 2, 6))).toEqual([
      0, 0, 0.25, 0.5, 1, 1,
    ]);
    expect(between(Infinity, 2, 6)).toBe(1);
  });
});

describe('shuffle', () => {
  it('gives every order of its items, the same seed the same one, rolling once fewer than they are', () => {
    const items = ['a', 'b', 'c'];
    const orders = Array.from({ length: 64 }, (_, seed) => shuffle(items, new Dice(seed)).join(''));
    const dice = new Dice(7);
    const twice = new Dice(7);
    twice.roll();
    twice.roll();

    expect(new Set(orders).size).toBe(6);
    expect(shuffle(items, dice)).toEqual(shuffle(items, new Dice(7)));
    expect(dice.seed).toBe(twice.seed);
    expect(items).toEqual(['a', 'b', 'c']);
  });
});
