import { Component, computed, inject, input, output } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

import { GameStore } from './game';
import type { Report } from './game';
import { Preferences } from './preferences';
import { WorldStore } from './world';

/**
 * What the turn just ended tells the player, over the map: the battles they fought, one line each,
 * then how many of their soldiers deserted unpaid.
 */
@Component({
  selector: 'app-turn-report',
  imports: [TranslocoPipe],
  template: `
    <div class="card">
      <div class="head">
        <h2>{{ 'report.title' | transloco }}</h2>
        <button
          type="button"
          class="close"
          [attr.aria-label]="'report.close' | transloco"
          (click)="closed.emit()"
        >
          ✕
        </button>
      </div>
      <ul>
        @for (line of lines(); track $index) {
          <li>{{ line.key | transloco: line.params }}</li>
        }
      </ul>
    </div>
  `,
  styleUrl: './card.css',
  styles: `
    :host {
      display: block;
    }
    :host([hidden]) {
      display: none;
    }
    .head {
      justify-content: space-between;
    }
    ul {
      margin: 4px 6px 0 0;
      padding: 0;
      list-style: none;
      font-variant-numeric: tabular-nums;
    }
    li + li {
      margin-top: 2px;
    }
  `,
  host: {
    role: 'status',
    '[hidden]': '!report()',
    // Only while the card holds the focus: an Escape meant for a dialog or the menu leaves it open.
    '(keydown.escape)': 'closed.emit()',
  },
})
export class TurnReport {
  private readonly world = inject(WorldStore);
  private readonly game = inject(GameStore);
  private readonly preferences = inject(Preferences);

  readonly report = input.required<Report | undefined>();
  readonly closed = output();

  /** Each battle, then the deserters, as a translation key and its values, from the player's side. */
  protected readonly lines = computed(() => {
    const report = this.report();
    if (!report) return [];
    const world = this.world.loaded()?.world;
    const player = this.game.state()?.country;
    const language = this.preferences.language();
    const grouped = new Intl.NumberFormat(language);
    const battles = report.battles.map((battle) => {
      const region = world?.regions.get(battle.region)?.names[language] ?? battle.region;
      if (battle.attacker === player) {
        return battle.captured
          ? {
              key: 'report.captured',
              params: { region, soldiers: grouped.format(battle.attackers - battle.defenders) },
            }
          : { key: 'report.repelled', params: { region } };
      }
      const country = world?.countries.get(battle.attacker)?.names[language] ?? battle.attacker;
      return { key: battle.captured ? 'report.lost' : 'report.held', params: { region, country } };
    });
    return report.deserters > 0
      ? [
          ...battles,
          { key: 'report.deserted', params: { soldiers: grouped.format(report.deserters) } },
        ]
      : battles;
  });
}
