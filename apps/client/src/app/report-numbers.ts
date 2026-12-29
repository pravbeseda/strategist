import { Component, computed, inject, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { budgetIn } from '@strategist/core';
import type { Change, TurnChanges } from '@strategist/core';

import { GameStore } from './game';
import { ICONS } from './icons';
import { Preferences, REPORT_TILES } from './preferences';
import type { ReportTile } from './preferences';
import type { Tone } from './report-row';
import { signed, tenths } from './signed';

/** By how much a number moved, as the language writes it, and whether that is good. */
interface Moved {
  readonly change: string;
  readonly tone: Tone;
}

/** What moved the number of an open tile: the key of its words, and an amount where one is told. */
interface Cause extends Partial<Moved> {
  readonly key: string;
  readonly amount?: string;
}

const LEVELS = ['welfare', 'culture', 'training'] as const;

/**
 * What a turn changed in the player's country: a tile each for the treasury, the people and the
 * army, with the change and what it came to, and under them the levels with theirs. A tap on a
 * tile opens what moved its number, one tile at a time, and it stays open for the reports to come.
 */
@Component({
  selector: 'app-report-numbers',
  imports: [TranslocoPipe],
  template: `
    @let shown = view();
    <div class="tiles">
      @for (tile of shown.tiles; track tile.key) {
        <button
          type="button"
          class="tile"
          [attr.aria-expanded]="open() === tile.key"
          (click)="toggle(tile.key)"
        >
          <span class="label">
            <svg viewBox="0 0 512 512" aria-hidden="true"><path [attr.d]="tile.icon" /></svg>
            <span>{{ 'report.numbers.' + tile.key + '.title' | transloco }}</span>
          </span>
          <b class="change" [attr.data-tone]="tile.tone">{{ tile.change }}</b>
          <small>{{ tile.now }}</small>
        </button>
      }
    </div>
    @if (shown.causes; as causes) {
      <ul class="causes">
        @for (cause of causes; track cause.key) {
          <li>
            <span>{{ 'report.numbers.' + cause.key | transloco }}</span>
            <span class="amounts">
              @if (cause.amount) {
                <b>{{ cause.amount }}</b>
              }
              @if (cause.change) {
                <b [attr.data-tone]="cause.tone">{{ cause.change }}</b>
              }
            </span>
          </li>
        } @empty {
          <li>{{ 'report.numbers.unmoved' | transloco }}</li>
        }
      </ul>
    }
    <div class="levels">
      @for (level of shown.levels; track level.key) {
        <div class="level">
          <span class="line">
            <svg
              viewBox="0 0 512 512"
              aria-hidden="true"
              [style.color]="'var(--share-' + level.key + ')'"
            >
              <path [attr.d]="level.icon" />
            </svg>
            <b>{{ level.now }}</b>
            <b class="change" [attr.data-tone]="level.tone">{{ level.change }}</b>
          </span>
          <small>{{ 'report.numbers.levels.' + level.key | transloco }}</small>
        </div>
      }
    </div>
  `,
  styleUrl: './tone.css',
  styles: `
    :host {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: 6px;
      font-variant-numeric: tabular-nums;
    }
    .tiles,
    .levels {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: min(6px, 1.4vw);
    }
    /* The longest word of the three takes a little more than its third. */
    .levels {
      grid-template-columns: minmax(0, 1.2fr) repeat(2, minmax(0, 1fr));
    }
    .tile,
    .level,
    .causes {
      border-radius: 9px;
      background: color-mix(in srgb, var(--text) 6%, transparent);
    }
    .tile {
      padding: 6px min(6px, 1.3vw) 5px;
      border: 1px solid transparent;
      color: inherit;
      font: inherit;
      text-align: left;
      white-space: nowrap;
      cursor: pointer;
    }
    .tile[aria-expanded='true'] {
      border-color: var(--accent);
      box-shadow: inset 0 0 0 1px var(--accent);
    }
    .tile:focus-visible {
      outline: 2px solid var(--accent);
      outline-offset: -2px;
    }
    .label {
      display: flex;
      align-items: center;
      gap: 3px;
      color: var(--muted);
      font-size: min(12px, 3.2vw);
      letter-spacing: -0.2px;
    }
    svg {
      flex: none;
      width: 15px;
      height: 15px;
      fill: currentColor;
    }
    .label svg {
      color: var(--text);
    }
    b {
      font-weight: 600;
    }
    .tile .change {
      display: block;
      font-size: min(16px, 4.3vw);
      font-weight: 700;
      letter-spacing: -0.2px;
    }
    small {
      display: block;
      color: var(--muted);
      font-size: min(12px, 3.2vw);
    }
    .causes {
      margin: 0;
      padding: 7px 10px;
      list-style: none;
      font-size: 14px;
    }
    .causes li {
      display: flex;
      justify-content: space-between;
      gap: 10px;
    }
    .amounts {
      display: flex;
      gap: 8px;
      white-space: nowrap;
    }
    .level {
      padding: 5px min(6px, 1.2vw) 4px;
      white-space: nowrap;
    }
    .line {
      display: flex;
      align-items: center;
      gap: min(4px, 0.8vw);
      font-size: min(15px, 4vw);
      letter-spacing: -0.2px;
    }
    .level .change {
      margin-left: auto;
    }
    .level small {
      font-size: min(11px, 3vw);
      letter-spacing: -0.2px;
    }
  `,
})
export class ReportNumbers {
  private readonly game = inject(GameStore);
  private readonly preferences = inject(Preferences);

  readonly changes = input.required<TurnChanges>();

  protected readonly open = this.preferences.reportTile.asReadonly();

  protected readonly view = computed(() => {
    const changes = this.changes();
    const open = this.open();
    const language = this.preferences.language();
    const compact = new Intl.NumberFormat(language, { notation: 'compact' });
    const whole = new Intl.NumberFormat(language, { maximumFractionDigits: 0 });
    const toneOf = (value: number): Tone => (value === 0 ? 'muted' : value > 0 ? 'good' : 'war');
    /** People and coins are told whole, and levels to a tenth. */
    const moved = (value: number): Moved => {
      const by = Math.round(value);
      return { change: signed(by, language, { notation: 'compact' }), tone: toneOf(by) };
    };
    const causesOf = (tile: ReportTile): Cause[] => {
      const { causes }: Change<string> = changes[tile];
      return Object.entries(causes)
        .filter(([, value]) => Math.round(value) !== 0)
        .map(([cause, value]) => ({ key: wordsFor(tile, cause, value), ...moved(value) }));
    };
    /** What the last turn collected, and by how much that differs from the turn before. */
    const income = (): Cause[] => {
      const [last, before] = [1, 2].map((ago) => this.collected(ago));
      if (last === undefined) return [];
      return [
        before === undefined
          ? { key: 'treasury.income', amount: compact.format(last) }
          : {
              key: 'treasury.incomeChange',
              amount: compact.format(last),
              ...moved(last - before),
            },
      ];
    };
    return {
      tiles: REPORT_TILES.map((key) => {
        const { before, after } = changes[key];
        return {
          key,
          icon: ICONS[key].path,
          now: compact.format(Math.round(after)),
          ...moved(after - before),
        };
      }),
      causes: open && [...(open === 'treasury' ? income() : []), ...causesOf(open)],
      levels: LEVELS.map((key) => {
        const { before, after } = changes.levels[key];
        const by = tenths(after - before);
        return {
          key,
          icon: ICONS[key === 'training' ? 'army' : key].path,
          now: whole.format(after),
          change: signed(by, language),
          tone: toneOf(by),
        };
      }),
    };
  });

  protected toggle(tile: ReportTile): void {
    this.preferences.setReportTile(this.open() === tile ? undefined : tile);
  }

  /** What the player's country collected in the turn `ago` turns before the one being played. */
  private collected(ago: number): number | undefined {
    const now = this.game.state()?.turn ?? 0;
    const frame = this.game.history()?.frames.find(({ turn }) => turn === now - ago);
    return frame && budgetIn(frame)?.collected;
  }
}

/** The key of the words for `cause` of `tile`, which for some causes tell the way it went. */
function wordsFor(tile: ReportTile, cause: string, value: number): string {
  const twoWays =
    (tile === 'treasury' && cause === 'budget') || (tile === 'population' && cause === 'army');
  return `${tile}.${cause}${twoWays ? (value > 0 ? 'In' : 'Out') : ''}`;
}
