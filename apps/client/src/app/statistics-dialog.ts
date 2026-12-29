import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, ElementRef, inject, signal, viewChild } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  budget,
  frameOf,
  freeTreasury,
  isPublicStat,
  mustered,
  placeIn,
  RANKED_STATS,
  rankedValue,
  ranking,
  valueIn,
  withBudget,
} from '@strategist/core';
import type { CountryId, HistoryFrame, RankedStat } from '@strategist/core';

import { BudgetChart } from './budget-chart';
import { budgetTurn } from './budget-figures';
import { BudgetTable } from './budget-table';
import { CountryFlag } from './country-flag';
import { ClosesOutside } from './dialog';
import { GameStore } from './game';
import { ICONS } from './icons';
import { Preferences } from './preferences';
import { SidewaysScroll } from './sideways-scroll';
import { signed } from './signed';
import { StatisticsChart } from './statistics-chart';
import type { ChartLine } from './statistics-chart';
import { WorldStore } from './world';

/** A country the player has a line drawn for, in one of the chart's colours. */
interface Picked {
  readonly country: CountryId;
  readonly colour: string;
}

/** The colours of the lines beside the player's, as many as the chart draws. */
const COLOURS = ['var(--line-1)', 'var(--line-2)', 'var(--line-3)'];

/** The last turns the chart shows, or the whole game. */
const PERIODS = [
  { name: 'last100', turns: 100 },
  { name: 'last300', turns: 300 },
  { name: 'whole', turns: Infinity },
] as const;

/**
 * The statistics, opened from the country bar: a tab for the player's budget and one for each
 * indicator with the player's place. The budget's has a chart of what came in and where it went over
 * the period the player picks, the numbers of the turn under the pointer, or of the one being
 * played, and, while past turns are restored, how far that is. An indicator's has a chart of it over
 * that period, and the countries from the first place, with their values where the ranking gives them
 * and how their places moved over the period. A country pressed in the list has its line drawn beside
 * the player's, the leader at first.
 * All of it renders only while the window is open; its ✕, a press beside it or Esc closes it.
 */
