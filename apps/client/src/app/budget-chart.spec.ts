import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';

import { BudgetChart } from './budget-chart';
import { budgetTurn } from './budget-figures';
import type { BudgetTurn } from './budget-figures';
import { BudgetTable } from './budget-table';
import { frameWithBudget, stubDialogs, TEST_DEVICE, TEST_TRANSLOCO } from './testing';

/** The budget of `turn` with these lines, nothing on the others, and what they leave collected. */
function turnOf(turn: number, lines: Parameters<typeof frameWithBudget>[1]): BudgetTurn {
  const { taxes = 0, trade = 0, sanctions = 0 } = lines;
  const collected = taxes + trade - sanctions;
  const budget = budgetTurn(frameWithBudget(turn, { collected, ...lines }));
  if (!budget) throw new Error('the frame has a budget');
  return budget;
}

/** 100 coins of taxes and trade a turn, all spent, a fifth of them withheld on the second. */
const TURNS = [
  turnOf(1, { taxes: 80, trade: 20, upkeep: 40, welfare: 50, income: 10 }),
  turnOf(2, { taxes: 80, trade: 20, sanctions: 20, upkeep: 40, welfare: 50, income: -10 }),
  turnOf(3, { taxes: 80, trade: 20, upkeep: 40, welfare: 60 }),
];

/** The chart in its box of 300 by 170 until measured: 44 to 300 across, 82 in the middle. */
async function chart(turns: readonly BudgetTurn[]) {
  stubDialogs();
  TestBed.configureTestingModule({ imports: [BudgetChart, TEST_TRANSLOCO] });
  const fixture = TestBed.createComponent(BudgetChart);
  fixture.componentRef.setInput('turns', turns);
  fixture.componentRef.setInput('format', String);
  await fixture.whenStable();
  const element = fixture.nativeElement as HTMLElement;
  const path = (selector: string) => element.querySelector(selector)?.getAttribute('d');
  return { fixture, element, path };
}

async function table(turns: readonly BudgetTurn[], turn: BudgetTurn | undefined) {
  TestBed.configureTestingModule({
    imports: [BudgetTable, TEST_TRANSLOCO],
    providers: TEST_DEVICE,
  });
  const fixture = TestBed.createComponent(BudgetTable);
  fixture.componentRef.setInput('turns', turns);
  fixture.componentRef.setInput('turn', turn);
  fixture.componentRef.setInput('format', String);
  await fixture.whenStable();
  return [...(fixture.nativeElement as HTMLElement).querySelectorAll('tr')].map((row) =>
    [...row.children].map((cell) => cell.textContent.trim()).join(' '),
  );
}

