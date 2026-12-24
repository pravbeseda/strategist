import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';

import { SidewaysScroll } from './sideways-scroll';
import { stubDialogs } from './testing';

@Component({
  selector: 'app-test-row',
  imports: [SidewaysScroll],
  template: `<div appSidewaysScroll>
    <button type="button">{{ label }}</button>
  </div>`,
})
class Row {
  protected readonly label = '1';
}

/** The row as if its buttons took `content` pixels of the 100 it has. */
async function render(content: number) {
  stubDialogs();
  const fixture = TestBed.createComponent(Row);
  await fixture.whenStable();
  const row = (fixture.nativeElement as HTMLElement).querySelector('div');
  if (!row) throw new Error('no row');
  Object.defineProperties(row, {
    clientWidth: { value: 100 },
    scrollWidth: { value: content },
  });
  const scrollTo = async (left: number) => {
    row.scrollLeft = left;
    row.dispatchEvent(new Event('scroll'));
    await fixture.whenStable();
    return row.className;
  };
  const wheel = (turn: WheelEventInit) => {
    const event = new WheelEvent('wheel', { ...turn, cancelable: true });
    row.dispatchEvent(event);
    return event.defaultPrevented;
  };
  return { row, scrollTo, wheel };
}

describe('SidewaysScroll', () => {
  it('tells on which side there is more', async () => {
    const { scrollTo } = await render(160);

    expect(await scrollTo(0)).toBe('after');
    expect((await scrollTo(30)).split(' ').sort()).toEqual(['after', 'before']);
    expect(await scrollTo(60)).toBe('before');
  });

  it('turns the wheel of a mouse sideways, and leaves a trackpad its own way', async () => {
    const { row, wheel } = await render(160);

    expect(wheel({ deltaY: 40 })).toBe(true);
    expect(row.scrollLeft).toBe(40);
    expect(wheel({ deltaX: 40, deltaY: 5 })).toBe(false);
    expect(row.scrollLeft).toBe(40);
  });

  it('leaves the wheel alone while everything fits', async () => {
    const { row, scrollTo, wheel } = await render(100);

    expect(await scrollTo(0)).toBe('');
    expect(wheel({ deltaY: 40 })).toBe(false);
    expect(row.scrollLeft).toBe(0);
  });

  it('brings the button pressed to the middle', async () => {
    const { row } = await render(160);
    const button = row.querySelector('button');
    if (!button) throw new Error('no button');
    Object.defineProperties(button, { offsetLeft: { value: 90 }, offsetWidth: { value: 20 } });

    button.click();

    expect(row.scrollLeft).toBe(50);
  });
});
