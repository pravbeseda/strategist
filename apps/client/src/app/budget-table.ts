import { Component, computed, inject, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

import { SOURCES, SPENDING } from './budget-figures';
import type { Band, BudgetTurn } from './budget-figures';
import { Preferences } from './preferences';

/** The keys of the names of the bands. */
const NAMES: Readonly<Record<Band, string>> = {
  taxes: 'country.taxes',
  trade: 'country.trade',
  training: 'country.training',
  upkeep: 'country.armyUpkeep',
  culture: 'country.culture',
  espionage: 'country.espionage',
  welfare: 'country.welfare',
  mission: 'country.mission',
  income: 'statistics.toTreasury',
};

/** A line of the table; without a band when no band of the chart stands for it. */
interface Row {
  readonly key: string;
  readonly name: string;
  readonly band?: Band;
  readonly share?: string;
  readonly coins: string;
}

/**
 * The budget of a turn in numbers, its lines from the top of the chart to its bottom, each by the
 * colour of its band, with its part of what came in. A line no turn of the chart has coins on is
 * left out, and so is what the sanctions withheld or the treasury paid on a turn without any.
 */
@Component({
  selector: 'app-budget-table',
  imports: [TranslocoPipe],
  template: `
    <table>
      @for (side of sides(); track side.name) {
        <tbody>
          <tr class="sum">
            <th colspan="2" scope="rowgroup">{{ side.name | transloco }}</th>
            <td>{{ side.sum }}</td>
          </tr>
          @for (row of side.rows; track row.key) {
            <tr [attr.data-line]="row.key" [class.aside]="!row.band">
              <th scope="row">
                <span
                  class="key"
                  [class.withheld]="row.key === 'withheld'"
                  [style.background]="row.band && 'var(--share-' + row.band + ')'"
                ></span>
                {{ row.name | transloco }}
              </th>
              <td>{{ row.share }}</td>
              <td class="coins">{{ row.coins }}</td>
            </tr>
          }
        </tbody>
      }
    </table>
  `,
  styles: `
    :host {
      display: block;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      /* The longest line fits a 320 px phone at 13 px. */
      font-size: min(14px, 4.1vw);
      font-variant-numeric: tabular-nums;
    }
    th,
    td {
      padding: 3px 0;
      text-align: right;
    }
    th {
      font-weight: 400;
      text-align: left;
    }
    td {
      padding-left: 8px;
      white-space: nowrap;
    }
    /* A name too long for a narrow phone goes on under itself, clear of its key. */
    [scope='row'] {
      padding-left: 18px;
    }
    .coins,
    .sum > * {
      font-weight: 600;
    }
    .sum > * {
      border-bottom: 1px solid var(--border);
    }
    tbody + tbody .sum > * {
      padding-top: 10px;
    }
    .aside {
      color: var(--muted);
    }
    .key {
      float: left;
      width: 12px;
      height: 12px;
      margin: 3px 0 0 -18px;
      border-radius: 3px;
    }
    .withheld {
      background: repeating-linear-gradient(45deg, var(--muted) 0 2px, transparent 2px 4px);
    }
  `,
})
export class BudgetTable {
  /** The turns of the chart, and the one told. */
  readonly turns = input.required<readonly BudgetTurn[]>();
  readonly turn = input.required<BudgetTurn>();
  /** How coins are written. */
  readonly format = input.required<(coins: number) => string>();
  private readonly preferences = inject(Preferences);

  protected readonly sides = computed(() => {
    const { coins, received, spent, withheld, fromTreasury } = this.turn();
    const format = this.format();
    const percent = new Intl.NumberFormat(this.preferences.language(), { style: 'percent' });
    const rows = (bands: readonly Band[]): Row[] =>
      bands
        .filter((band) => this.turns().some((turn) => turn.coins[band] > 0))
        .map((band) => ({
          key: band,
          name: NAMES[band],
          band,
          share: percent.format(received > 0 ? coins[band] / received : 0),
          coins: format(coins[band]),
        }));
    const aside = (key: 'withheld' | 'fromTreasury', value: number): Row[] =>
      value > 0 ? [{ key, name: `statistics.${key}`, coins: format(value) }] : [];
    return [
      {
        name: 'statistics.income',
        sum: format(received),
        rows: [...rows([...SOURCES].reverse()), ...aside('withheld', withheld)],
      },
      {
        name: 'statistics.spending',
        sum: format(spent),
        rows: [...rows(SPENDING), ...aside('fromTreasury', fromTreasury)],
      },
    ];
  });
}
