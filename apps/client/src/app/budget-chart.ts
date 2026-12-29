import { Component, computed, inject, input, signal } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

import { SOURCES, SPENDING } from './budget-figures';
import type { Band, BudgetTurn } from './budget-figures';
import { ChartBox, nearestTo, ticksBetween, turnMarks } from './chart-box';

/** Room above the bands for their name, as much under them, and under those for the turns. */
const TOP = 12;
const NAME = 14;
const BOTTOM = 18;
/** Room left of the bands for the numbers of the grid, which would be lost on their colours. */
const LEFT = 44;
/** The lowest half of a chart, in pixels, with room for every line of the grid. */
const TALL = 90;

/**
 * The budgets of `turns` as a mirror: what came in stacked up from the middle, what went stacked
 * down, a band of its colour for each source and each line of the spending. A dark line runs along
 * what came in, on both sides: bands below its lower one were paid by the treasury. A hatched
 * outline over the upper one is what the sanctions withheld. It fills the box it is given, and
 * `pointed` is the turn under the pointer, or else the one pressed last. To the keyboard and a
 * screen reader it is a slider along the turns, which moves the one pressed.
 */
@Component({
  selector: 'app-budget-chart',
  imports: [TranslocoPipe],
  template: `
    @let shown = plot();
    <svg
      role="img"
      [attr.aria-label]="'statistics.budgetChart' | transloco"
      [attr.width]="size().width"
      [attr.height]="size().height"
    >
      <pattern
        id="withheld-stripes"
        width="4"
        height="4"
        patternUnits="userSpaceOnUse"
        patternTransform="rotate(45)"
      >
        <rect class="stripe" width="2" height="4" />
      </pattern>
      @for (tick of shown.ticks; track tick.y) {
        <line
          class="grid"
          [attr.x1]="left"
          [attr.x2]="size().width"
          [attr.y1]="tick.y"
          [attr.y2]="tick.y"
        />
        <text [attr.x]="left - 5" [attr.y]="tick.y + 4" text-anchor="end">
          {{ format()(tick.value) }}
        </text>
      }
      @for (band of shown.bands; track band.line) {
        <path
          class="band"
          [attr.data-band]="band.line"
          [attr.d]="band.path"
          [style.fill]="'var(--share-' + band.line + ')'"
        />
      }
      @if (shown.withheld; as withheld) {
        <path class="withheld" fill="url(#withheld-stripes)" [attr.d]="withheld.area" />
        <path class="without" [attr.d]="withheld.edge" />
      }
      @for (line of shown.received; track $index) {
        <path class="received" [attr.d]="line" />
      }
      <line
        class="middle"
        [attr.x1]="left"
        [attr.x2]="size().width"
        [attr.y1]="shown.middle"
        [attr.y2]="shown.middle"
      />
      <text class="side" [attr.x]="left" [attr.y]="top + 6">
        {{ 'statistics.income' | transloco }}
      </text>
      <text class="side" [attr.x]="left" [attr.y]="shown.floor - 1">
        {{ 'statistics.spending' | transloco }}
      </text>
      @for (mark of shown.marks; track mark.turn) {
        <text
          class="turn"
          [attr.x]="mark.x"
          [attr.y]="size().height - 3"
          [attr.text-anchor]="mark.anchor"
        >
          {{ mark.anchor === 'start' ? ('statistics.turn' | transloco: mark) : mark.turn }}
        </text>
      }
      @if (pointed(); as at) {
        <line
          class="cross"
          [attr.x1]="shown.x(at.turn)"
          [attr.x2]="shown.x(at.turn)"
          [attr.y1]="top"
          [attr.y2]="shown.floor"
        />
      }
    </svg>
    @let last = turns().length - 1;
    <input
      type="range"
      min="0"
      [max]="last"
      [value]="kept() ?? last"
      [attr.aria-label]="'statistics.turnShown' | transloco"
      [attr.aria-valuetext]="'statistics.turn' | transloco: { turn: turns()[kept() ?? last]?.turn }"
      (input)="pick($event)"
    />
  `,
  hostDirectives: [ChartBox],
  host: {
    '(pointerdown)': 'pressing = $event.button === 0',
    '(pointerup)': 'release()',
    '(pointerleave)': 'pressing = false',
  },
  styleUrl: './chart.css',
  styles: `
    .band {
      stroke: var(--solid);
    }
    .received,
    .without {
      fill: none;
    }
    .received {
      stroke: var(--text);
      stroke-width: 1.5;
    }
    .stripe {
      fill: var(--muted);
    }
    .without {
      stroke: var(--muted);
      stroke-dasharray: 4 3;
    }
    .middle {
      stroke: var(--muted);
    }
    .cross {
      stroke: var(--text);
    }
    .side {
      font-weight: 600;
    }
    /* Only the keyboard and a screen reader move it: a pointer picks a turn on the chart itself. */
    input {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      margin: 0;
      opacity: 0;
      pointer-events: none;
    }
    :host:has(input:focus-visible) {
      border-radius: 4px;
      outline: 2px solid var(--accent);
      outline-offset: 2px;
    }
  `,
})
export class BudgetChart {
  /** From the oldest; at least two. */
  readonly turns = input.required<readonly BudgetTurn[]>();
  /** How coins are written. */
  readonly format = input.required<(coins: number) => string>();

