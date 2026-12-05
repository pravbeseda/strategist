import { Component, computed, inject, input, output } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import type { CountryId } from '@strategist/core';

import { GameStore } from './game';
import type { Report } from './game';
import { Preferences } from './preferences';
import { WorldStore } from './world';

/** A line of the report: a translation key and its values, and a battle's line of both sides. */
interface Line {
  readonly key: string;
  readonly params: Readonly<Record<string, string>>;
  readonly sides?: Readonly<Record<'ours' | 'enemy' | 'survived', string>>;
}

/**
 * What the turn just ended tells the player, over the map: the wars declared on them, the battles
 * they fought, each with both sides and how many of the player's soldiers survived it, the
 * countries destroyed, then how many soldiers deserted unpaid.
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
          <li>
            {{ line.key | transloco: line.params }}
            @if (line.sides; as sides) {
              <span class="sides">{{ 'report.sides' | transloco: sides }}</span>
            }
          </li>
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
    .sides {
      display: block;
      color: var(--muted);
      font-size: 0.875em;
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

  /**
   * Each declaration of war, each battle from the player's side, each country destroyed, then the
   * deserters.
   */
  protected readonly lines = computed((): Line[] => {
    const report = this.report();
    if (!report) return [];
    const world = this.world.loaded()?.world;
    const player = this.game.state()?.country;
    const language = this.preferences.language();
    const grouped = new Intl.NumberFormat(language);
    const countryName = (country: CountryId) =>
      world?.countries.get(country)?.names[language] ?? country;
    const declarations = report.declarations.map((country) => ({
      key: 'report.declared',
      params: { country: countryName(country) },
    }));
    const battles = report.battles.map((battle) => {
      const region = world?.regions.get(battle.region)?.names[language] ?? battle.region;
      const attacked = battle.attacker === player;
      const sides = {
        ours: grouped.format(attacked ? battle.attackers : battle.defenders),
        enemy: grouped.format(attacked ? battle.defenders : battle.attackers),
        survived: grouped.format(attacked ? battle.attackersLeft : battle.defendersLeft),
      };
      if (attacked) {
        const key = battle.captured ? 'report.captured' : 'report.repelled';
        return { key, params: { region }, sides };
      }
      const key = battle.captured ? 'report.lost' : 'report.held';
      return { key, params: { region, country: countryName(battle.attacker) }, sides };
    });
    const destroyed = report.destroyed.map((country) => ({
      key: 'report.destroyed',
      params: { country: countryName(country) },
    }));
    const deserters =
      report.deserters > 0
        ? [{ key: 'report.deserted', params: { soldiers: grouped.format(report.deserters) } }]
        : [];
    return [...declarations, ...battles, ...destroyed, ...deserters];
  });
}
