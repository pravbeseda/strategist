import { Component, computed, DestroyRef, ElementRef, inject, input, signal } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { isPublicStat, placeIn, valueIn } from '@strategist/core';
import type { CountryId, HistoryFrame, RankedStat } from '@strategist/core';

import { flagUrl } from './world';

/** A country whose line stands out on the chart. */
export interface ChartLine {
  readonly country: CountryId;
  readonly name: string;
  /** As CSS writes it. */
  readonly colour: string;
}

/** Room above the lines, below them for the turns, and right of them for the flags at their ends. */
const TOP = 12;
const BOTTOM = 18;
const RIGHT = 24;
const FLAG = 16;
/** The places the chart marks where it draws places. */
const PLACE_TICKS = [1, 5, 10, 20, 40];

/**
 * An indicator over the turns of `frames`: the values of a public one, a line for each of `lines`,
 * the first on top and each with its flag at its end, and all the other countries grey behind them;
 * of a secret one the places of `lines`, the first place at the top. It fills the box it is given,
 * and a pointer over it tells the turn and where each of `lines` stood.
 */
@Component({
  selector: 'app-statistics-chart',
  imports: [TranslocoPipe],
  template: `
    @let shown = plot();
    <svg
      role="img"
      [attr.aria-label]="label()"
      [attr.width]="size().width"
      [attr.height]="size().height"
    >
      @for (tick of shown.ticks; track tick.value) {
        <line class="grid" x1="0" [attr.x2]="shown.width" [attr.y1]="tick.y" [attr.y2]="tick.y" />
      }
      @for (line of shown.rest; track line.country) {
        <path class="rest" [attr.d]="line.path" />
      }
      @for (line of shown.lines; track line.country) {
        <path class="line" [attr.d]="line.path" [style.stroke]="line.colour" />
      }
      @for (tick of shown.ticks; track tick.value) {
        <text x="0" [attr.y]="tick.y - 3">{{ format()(tick.value) }}</text>
      }
      @for (end of shown.ends; track end.country) {
        <line
          class="lead"
          [style.stroke]="end.colour"
          [attr.x1]="shown.width"
          [attr.y1]="end.y"
          [attr.x2]="end.x"
          [attr.y2]="end.centre"
        />
        <image
          [attr.width]="flagSize"
          [attr.height]="flagSize"
          [attr.href]="end.flag"
          [attr.x]="end.x"
          [attr.y]="end.flagY"
        />
      }
      @for (mark of shown.turns; track mark.turn) {
        <text [attr.x]="mark.x" [attr.y]="size().height - 3" [attr.text-anchor]="mark.anchor">
          {{ mark.anchor === 'start' ? ('statistics.turn' | transloco: mark) : mark.turn }}
        </text>
      }
      @if (pointed(); as at) {
        <line
          class="cross"
          [attr.x1]="at.x"
          [attr.x2]="at.x"
          [attr.y1]="ceiling"
          [attr.y2]="shown.floor"
        />
      }
    </svg>
    @if (pointed(); as at) {
      <div class="tip" [style.left.px]="at.left" [style.right.px]="at.right">
        <p>{{ 'statistics.turn' | transloco: at }}</p>
        @for (line of at.lines; track line.country) {
          <p>
            <span class="key" [style.background]="line.colour"></span>
            <b>{{ format()(line.value) }}</b>
            <span class="name">{{ line.name }}</span>
          </p>
        }
      </div>
    }
  `,
  host: {
    '(pointerdown)': 'point($event)',
    '(pointermove)': 'point($event)',
    '(pointerleave)': 'at.set(undefined)',
  },
  styles: `
    :host {
      position: relative;
      display: block;
      min-width: 0;
      /* A finger drawn along the turns reads them; drawn up or down it scrolls what holds the chart. */
      touch-action: pan-y;
    }
    svg {
      position: absolute;
      display: block;
      overflow: visible;
    }
    .grid {
      stroke: var(--border);
    }
    path {
      fill: none;
      stroke-linejoin: round;
      stroke-linecap: round;
    }
    .rest {
      stroke: var(--line-rest);
    }
    .line {
      stroke-width: 2;
    }
    .line:last-of-type {
      stroke-width: 2.5;
    }
    .lead {
      stroke-width: 1.5;
    }
    .cross {
      stroke: var(--muted);
    }
    text {
      fill: var(--muted);
      font-size: 11px;
      font-variant-numeric: tabular-nums;
      /* Keeps the numbers readable over the lines. */
      paint-order: stroke;
      stroke: var(--solid);
      stroke-width: 3px;
      stroke-linejoin: round;
    }
    .tip {
      position: absolute;
      top: 4px;
      max-width: 60%;
      padding: 5px 8px;
      border: 1px solid var(--border);
      border-radius: 8px;
      background: var(--solid);
      box-shadow: var(--shadow);
      font-size: 12.5px;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
      pointer-events: none;
    }
    .tip p {
      display: flex;
      align-items: center;
      gap: 6px;
      margin: 0;
    }
    .tip p:first-child {
      color: var(--muted);
    }
    .key {
      flex: none;
      width: 12px;
      height: 3px;
      border-radius: 2px;
    }
    .name {
      overflow: hidden;
      text-overflow: ellipsis;
    }
  `,
})
export class StatisticsChart {
  /** From the oldest; at least one. */
  readonly frames = input.required<readonly HistoryFrame[]>();
  readonly stat = input.required<RankedStat>();
  readonly lines = input.required<readonly ChartLine[]>();
  /** How a value of the indicator is written, or a place where the chart draws places. */
  readonly format = input.required<(value: number) => string>();
  /** What a screen reader is told the chart is. */
  readonly label = input.required<string>();