  protected readonly top = TOP;
  protected readonly left = LEFT;
  private readonly box = inject(ChartBox);
  protected readonly size = this.box.size;
  protected readonly plot = computed(() => plot(this.turns(), this.size()));

  /** Whether a press by the main button began on the chart and has not left it. */
  protected pressing = false;
  /** The number of the turn pressed last, or moved to on the slider. */
  private readonly pressed = signal<number | undefined>(undefined);
  /** The place of that turn among `turns`, none in a period without it. */
  protected readonly kept = computed(() => {
    const place = this.turns().findIndex(({ turn }) => turn === this.pressed());
    return place < 0 ? undefined : place;
  });

  /** The turn nearest to the pointer, or the one kept while no pointer is over the chart. */
  readonly pointed = computed(() => {
    const at = this.box.at();
    if (at !== undefined) return nearestTo(this.turns(), at, this.plot().x);
    const kept = this.kept();
    return kept === undefined ? undefined : this.turns()[kept];
  });

  protected release(): void {
    if (this.pressing) this.pressed.set(this.pointed()?.turn);
    this.pressing = false;
  }

  protected pick({ target }: Event): void {
    this.pressed.set(this.turns()[Number((target as HTMLInputElement).value)]?.turn);
    // A pointer left lying on the chart no longer points until it moves.
    this.box.at.set(undefined);
  }
}

/** The bands and the marks of the chart in a box of `width` by `height`, in pixels. */
function plot(turns: readonly BudgetTurn[], { width, height }: { width: number; height: number }) {
  const floor = Math.max(TOP + 2 * NAME + 4, height - BOTTOM);
  const middle = (TOP + floor) / 2;
  const reach = middle - TOP - NAME;
  const most = Math.max(
    ...turns.map((turn) => Math.max(turn.received + turn.withheld, turn.spent)),
  );
  const high = most > 0 ? most : 1;
  const first = turns[0]?.turn ?? 1;
  const last = turns.at(-1)?.turn ?? first;

  const x = (turn: number) =>
    LEFT + ((turn - first) / Math.max(1, last - first)) * Math.max(1, width - LEFT);
  const up = (coins: number) => middle - (coins / high) * reach;
  const down = (coins: number) => middle + (coins / high) * reach;

  const points = (coins: readonly number[], y: (coins: number) => number) =>
    turns.map(({ turn }, index) => `${x(turn).toFixed(1)} ${y(coins[index] ?? 0).toFixed(1)}`);
  const area = (from: readonly number[], to: readonly number[], y: (coins: number) => number) =>
    `M${[...points(to, y), ...points(from, y).reverse()].join('L')}Z`;

  /** A band for each of `lines` on which any turn has coins, each beyond the one before. */
  const stack = (lines: readonly Band[], y: (coins: number) => number) => {
    let from: readonly number[] = turns.map(() => 0);
    return lines.flatMap((line) => {
      if (!turns.some(({ coins }) => coins[line] > 0)) return [];
      const to = turns.map(({ coins }, index) => (from[index] ?? 0) + coins[line]);
      const path = area(from, to, y);
      from = to;
      return [{ line, path }];
    });
  };

  const received = turns.map((turn) => turn.received);
  const earned = turns.map((turn) => turn.received + turn.withheld);
  const ticks = ticksBetween(0, high);
  return {
    x,
    middle,
    floor,
    ticks: (reach < TALL ? ticks.slice(-1) : ticks).flatMap((value) => [
      { value, y: up(value) },
      { value, y: down(value) },
    ]),
    bands: [...stack(SOURCES, up), ...stack(SPENDING, down)],
    received: [up, down].map((y) => `M${points(received, y).join('L')}`),
    withheld: turns.some((turn) => turn.withheld > 0)
      ? { area: area(received, earned, up), edge: edgeOver(turns, points(earned, up)) }
      : undefined,
    marks: turnMarks(first, last, x),
  };
}

/** The line through `points` along the turns on which something was withheld. */
function edgeOver(turns: readonly BudgetTurn[], points: readonly string[]): string {
  return points
    .slice(1)
    .map((point, index) => {
      const withheld = [turns[index], turns[index + 1]].some((turn) => (turn?.withheld ?? 0) > 0);
      return withheld ? `M${points[index] ?? point}L${point}` : '';
    })
    .join('');
}