describe('BudgetChart', () => {
  it('stacks what came in up from the middle and what went down, a band for each line with coins', async () => {
    const { element, path } = await chart(TURNS);

    expect(
      [...element.querySelectorAll<SVGElement>('.band')].map(({ dataset }) => dataset['band']),
    ).toEqual(['taxes', 'trade', 'upkeep', 'welfare', 'income']);
    // 100 coins are 56 high. On turn 2 the sanctions leave 64 of the taxes and 16 of the trade.
    expect(path('[data-band="taxes"]')).toBe(
      'M44.0 37.2L172.0 46.2L300.0 37.2L300.0 82.0L172.0 82.0L44.0 82.0Z',
    );
    expect(path('[data-band="trade"]')).toBe(
      'M44.0 26.0L172.0 37.2L300.0 26.0L300.0 37.2L172.0 46.2L44.0 37.2Z',
    );
    expect(path('[data-band="upkeep"]')).toBe(
      'M44.0 104.4L172.0 104.4L300.0 104.4L300.0 82.0L172.0 82.0L44.0 82.0Z',
    );
  });

  it('runs a line along what came in on both sides, so that what the treasury paid lies beyond it', async () => {
    const { element, path } = await chart(TURNS);

    expect(
      [...element.querySelectorAll('.received')].map((line) => line.getAttribute('d')),
    ).toEqual(['M44.0 26.0L172.0 37.2L300.0 26.0', 'M44.0 138.0L172.0 126.8L300.0 138.0']);
    // The welfare of turn 2 ends at 90 coins, 10 more than came in.
    expect(path('[data-band="welfare"]')).toMatch(/^M44\.0 132\.4L172\.0 132\.4L/);
  });

  it('outlines what the sanctions withheld, and nothing in a period without them', async () => {
    const { fixture, element, path } = await chart(TURNS);
    expect(path('.withheld')).toBe(
      'M44.0 26.0L172.0 26.0L300.0 26.0L300.0 26.0L172.0 37.2L44.0 26.0Z',
    );
    expect(path('.without')).toBe('M44.0 26.0L172.0 26.0M172.0 26.0L300.0 26.0');

    fixture.componentRef.setInput('turns', [TURNS[0], TURNS[2]]);
    await fixture.whenStable();
    expect(element.querySelector('.withheld')).toBeNull();
  });

  it('points at the turn nearest to the pointer', async () => {
    const { fixture, element } = await chart(TURNS);
    expect(fixture.componentInstance.pointed()).toBeUndefined();

    element.dispatchEvent(new MouseEvent('pointermove', { clientX: 190 }));
    await fixture.whenStable();

    expect(fixture.componentInstance.pointed()).toBe(TURNS[1]);
    expect(element.querySelector('.cross')?.getAttribute('x1')).toBe('172');
  });

  it('goes on pointing at the turn pressed once the pointer has left', async () => {
    const { fixture, element } = await chart(TURNS.slice(1));
    const { pointed } = fixture.componentInstance;
    const point = (type: string, clientX: number) =>
      element.dispatchEvent(new MouseEvent(type, { clientX }));

    // A finger put down on turn 3 and lifted on turn 2.
    point('pointerdown', 300);
    point('pointermove', 60);
    point('pointerup', 60);
    point('pointerleave', 60);
    await fixture.whenStable();
    expect(pointed()).toBe(TURNS[1]);
    expect(element.querySelector('.cross')?.getAttribute('x1')).toBe('44');
    expect(element.querySelector('input')?.value).toBe('0');

    // Moving over the chart without a press points only until the pointer leaves.
    point('pointermove', 300);
    expect(pointed()).toBe(TURNS[2]);
    point('pointerleave', 300);
    expect(pointed()).toBe(TURNS[1]);

    // Past turns restored before it move its place, not the turn.
    fixture.componentRef.setInput('turns', TURNS);
    await fixture.whenStable();
    expect(pointed()).toBe(TURNS[1]);
    expect(element.querySelector('input')?.value).toBe('1');

    // A period without the turn points at none.
    fixture.componentRef.setInput('turns', [TURNS[0], TURNS[2]]);
    await fixture.whenStable();
    expect(pointed()).toBeUndefined();
    expect(element.querySelector('.cross')).toBeNull();
    expect(element.querySelector('input')?.value).toBe('1');
  });

  it('keeps the turn of a press begun on the chart alone, by the main button', async () => {
    const { fixture, element } = await chart(TURNS);
    const { pointed } = fixture.componentInstance;
    const point = (type: string, clientX: number, button = 0) =>
      element.dispatchEvent(new MouseEvent(type, { clientX, button }));
    point('pointerdown', 172);
    point('pointerup', 172);
    point('pointerleave', 172);
    expect(pointed()).toBe(TURNS[1]);

    // Pressed beside the chart and released over it.
    point('pointermove', 44);
    point('pointerup', 44);
    point('pointerleave', 44);
    expect(pointed()).toBe(TURNS[1]);

    // Pressed on the chart and released beside it, then the other way round.
    point('pointerdown', 44);
    point('pointerleave', 44);
    point('pointermove', 44);
    point('pointerup', 44);
    point('pointerleave', 44);
    expect(pointed()).toBe(TURNS[1]);

    point('pointerdown', 44, 2);
    point('pointerup', 44, 2);
    point('pointerleave', 44);
    expect(pointed()).toBe(TURNS[1]);
  });

  it('points at a turn by the keyboard too, also once it has left the chart', async () => {
    const { fixture, element } = await chart(TURNS);
    const slider = element.querySelector('input');
    if (!slider) throw new Error('the chart has a slider');
    expect(slider.value).toBe('2');
    expect(slider.getAttribute('aria-valuetext')).toBe('turn 3');

    slider.value = '0';
    slider.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(fixture.componentInstance.pointed()).toBe(TURNS[0]);
    expect(slider.getAttribute('aria-valuetext')).toBe('turn 1');

    slider.dispatchEvent(new Event('blur'));
    await fixture.whenStable();
    expect(fixture.componentInstance.pointed()).toBe(TURNS[0]);
    expect(slider.value).toBe('0');
  });

  it('points where the keyboard or the pointer moved last', async () => {
    const { fixture, element } = await chart(TURNS);
    const slider = element.querySelector('input');
    if (!slider) throw new Error('the chart has a slider');
    const { pointed } = fixture.componentInstance;
    element.dispatchEvent(new MouseEvent('pointermove', { clientX: 300 }));
    expect(pointed()).toBe(TURNS[2]);

    slider.value = '0';
    slider.dispatchEvent(new Event('input'));
    expect(pointed()).toBe(TURNS[0]);

    element.dispatchEvent(new MouseEvent('pointermove', { clientX: 172 }));
    expect(pointed()).toBe(TURNS[1]);
  });
});

describe('BudgetTable', () => {
  it('tells the lines as the chart stacks them, those without coins in all its turns left out', async () => {
    expect(await table(TURNS, TURNS[0])).toEqual([
      'Income 100',
      'Trade 20% 20',
      'Taxes 80% 80',
      'Spending 100',
      'Army upkeep 40% 40',
      'Welfare 50% 50',
      'To the treasury 10% 10',
    ]);
  });

  it('tells what the sanctions withheld and what the treasury paid only on a turn with any', async () => {
    expect(await table(TURNS, TURNS[1])).toEqual([
      'Income 80',
      'Trade 20% 16',
      'Taxes 80% 64',
      'Lost to sanctions  20',
      'Spending 90',
      'Army upkeep 50% 40',
      'Welfare 63% 50',
      'To the treasury 0% 0',
      'From the treasury  10',
    ]);
  });

  it('gives no part of an income of nothing, when the sanctions withhold all of it', async () => {
    const outcast = turnOf(4, {
      taxes: 8_940_000,
      trade: 162_329,
      sanctions: 9_102_330,
      collected: 0,
      upkeep: 40,
      income: -40,
    });

    expect(await table([outcast], outcast)).toEqual([
      'Income 0',
      'Lost to sanctions  9102330',
      'Spending 40',
      'Army upkeep 0% 40',
      'From the treasury  40',
    ]);
  });
});
