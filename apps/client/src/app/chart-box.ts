import { DestroyRef, Directive, ElementRef, inject, signal } from '@angular/core';

/** The box a chart fills, and where a pointer is over it. */
@Directive({
  host: {
    '(pointerdown)': 'point($event)',
    '(pointermove)': 'point($event)',
    '(pointerleave)': 'at.set(undefined)',
  },
})
export class ChartBox {
  /** The size of the box, a phone's until it is measured. */
  readonly size = signal({ width: 300, height: 170 });
  /** Where the pointer is, in pixels from the left. */
  readonly at = signal<number | undefined>(undefined);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  constructor() {
    const resize = new ResizeObserver(() => {
      this.size.set({ width: this.host.clientWidth, height: this.host.clientHeight });
    });
    resize.observe(this.host);
    inject(DestroyRef).onDestroy(() => {
      resize.disconnect();
    });
  }

  protected point({ clientX }: PointerEvent): void {
    this.at.set(clientX - this.host.getBoundingClientRect().left);
  }
}

/** Of `points`, at least one, that whose turn stands nearest to `at`, where `across` puts turns. */
export function nearestTo<Point extends { readonly turn: number }>(
  points: readonly Point[],
  at: number,
  across: (turn: number) => number,
): Point {
  const distance = ({ turn }: Point) => Math.abs(across(turn) - at);
  return points.reduce((nearest, other) => (distance(other) < distance(nearest) ? other : nearest));
}

/** A turn named under a chart, and which side of its place the name stands. */
export interface TurnMark {
  readonly turn: number;
  readonly x: number;
  readonly anchor: 'start' | 'middle' | 'end';
}

/** The marks of the turns from `first` to `last`: both ends and the middle, where there is one. */
export function turnMarks(
  first: number,
  last: number,
  across: (turn: number) => number,
): TurnMark[] {
  const middle = Math.round((first + last) / 2);
  return [
    { turn: first, x: across(first), anchor: 'start' },
    ...(last - first > 3 ? [{ turn: middle, x: across(middle), anchor: 'middle' } as const] : []),
    ...(last > first ? [{ turn: last, x: across(last), anchor: 'end' } as const] : []),
  ];
}

/** Round values from `low` to `high`, 0 left out, a few of them. */
export function ticksBetween(low: number, high: number): number[] {
  const span = high - low;
  const power = 10 ** Math.floor(Math.log10(span));
  const digits = span / power;
  const step = power * (digits <= 2 ? 0.5 : digits <= 4 ? 1 : 2);
  const from = Math.ceil(low / step);
  const count = Math.floor(high / step + 1e-9) - from + 1;
  return Array.from(
    { length: count },
    (_, index) => +((from + index) * step).toPrecision(6),
  ).filter((value) => value !== 0);
}