@Component({
  selector: 'app-statistics-dialog',
  imports: [
    BudgetChart,
    BudgetTable,
    ClosesOutside,
    CountryFlag,
    NgTemplateOutlet,
    SidewaysScroll,
    StatisticsChart,
    TranslocoPipe,
  ],
  template: `
    <dialog #dialog appClosesOutside aria-labelledby="statistics-title" (close)="opened.set(false)">
      <div class="head">
        <h2 id="statistics-title">{{ 'statistics.title' | transloco }}</h2>
        <button
          type="button"
          class="close"
          autofocus
          [attr.aria-label]="'statistics.close' | transloco"
          (click)="dialog.close()"
        >
          ✕
        </button>
      </div>
      @if (tabs(); as tabs) {
        <div class="tabs" appSidewaysScroll>
          <button
            type="button"
            data-stat="budget"
            [attr.aria-pressed]="tab() === 'budget'"
            (click)="tab.set('budget')"
          >
            <svg viewBox="0 0 512 512" aria-hidden="true"><path [attr.d]="budgetIcon" /></svg>
            <span class="name">{{ 'statistics.budget' | transloco }}</span>
          </button>
          @for (choice of tabs; track choice.stat) {
            <button
              type="button"
              [attr.data-stat]="choice.stat"
              [attr.aria-pressed]="tab() === choice.stat"
              (click)="tab.set(choice.stat)"
            >
              <svg viewBox="0 0 512 512" aria-hidden="true"><path [attr.d]="choice.icon" /></svg>
              <span class="name">{{ 'country.' + choice.stat | transloco }}</span>
              <b>{{ choice.place ? ('statistics.nth' | transloco: choice) : '—' }}</b>
            </button>
          }
        </div>
      }
      @if (spending(); as shown) {
        @let turn = pointed() ?? shown.now;
        <div class="body">
          <div class="graph">
            <div class="caption">
              <b>{{ 'statistics.budget' | transloco }}</b>
              <span>{{ 'statistics.turn' | transloco: { turn: turn.turn } }}</span>
              <b class="own">{{ shown.format(turn.received) }}</b>
            </div>
            @let charted = shown.turns.length > 1;
            @if (restored(); as percent) {
              <p class="restoring" [class]="charted ? 'note' : 'none'">
                {{ 'statistics.restoring' | transloco: { percent } }}
              </p>
            } @else if (!charted) {
              <p class="none">{{ 'statistics.noChart' | transloco }}</p>
            }
            @if (charted) {
              <app-budget-chart [turns]="shown.turns" [format]="shown.format" />
            }
            <ng-container [ngTemplateOutlet]="periodChoice" />
          </div>
          <app-budget-table [turns]="shown.turns" [turn]="turn" [format]="shown.format" />
        </div>
      }
      @if (standings(); as shown) {
        @let name = 'country.' + shown.stat | transloco;
        <div class="body">
          <div class="graph">
            <div class="caption">
              <b>{{ name }}</b>
              @if (shown.place) {
                <span>{{ 'statistics.standing' | transloco: { place: shown.place } }}</span>
              }
              <ng-container [ngTemplateOutlet]="move" [ngTemplateOutletContext]="shown" />
              <b class="own">{{ shown.value }}</b>
            </div>
            @if (shown.frames.length > 1) {
              <app-statistics-chart
                [frames]="shown.frames"
                [stat]="shown.stat"
                [lines]="shown.lines"
                [format]="shown.format"
                [label]="'statistics.chart' | transloco: { name }"
              />
            } @else {
              <p class="none">{{ 'statistics.noChart' | transloco }}</p>
            }
            <ng-container [ngTemplateOutlet]="periodChoice" />
          </div>
          <div class="countries">
            <p class="note">
              {{ 'statistics.' + (shown.secret ? 'placesOnly' : 'choose') | transloco }}
            </p>
            <ol [attr.aria-label]="name">
              @for (row of shown.rows; track row.country) {
                <li>
                  @if (row.player) {
                    <div class="row player">
                      <ng-container
                        [ngTemplateOutlet]="cells"
                        [ngTemplateOutletContext]="{ row }"
                      />
                    </div>
                  } @else {
                    <button
                      type="button"
                      class="row"
                      [attr.data-country]="row.country"
                      [attr.aria-pressed]="row.colour !== undefined"
                      (click)="toggle(row.country)"
                    >
                      <ng-container
                        [ngTemplateOutlet]="cells"
                        [ngTemplateOutletContext]="{ row }"
                      />
                    </button>
                  }
                </li>
              }
            </ol>
          </div>
        </div>
      }
    </dialog>

    <ng-template #periodChoice>
      <div class="group" role="group" [attr.aria-label]="'statistics.period' | transloco">
        @for (choice of periods; track choice.name) {
          <button
            type="button"
            [attr.data-period]="choice.name"
            [attr.aria-pressed]="period() === choice"
            (click)="period.set(choice)"
          >
            {{ 'statistics.' + choice.name | transloco }}
          </button>
        }
      </div>
    </ng-template>

    <ng-template #cells let-row="row">
      <span class="key" [style.background]="row.colour"></span>
      <span class="place">{{ row.place }}</span>
      <app-country-flag [country]="row.country" />
      <span class="name">{{ row.name }}</span>
      <ng-container [ngTemplateOutlet]="move" [ngTemplateOutletContext]="row" />
      @if (row.value !== undefined) {
        <span class="value">{{ row.value }}</span>
      }
    </ng-template>

    <ng-template #move let-moved="moved">
      @if (moved > 0) {
        <span class="moved up">
          <span aria-hidden="true">▲{{ moved }}</span>
          <span class="unseen">{{ 'statistics.up' | transloco: { places: moved } }}</span>
        </span>
      } @else if (moved < 0) {
        <span class="moved down">
          <span aria-hidden="true">▼{{ -moved }}</span>
          <span class="unseen">{{ 'statistics.down' | transloco: { places: -moved } }}</span>
        </span>
      }
    </ng-template>
  `,
  styleUrls: ['./dialog.css', './unseen.css'],
  styles: `
    /* As large whichever indicator is shown; the list scrolls under the chart, or beside it. */
    dialog[open] {
      display: flex;
      flex-direction: column;
      width: 360px;
      height: min(660px, calc(100dvh - 32px));
      max-height: none;
      padding: 10px 14px 12px;
    }
    .head,
    .tabs,
    .caption,
    .group,
    .note {
      flex: none;
    }
    .head {
      margin-bottom: 8px;
    }
    .tabs {
      position: relative;
      display: flex;
      overflow-x: auto;
      overscroll-behavior-x: contain;
      scrollbar-width: none;
      border: 1px solid var(--border);
      border-radius: 8px;
    }
    .tabs.before {
      mask-image: linear-gradient(to right, transparent, #000 28px);
    }
    .tabs.after {
      mask-image: linear-gradient(to left, transparent, #000 28px);
    }
    .tabs.before.after {
      mask-image: linear-gradient(
        to right,
        transparent,
        #000 28px,
        #000 calc(100% - 28px),
        transparent
      );
    }
    /* Seven share the row; past that each keeps the width that leaves half of the next in sight. */
    .tabs button {
      flex: 1 0 calc(100% / 7.5);
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 2px;
      min-width: 0;
      padding: 6px 1px 5px;
      border: 0;
      border-radius: 0;
      font-size: 13px;
      line-height: 1.2;
      white-space: nowrap;
    }
    .tabs button + button {
      border-left: 1px solid var(--border);
    }
    .tabs button:focus-visible {
      outline-offset: -2px;
    }
    .tabs [aria-pressed='true'] {
      background: var(--accent);
      color: var(--on-accent);
    }
    .tabs svg {
      width: 18px;
      height: 18px;
      fill: currentColor;
    }
    /* On a narrow screen the caption names the open tab, and a screen reader is told them all. */
    .tabs .name {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
      font-size: 11.5px;
      font-weight: 400;
    }
    .body {
      flex: 1;
      display: flex;
      flex-direction: column;
      min-height: 0;
    }
    .graph {
      flex: none;
      display: flex;
      flex-direction: column;
    }
    .caption {
      display: flex;
      align-items: baseline;
      gap: 6px;
      margin: 8px 0 4px;
      /* The longest name fits a 320 px phone at 13 px. */
      font-size: min(15px, 4.1vw);
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }
    .caption .own {
      margin-left: auto;
    }
    app-statistics-chart,
    .none {
      height: 170px;
    }
    app-budget-chart {
      height: 186px;
    }
    .none {
      display: grid;
      place-items: center;
      margin: 0;
      text-align: center;
    }
    .group {
      align-self: flex-end;
      margin: 6px 0;
      border-radius: 8px;
    }
    .group button {
      min-height: 32px;
      padding: 0 10px;
      font-size: 13px;
    }
    .countries {
      flex: 1;
      display: flex;
      flex-direction: column;
      min-width: 0;
      min-height: 0;
    }
    app-budget-table {
      flex: 1;
      min-width: 0;
      min-height: 0;
      overflow-y: auto;
      overscroll-behavior: contain;
    }
    .note {
      margin: 0 0 4px;
      font-size: 12.5px;
    }
    ol {
      /* Holds the words only a screen reader is told, which would stretch the window otherwise. */
      position: relative;
      flex: 1;
      min-height: 0;
      margin: 0;
      padding: 0;
      overflow-y: auto;
      overscroll-behavior: contain;
      list-style: none;
    }
    .row {
      box-sizing: border-box;
      display: flex;
      align-items: baseline;
      gap: 6px;
      width: 100%;
      min-height: 32px;
      padding: 0 4px;
      border: 0;
      border-radius: 6px;
      font-weight: 400;
      font-variant-numeric: tabular-nums;
      line-height: 32px;
      text-align: left;
    }
    .row:focus-visible {
      outline-offset: -2px;
    }
    .row.player {
      background: var(--hover);
      font-weight: 600;
    }
    .row app-country-flag {
      align-self: center;
      width: 16px;
      height: 16px;
    }
    .key {
      flex: none;
      align-self: center;
      width: 4px;
      height: 18px;
      border-radius: 2px;
    }
    .place {
      flex: none;
      width: 2ch;
      color: var(--muted);
      text-align: right;
    }
    .row .name {
      flex: 1;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .value {
      flex: none;
      min-width: 62px;
      text-align: right;
      white-space: nowrap;
    }
    .moved {
      flex: none;
      font-size: 12.5px;
    }
    .up {
      color: var(--good);
    }
    .down {
      color: var(--war);
    }
    /* A wide screen, a phone on its side too: the list stands beside the chart. */
    @media (min-width: 720px) {
      dialog[open] {
        width: min(790px, calc(100vw - 32px));
        max-width: none;
        height: min(560px, calc(100dvh - 32px));
      }
      .body {
        flex-direction: row;
        gap: 18px;
      }
      .graph {
        flex: 1.7;
        min-width: 0;
      }
      app-statistics-chart,
      app-budget-chart,
      .none {
        flex: 1;
        height: auto;
        min-height: 0;
      }
      .group {
        margin-bottom: 0;
      }
      .note,
      app-budget-table {
        margin-top: 10px;
      }
    }
    @media (min-width: 820px) {
      .tabs .name {
        position: static;
        width: auto;
        height: auto;
        clip-path: none;
      }
    }
  `,
})
export class StatisticsDialog {
  private readonly game = inject(GameStore);
  private readonly world = inject(WorldStore);
  private readonly preferences = inject(Preferences);
  protected readonly periods = PERIODS;
  protected readonly opened = signal(false);
  protected readonly budgetIcon = ICONS.budget.path;
  /** The percent of the past turns restored, while they are: a text, since 0 counts too. */
  protected readonly restored = computed(() => this.game.restored()?.toString());
  protected readonly tab = signal<RankedStat | 'budget'>('budget');
  protected readonly period = signal<(typeof PERIODS)[number]>(PERIODS[2]);
  /** The countries whose lines the player has picked, the longest shown first; none picked yet. */
  private readonly picked = signal<readonly Picked[] | undefined>(undefined);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly budgetChart = viewChild(BudgetChart);
  /** The turn of the budget's chart under the pointer. */
  protected readonly pointed = computed(() => this.budgetChart()?.pointed());

