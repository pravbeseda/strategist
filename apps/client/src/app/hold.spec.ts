import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Hold } from './hold';

@Component({
  imports: [Hold],
  template: `<button
    type="button"
    appHold
    (stepped)="steps = steps + 1"
    (released)="ends = ends + 1"
    (cancelled)="drops = drops + 1"
  >
    +
  </button>`,
})
class Host {
  steps = 0;
  ends = 0;
  drops = 0;
}

describe('Hold', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  function render() {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const button = (fixture.nativeElement as HTMLElement).querySelector('button');
    if (!button) throw new Error('no button');
    const point = (type: string, init: PointerEventInit = {}) =>
      button.dispatchEvent(new PointerEvent(type, init));
    const click = (detail: number) => button.dispatchEvent(new MouseEvent('click', { detail }));
    const told = () => [fixture.componentInstance.steps, fixture.componentInstance.ends];
    return { fixture, point, click, told };
  }

  it('steps once as a press is let go, not as it begins', () => {
    const { point, click, told } = render();

    point('pointerdown');
    expect(told()).toEqual([0, 0]);
    point('pointerup');
    click(1);

    expect(told()).toEqual([1, 1]);
  });

  it('steps for a key', () => {
    const { click, told } = render();
    click(0);
    expect(told()).toEqual([1, 1]);
  });

  it('keeps stepping while held, faster after a while, and once let go is done', () => {
    const { point, click, told } = render();

    point('pointerdown');
    vi.advanceTimersByTime(400);
    expect(told()).toEqual([1, 0]);
    vi.advanceTimersByTime(10 * 130);
    expect(told()).toEqual([11, 0]);
    vi.advanceTimersByTime(130 + 10 * 45);
    expect(told()).toEqual([22, 0]);
    point('pointerup');
    click(1);
    vi.advanceTimersByTime(1_000);

    expect(told()).toEqual([22, 1]);
    click(1);
    expect(told()).toEqual([23, 2]);
  });

  it('does nothing for a press that turns into scrolling', () => {
    const { point, told } = render();

    point('pointerdown');
    vi.advanceTimersByTime(100);
    point('pointercancel');
    vi.advanceTimersByTime(1_000);

    expect(told()).toEqual([0, 0]);
  });

  it('is cancelled, not released, by a hold that turns into scrolling', () => {
    const { fixture, point, told } = render();

    point('pointerdown');
    vi.advanceTimersByTime(530);
    point('pointercancel');
    point('pointerleave');
    vi.advanceTimersByTime(1_000);

    expect(told()).toEqual([2, 0]);
    expect(fixture.componentInstance.drops).toBe(1);
  });

  it.each([50, 500])('stops with either of two fingers, the second down at %i ms', (second) => {
    const { point, told } = render();

    point('pointerdown', { pointerId: 1 });
    vi.advanceTimersByTime(second);
    point('pointerdown', { pointerId: 2 });
    vi.advanceTimersByTime(660 - second);
    point('pointerup', { pointerId: 1 });
    expect(told()).toEqual([3, 1]);
    vi.advanceTimersByTime(20);
    point('pointerup', { pointerId: 2 });
    vi.advanceTimersByTime(10_000);

    expect(told()).toEqual([3, 1]);
  });

  it('leaves the other buttons of a mouse alone, and stops as it goes', () => {
    const { fixture, point, told } = render();

    point('pointerdown', { button: 2 });
    vi.advanceTimersByTime(1_000);
    expect(told()).toEqual([0, 0]);

    point('pointerdown');
    fixture.destroy();
    vi.advanceTimersByTime(1_000);
    expect(told()).toEqual([0, 0]);
  });
});
