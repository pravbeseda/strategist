import { Component, computed, ElementRef, inject, signal, viewChild } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { RANKED_STATS, ranking } from '@strategist/core';
import type { RankedStat } from '@strategist/core';

import { CountryFlag } from './country-flag';
import { GameStore } from './game';
import { ICONS } from './icons';
import { Preferences } from './preferences';
import { WorldStore } from './world';

/**
 * The statistics, opened from the country bar: the countries ranked by the indicator the player
 * picks, with their values where the core gives them, the player's row marked; the list renders
 * only while the dialog is open. Esc closes it.
 */
@Component({
  selector: 'app-statistics-dialog',
  imports: [CountryFlag, TranslocoPipe],
  template: `
    <dialog #dialog aria-labelledby="statistics-title" (close)="opened.set(false)">
      <h2 id="statistics-title">{{ 'statistics.title' | transloco }}</h2>
      @if (opened()) {
        <div class="group" role="group" [attr.aria-label]="'statistics.indicator' | transloco">
          @for (stat of stats; track stat.key) {
            <button
              type="button"
              [attr.data-stat]="stat.key"
              [attr.aria-pressed]="shown() === stat.key"
              (click)="shown.set(stat.key)"
            >
              <svg class="icon" viewBox="0 0 512 512" aria-hidden="true">
                <path [attr.d]="stat.icon" />
              </svg>
              {{ 'country.' + stat.key | transloco }}
            </button>
          }
        </div>
        <div class="list">
          <table [attr.aria-label]="'country.' + shown() | transloco">
            <thead>
              <tr>
                <th scope="col">
                  <span class="unseen">{{ 'statistics.place' | transloco }}</span>
                </th>
                <th scope="col">
                  <span class="unseen">{{ 'statistics.country' | transloco }}</span>
                </th>
                @if (valued()) {
                  <th scope="col">
                    <span class="unseen">{{ 'country.' + shown() | transloco }}</span>
                  </th>
                }
              </tr>
            </thead>
            <tbody>
              @for (row of rows(); track row.country) {
                <tr [class.player]="row.player">
                  <td class="place">{{ row.place }}</td>
                  <td>
                    <span class="country">
                      <app-country-flag class="flag" [country]="row.country" />{{ row.name }}
                    </span>
                  </td>
                  @if (row.value !== undefined) {
                    <td class="value">{{ row.value }}</td>
                  }
                </tr>
              }
            </tbody>
          </table>
        </div>
      }
      <div class="actions">
        <button type="button" autofocus (click)="dialog.close()">
          {{ 'statistics.close' | transloco }}
        </button>
      </div>
    </dialog>
  `,
  styleUrl: './dialog.css',
  styles: `
    /* As wide as the screen lets, whichever indicator is shown; the list scrolls under the switcher. */
    dialog[open] {
      display: flex;
      flex-direction: column;
      width: 360px;
      max-height: calc(100dvh - 32px);
    }
    dialog h2 {
      margin-bottom: 12px;
    }
    .group {
      flex: none;
    }
    /* The icon above the name, so that three indicators fit a 320 px screen. */
    .group button {
      flex: 1;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 2px;
      padding: 4px 2px;
      font-size: 13px;
    }
    .group button + button {
      border-left: 1px solid var(--border);
    }
    .icon {
      width: 18px;
      height: 18px;
      fill: currentColor;
    }
    .list {
      min-height: 0;
      margin-top: 8px;
      overflow-y: auto;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      font-variant-numeric: tabular-nums;
    }
    td {
      padding: 4px;
    }
    /* The columns' names are read out, not shown: the switcher and the rows speak for them. */
    th {
      padding: 0;
    }
    .unseen {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }
    .place {
      width: 2ch;
      text-align: right;
      color: var(--muted);
    }
    .country {
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .flag {
      width: 16px;
      height: 16px;
    }
    .value {
      text-align: right;
      white-space: nowrap;
    }
    .player td {
      background: var(--hover);
      font-weight: 600;
    }
    .actions {
      flex: none;
      margin-top: 16px;
    }
  `,
})
export class StatisticsDialog {
  private readonly game = inject(GameStore);
  private readonly world = inject(WorldStore);
  private readonly preferences = inject(Preferences);
  protected readonly opened = signal(false);
  protected readonly shown = signal<RankedStat>('treasury');
  protected readonly stats = RANKED_STATS.map((key) => ({ key, icon: ICONS[key].path }));
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  protected readonly rows = computed(() => {
    const state = this.game.state();
    const loaded = this.world.loaded();
    if (!state || !loaded) return [];
    const language = this.preferences.language();
    const compact = new Intl.NumberFormat(language, { notation: 'compact' });
    return ranking(state, this.shown()).map(({ country, value }, index) => ({
      country,
      place: index + 1,
      name: loaded.world.countries.get(country)?.names[language] ?? country,
      value: value === undefined ? undefined : compact.format(value),
      player: country === state.country,
    }));
  });

  /** Whether the ranking shown gives values: the population does, the treasury and the army do not. */
  protected readonly valued = computed(() => this.rows().some((row) => row.value !== undefined));

  open(): void {
    this.opened.set(true);
    this.dialog().nativeElement.showModal();
  }
}