  protected readonly flagSize = FLAG;
  protected readonly ceiling = TOP;
  /** The size of the box, a phone's until it is measured. */
  protected readonly size = signal({ width: 300, height: 170 });
  /** Where the pointer is, in pixels from the left. */
  protected readonly at = signal<number | undefined>(undefined);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  protected readonly plot = computed(() => {
    const { width, height } = this.size();
    return plot(this.frames(), this.stat(), this.lines(), { width, height });
  });

  /** The turn nearest to the pointer, with what each line stood at, from the first place. */
  protected readonly pointed = computed(() => {
    const at = this.at();
    if (at === undefined) return undefined;
    const { x: across, width } = this.plot();
    const distance = ({ turn }: HistoryFrame) => Math.abs(across(turn) - at);
    const frame = this.frames().reduce((nearest, other) =>
      distance(other) < distance(nearest) ? other : nearest,
    );
    const x = across(frame.turn);
    const stat = this.stat();
    const place = ({ country }: ChartLine) => placeIn(frame, country, stat) ?? 0;
    return {
      x,
      turn: frame.turn,
      // On the side with the more room.
      left: x > width / 2 ? undefined : x + 8,
      right: x > width / 2 ? this.size().width - x + 8 : undefined,
      lines: [...this.lines()]
        .sort((a, b) => place(a) - place(b))
        .flatMap((line) => {
          const value = valueIn(frame, line.country, stat);
          return value === undefined ? [] : [{ ...line, value }];
        }),
    };
  });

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

/** The lines and the marks of the chart in a box of `width` by `height`, in pixels. */
function plot(
  frames: readonly HistoryFrame[],
  stat: RankedStat,
  lines: readonly ChartLine[],
  { width: outer, height }: { width: number; height: number },
) {
  const values = isPublicStat(stat);
  const width = Math.max(1, outer - RIGHT);
  const floor = Math.max(TOP + 1, height - BOTTOM);
  const first = frames[0]?.turn ?? 1;
  const last = frames.at(-1)?.turn ?? first;
  const every = frames.flatMap((frame) =>
    Object.keys(frame.countries).flatMap((country) => valueIn(frame, country, stat) ?? []),
  );
  const low = values ? every.reduce((least, value) => Math.min(least, value), 0) : 1;
  const top = every.reduce((most, value) => Math.max(most, value), low);
  const high = top === low ? low + 1 : top;

  // One turn alone stands at its end, where the flags are.
  const x = (turn: number) => (last === first ? width : ((turn - first) / (last - first)) * width);
  // The first places are the ones to tell apart, so the places are spread by their square roots.
  const depth = (value: number) =>
    values ? (high - value) / (high - low) : (Math.sqrt(value) - 1) / (Math.sqrt(high) - 1);
  const y = (value: number) => TOP + depth(value) * (floor - TOP);

  const path = (country: CountryId) => {
    let drawing = false;
    let drawn = '';
    for (const frame of frames) {
      const value = valueIn(frame, country, stat);
      if (value !== undefined) {
        drawn += `${drawing ? 'L' : 'M'}${x(frame.turn).toFixed(1)} ${y(value).toFixed(1)}`;
      }
      drawing = value !== undefined;
    }
    return drawn;
  };

  const chosen = new Set(lines.map(({ country }) => country));
  const others = new Set(frames.flatMap(({ countries }) => Object.keys(countries)));
  const now = frames.at(-1);
  const ends = lines
    .flatMap(({ country, colour }) => {
      const value = now && valueIn(now, country, stat);
      return value === undefined ? [] : [{ country, colour, y: y(value) }];
    })
    .sort((a, b) => a.y - b.y);
  const flags = spread(
    ends.map((end) => end.y - FLAG / 2),
    FLAG + 1,
    floor - FLAG / 2,
  );
  const middle = Math.round((first + last) / 2);
  return {
    x,
    width,
    floor,
    ticks: (values ? ticksBetween(low, high) : PLACE_TICKS.filter((place) => place <= high)).map(
      (value) => ({ value, y: y(value) }),
    ),
    rest: values
      ? [...others]
          .filter((country) => !chosen.has(country))
          .map((country) => ({ country, path: path(country) }))
      : [],
    // Drawn last, the first line is on top.
    lines: lines.map((line) => ({ ...line, path: path(line.country) })).reverse(),
    ends: ends.map((end, index) => ({
      ...end,
      x: width + 6,
      flagY: flags[index] ?? end.y,
      centre: (flags[index] ?? end.y) + FLAG / 2,
      flag: flagUrl(end.country),
    })),
    turns: [
      { turn: first, x: 0, anchor: 'start' },
      ...(last - first > 3 ? [{ turn: middle, x: x(middle), anchor: 'middle' }] : []),
      ...(last > first ? [{ turn: last, x: width, anchor: 'end' }] : []),
    ],
  };
}

/** Round values from `low` to `high`, 0 left out, a few of them. */
function ticksBetween(low: number, high: number): number[] {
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

/** The ascending `places` moved apart by at least `gap`, none past `end`. */
function spread(places: readonly number[], gap: number, end: number): number[] {
  const apart: number[] = [];
  for (const place of places) apart.push(Math.max(place, (apart.at(-1) ?? -Infinity) + gap));
  for (let index = apart.length - 1, limit = end; index >= 0; index--, limit -= gap) {
    apart[index] = limit = Math.min(apart[index] ?? limit, limit);
  }
  return apart;
}