  /** The game while the window is open, with the turn being played, as the player has changed it. */
  private readonly playing = computed(() => {
    const state = this.game.state();
    const world = this.world.loaded()?.world;
    const history = this.game.history();
    if (!this.opened() || !state || !world || !history) return undefined;
    const now = withBudget(frameOf(state), budget(mustered(state), world, state.country));
    const since = state.turn - this.period().turns;
    const frames = [...history.frames.slice(0, -1).filter(({ turn }) => turn >= since), now];
    return { state, world, now, frames };
  });

  protected readonly tabs = computed(() => {
    const playing = this.playing();
    if (!playing) return undefined;
    return RANKED_STATS.map((stat) => ({
      stat,
      icon: ICONS[stat].path,
      place: placeIn(playing.now, playing.state.country, stat),
    }));
  });

  /** What the budget's tab tells: the budgets the history has of the period, and the present one. */
  protected readonly spending = computed(() => {
    const playing = this.playing();
    if (!playing || this.tab() !== 'budget') return undefined;
    const turns = playing.frames.flatMap((frame) => budgetTurn(frame) ?? []);
    const now = turns.at(-1);
    if (!now) return undefined;
    const compact = new Intl.NumberFormat(this.preferences.language(), {
      notation: 'compact',
      maximumSignificantDigits: 3,
    });
    return { turns, now, format: (coins: number) => compact.format(coins) };
  });

