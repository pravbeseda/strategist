import { Component, ElementRef, computed, inject, signal } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { ANNUAL_GROWTH, countryTotals, growthPerTurn } from '@strategist/core';

import { GameStore } from './game';
import { GameMenu } from './game-menu';
import { ICONS } from './icons';
import { Preferences } from './preferences';
import { WorldStore } from './world';

type Stat = 'population' | 'army';

const STATS: readonly Stat[] = ['population', 'army'];

/**
 * The bar at the top of the screen: the menu behind the player's country and, during a game, the
 * country's numbers in compact notation, each opening a card of its details.
 */
@Component({
  selector: 'app-country-bar',
  imports: [GameMenu, TranslocoPipe],
  template: `
    <div class="bar">
      <app-game-menu />
      @for (stat of stats(); track stat.key) {
        <button
          type="button"
          class="stat"
          [attr.data-stat]="stat.key"
          [attr.aria-label]="
            'country.stat'
              | transloco: { name: ('country.' + stat.key | transloco), value: stat.whole }
          "
          [attr.aria-expanded]="shown() === stat.key"
          aria-controls="country-details"
          (click)="toggle(stat.key)"
        >
          <svg class="icon" viewBox="0 0 512 512" aria-hidden="true">
            <path [attr.d]="stat.icon" />
          </svg>
          {{ stat.compact }}
        </button>
      }
    </div>
    @if (details(); as details) {
      <section id="country-details" class="details" aria-labelledby="country-details-title">
        <div class="head">
          <h2 id="country-details-title">
            <svg class="icon" viewBox="0 0 512 512" aria-hidden="true">
              <path [attr.d]="details.icon" />
            </svg>
            {{ 'country.' + details.key | transloco }}
          </h2>
          <span class="total">{{ details.whole }}</span>
          <button
            type="button"
            class="close"
            [attr.aria-label]="'country.close' | transloco"
            (click)="shown.set(undefined)"
          >
            ✕
          </button>
        </div>
        <table>
          <tbody>
            @if (details.growth; as growth) {
              <tr class="growth">
                <td>
                  {{ 'country.growth' | transloco }}
                  <span class="note">{{
                    'country.growthRate' | transloco: { rate: growth.rate }
                  }}</span>
                </td>
                <td class="number">{{ growth.people }}</td>
              </tr>
            }
            <tr class="section">
              <th colspan="2" scope="colgroup">{{ 'country.byRegion' | transloco }}</th>
            </tr>
            @for (region of details.regions; track region.id) {
              <tr class="region">
                <td>{{ region.name }}</td>
                <td class="number">{{ region.value }}</td>
              </tr>
            }
          </tbody>
        </table>
      </section>
    }
  `,
  styles: `
    :host {
      display: block;
    }
    .bar {
      position: relative;
      display: flex;
      border-radius: 10px;
      background: var(--surface);
      border: 1px solid var(--border);
      box-shadow: var(--shadow);
      color: var(--text);
    }
    .stat {
      display: flex;
      align-items: center;
      gap: 6px;
      min-height: 40px;
      padding: 0 12px;
      border: 0;
      border-left: 1px solid var(--border);
      background: transparent;
      color: inherit;
      font: inherit;
      font-weight: 600;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
      cursor: pointer;
    }
    .stat:last-child {
      border-radius: 0 9px 9px 0;
    }
    .stat[aria-expanded='true'] {
      background: var(--accent);
      color: var(--on-accent);
    }
    .stat:focus-visible {
      outline: 2px solid var(--accent);
      outline-offset: -2px;
    }
    .icon {
      flex: none;
      width: 18px;
      height: 18px;
      fill: currentColor;
    }
    .details {
      position: absolute;
      top: calc(100% + 8px);
      left: 0;
      box-sizing: border-box;
      width: min(
        340px,
        calc(100vw - max(12px, env(safe-area-inset-left)) - max(12px, env(safe-area-inset-right)))
      );
      max-height: 60vh;
      overflow-y: auto;
      padding: 8px 8px 10px 14px;
      border-radius: 10px;
      background: var(--surface);
      border: 1px solid var(--border);
      box-shadow: var(--shadow);
      color: var(--text);
    }
    .head {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    h2 {
      display: flex;
      align-items: center;
      gap: 6px;
      margin: 0;
      font-size: 15px;
    }
    .total {
      margin-left: auto;
      font-weight: 600;
      font-variant-numeric: tabular-nums;
    }
    .close {
      min-width: 32px;
      min-height: 32px;
      border-radius: 8px;
      border: 1px solid var(--border);
      background: transparent;
      color: var(--text);
      font: inherit;
      line-height: 1;
      cursor: pointer;
    }
    .close:focus-visible {
      outline: 2px solid var(--accent);
      outline-offset: 2px;
    }
    table {
      width: calc(100% - 6px);
      margin-top: 4px;
      border-collapse: collapse;
      font-variant-numeric: tabular-nums;
    }
    td,
    th {
      padding: 2px 0;
      vertical-align: top;
    }
    .number {
      padding-left: 12px;
      text-align: right;
      white-space: nowrap;
    }
    .note {
      display: block;
      color: var(--muted);
      font-size: 13px;
    }
    .section th {
      padding-top: 8px;
      text-align: left;
      font-weight: normal;
      font-size: 13px;
      color: var(--muted);
    }
  `,
  host: {
    '(document:keydown.escape)': 'shown.set(undefined)',
    '(document:click)': 'closeOnOutsideClick($event)',
  },
})
export class CountryBar {
  private readonly world = inject(WorldStore);
  private readonly game = inject(GameStore);
  private readonly preferences = inject(Preferences);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  protected readonly shown = signal<Stat | undefined>(undefined);

