import { TestBed } from '@angular/core/testing';
import { RANKED_STATS } from '@strategist/core';
import type { HistoryFrame, RankedStat } from '@strategist/core';
import { describe, expect, it } from 'vitest';

import { StatisticsChart } from './statistics-chart';
import { stubDialogs, TEST_TRANSLOCO } from './testing';

/** A frame of `turn` with one number for every indicator of each country. */
const frame = (turn: number, countries: Readonly<Record<string, number>>): HistoryFrame => ({
  turn,
  countries: Object.fromEntries(
    Object.entries(countries).map(([country, value]) => [country, RANKED_STATS.map(() => value)]),
  ),
});

const FRANCE = { country: 'FRA', name: 'France', colour: 'blue' };
const GERMANY = { country: 'DEU', name: 'Germany', colour: 'orange' };

/** The chart in its box of 300 by 170 until measured, 276 of it for the lines. */
async function render(frames: readonly HistoryFrame[], stat: RankedStat = 'population') {
  stubDialogs();
  TestBed.configureTestingModule({ imports: [StatisticsChart, TEST_TRANSLOCO] });
  const fixture = TestBed.createComponent(StatisticsChart);
  fixture.componentRef.setInput('frames', frames);
  fixture.componentRef.setInput('stat', stat);
  fixture.componentRef.setInput('lines', [FRANCE, GERMANY]);
  fixture.componentRef.setInput('format', String);
  fixture.componentRef.setInput('label', 'Population by turns');
  await fixture.whenStable();
  const element = fixture.nativeElement as HTMLElement;
  const paths = (selector: string) =>
    [...element.querySelectorAll(selector)].map((path) => path.getAttribute('d'));
  const texts = (selector: string) =>
    [...element.querySelectorAll(selector)].map((text) => text.textContent.trim());
  const point = async (clientX: number) => {
    element.dispatchEvent(new MouseEvent('pointermove', { clientX }));
    await fixture.whenStable();
  };
  return { fixture, element, paths, texts, point };
}

describe('StatisticsChart', () => {
  it('draws the values by the turn, the player on top and the others behind', async () => {
    const { paths, texts } = await render([
      frame(1, { FRA: 0, DEU: 50, AUT: 20 }),
      frame(6, { FRA: 50, DEU: 100, AUT: 20 }),
      frame(11, { FRA: 25, DEU: 100, AUT: 20 }),
    ]);

    // 0 lies at 152 and the most, 100, at 12.
    expect(paths('.line')).toEqual([
      'M0.0 82.0L138.0 12.0L276.0 12.0',
      'M0.0 152.0L138.0 82.0L276.0 117.0',
    ]);
    expect(paths('.rest')).toEqual(['M0.0 124.0L138.0 124.0L276.0 124.0']);
    expect(texts('text:not([text-anchor])')).toEqual(['50', '100']);
    expect(texts('text[text-anchor]')).toEqual(['turn 1', '6', '11']);
  });

  it('draws the places of what is secret, the first at the top, and nobody else', async () => {
    const { paths, texts } = await render(
      [frame(1, { FRA: 4, DEU: 1, AUT: 2 }), frame(2, { FRA: 1, DEU: 4, AUT: 2 })],
      'army',
    );

    expect(paths('.line')).toEqual(['M0.0 12.0L276.0 152.0', 'M0.0 152.0L276.0 12.0']);
    expect(paths('.rest')).toEqual([]);
    expect(texts('text:not([text-anchor])')).toEqual(['1']);
  });

  it('breaks the line of a country while it holds nothing, and ends it without a flag', async () => {
    const { element, paths } = await render([
      frame(1, { FRA: 100, DEU: 100 }),
      frame(2, { FRA: 100 }),
      frame(3, { FRA: 100, DEU: 100 }),
      frame(4, { FRA: 100, DEU: 100 }),
      frame(5, { FRA: 100 }),
    ]);

    expect(paths('.line')[0]).toBe('M0.0 12.0M138.0 12.0L207.0 12.0');
    expect([...element.querySelectorAll('image')].map((flag) => flag.getAttribute('href'))).toEqual(
      ['data/scenarios/europe-modern/flags/FRA.svg'],
    );
  });

  it('keeps the flags of lines that end together apart', async () => {
    const { element } = await render([frame(1, { FRA: 0, DEU: 0 }), frame(2, { FRA: 0, DEU: 0 })]);

    const [upper = 0, lower = 0] = [...element.querySelectorAll('image')].map((flag) =>
      Number(flag.getAttribute('y')),
    );
    expect(lower - upper).toBeGreaterThanOrEqual(16);
    // The lower one stays by the floor of the chart.
    expect(lower).toBe(144);
  });

  it('tells the turn nearest to the pointer, from the first place', async () => {
    const { fixture, element, point, texts } = await render([
      frame(1, { FRA: 0, DEU: 50 }),
      frame(6, { FRA: 70, DEU: 60 }),
      frame(11, { FRA: 25, DEU: 100 }),
    ]);
    expect(element.querySelector('.tip')).toBeNull();

    await point(120);
    expect(texts('.tip p:first-child')).toEqual(['turn 6']);
    expect(texts('.tip b')).toEqual(['70', '60']);
    expect(texts('.tip .name')).toEqual(['France', 'Germany']);

    element.dispatchEvent(new MouseEvent('pointerleave'));
    await fixture.whenStable();
    expect(element.querySelector('.tip')).toBeNull();
  });
});