  /** The countries by the indicator shown, from the first place. */
  private readonly ranked = computed(() => {
    const state = this.game.state();
    const tab = this.tab();
    return state && this.world.loaded() && tab !== 'budget' ? ranking(state, tab) : [];
  });

  /** The countries drawn beside the player: those picked, or the first of the others. */
  private readonly beside = computed((): readonly Picked[] => {
    const player = this.game.state()?.country;
    const others = this.ranked().flatMap(({ country }) => (country === player ? [] : [country]));
    const [colour] = COLOURS;
    const leader = others.slice(0, 1).map((country) => ({ country, colour: colour ?? '' }));
    // A country destroyed since has no row to put its line away from.
    return this.picked()?.filter(({ country }) => others.includes(country)) ?? leader;
  });

  /** What the tab of an indicator tells. */
  protected readonly standings = computed(() => {
    const playing = this.playing();
    const stat = this.tab();
    if (!playing || stat === 'budget') return undefined;
    const { state, world, now, frames } = playing;
    const player = state.country;
    const language = this.preferences.language();
    const compact = new Intl.NumberFormat(language, { notation: 'compact' });
    // A reputation is a small number below 0, told whole with its sign.
    const amount = (value: number) =>
      stat === 'reputation' ? signed(value, language) : compact.format(value);
    const name = (country: CountryId) => world.countries.get(country)?.names[language] ?? country;

    const moving = toldApart(frames, stat);
    const standing = (country: CountryId) => ({
      place: placeIn(now, country, stat),
      moved: placesUp(moving, country, stat),
    });
    const colours = new Map(this.beside().map(({ country, colour }) => [country, colour]));
    colours.set(player, 'var(--line-own)');
    const secret = !isPublicStat(stat);
    const line = (country: CountryId): ChartLine => ({
      country,
      name: name(country),
      colour: colours.get(country) ?? '',
    });
    return {
      ...standing(player),
      stat,
      // The treasury as the country bar tells it, less what is ordered.
      value: amount(stat === 'treasury' ? freeTreasury(state) : rankedValue(state, player, stat)),
      secret,
      frames,
      format: secret ? (place: number) => compact.format(place) : amount,
      lines: [player, ...this.beside().map(({ country }) => country)].map(line),
      rows: this.ranked().map(({ country, value }) => ({
        ...standing(country),
        country,
        name: name(country),
        value: value === undefined ? undefined : amount(value),
        colour: colours.get(country),
        player: country === player,
      })),
    };
  });