  protected readonly stats = computed(() => {
    const state = this.game.state();
    if (!state) return [];
    const language = this.preferences.language();
    const totals = countryTotals(state, state.country);
    const compact = new Intl.NumberFormat(language, { notation: 'compact' });
    const whole = new Intl.NumberFormat(language);
    return STATS.map((key) => ({
      key,
      icon: ICONS[key].path,
      count: totals[key],
      compact: compact.format(totals[key]),
      whole: whole.format(Math.round(totals[key])),
    }));
  });

  protected readonly details = computed(() => {
    const shown = this.shown();
    const stat = this.stats().find(({ key }) => key === shown);
    const state = this.game.state();
    const loaded = this.world.loaded();
    if (!stat || !state || !loaded) return undefined;
    const language = this.preferences.language();
    const whole = new Intl.NumberFormat(language);
    const counts = state[stat.key];
    const regions = Object.entries(state.ownership)
      .filter(([, owner]) => owner === state.country)
      .map(([id]) => ({
        id,
        name: loaded.world.regions.get(id)?.names[language] ?? id,
        count: counts[id] ?? 0,
      }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, language));
    return {
      ...stat,
      growth:
        stat.key === 'population'
          ? {
              people: new Intl.NumberFormat(language, { signDisplay: 'always' }).format(
                Math.round(growthPerTurn(stat.count)),
              ),
              rate: new Intl.NumberFormat(language, {
                style: 'percent',
                maximumFractionDigits: 1,
              }).format(ANNUAL_GROWTH),
            }
          : undefined,
      regions: regions.map(({ id, name, count }) => ({
        id,
        name,
        value: whole.format(Math.round(count)),
      })),
    };
  });

  protected toggle(stat: Stat): void {
    this.shown.update((shown) => (shown === stat ? undefined : stat));
  }

  /** Closes the card on a click anywhere but on the numbers and the card, the menu included. */
  protected closeOnOutsideClick(event: MouseEvent): void {
    const target = event.target;
    const onBar =
      target instanceof Element &&
      this.host.contains(target) &&
      target.closest('.stat, .details') !== null;
    if (!onBar) this.shown.set(undefined);
  }
}