  /**
   * Draws the line of `country`, in place of the one shown the longest when there is no room for
   * another, or puts it away.
   */
  protected toggle(country: CountryId): void {
    const drawn = this.beside();
    if (drawn.some((line) => line.country === country)) {
      this.picked.set(drawn.filter((line) => line.country !== country));
      return;
    }
    const kept = drawn.length < COLOURS.length ? drawn : drawn.slice(1);
    const colour = COLOURS.find((free) => kept.every((line) => line.colour !== free)) ?? '';
    this.picked.set([...kept, { country, colour }]);
  }

  open(): void {
    this.opened.set(true);
    this.dialog().nativeElement.showModal();
  }
}

/**
 * The `frames` from the first that tells the countries apart by `stat`: while all are equal, as with
 * the culture a game starts without, nobody is in a place to move from.
 */
function toldApart(frames: readonly HistoryFrame[], stat: RankedStat): readonly HistoryFrame[] {
  const first = frames.findIndex((frame) => {
    const values = Object.keys(frame.countries).map((country) => valueIn(frame, country, stat));
    return new Set(values).size > 1;
  });
  return first < 0 ? [] : frames.slice(first);
}

/** The places `country` has gone up by `stat` since the first of `frames` it stood in. */
function placesUp(frames: readonly HistoryFrame[], country: CountryId, stat: RankedStat): number {
  const first = frames.find(({ countries }) => country in countries);
  const last = frames.at(-1);
  const before = first && placeIn(first, country, stat);
  const after = last && placeIn(last, country, stat);
  return before === undefined || after === undefined ? 0 : before - after;
}
