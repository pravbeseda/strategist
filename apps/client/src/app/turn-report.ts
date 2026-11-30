import { Component, computed, inject, input, output } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import type { Battle } from '@strategist/core';

import { GameStore } from './game';
import { Preferences } from './preferences';
import { WorldStore } from './world';

/** The battles the player fought in the turn just ended, one line each, over the map. */
@Component({
  selector: 'app-turn-report',
  imports: [TranslocoPipe],
  template: `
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
  `,
  styles: `
    :host {
      display: block;
      box-sizing: border-box;
      padding: 8px 8px 10px 14px;
      border-radius: 10px;
      background: var(--surface);
      border: 1px solid var(--border);
      color: var(--text);
      box-shadow: var(--shadow);
    }
    :host([hidden]) {
      display: none;
    }
    .head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    h2 {
      margin: 0;
      font-size: 15px;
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
  `,
  host: {
    role: 'status',
    '[hidden]': '!battles().length',
    // Only while the card holds the focus: an Escape meant for a dialog or the menu leaves it open.
    '(keydown.escape)': 'closed.emit()',
  },
})
export class TurnReport {
  private readonly world = inject(WorldStore);
  private readonly game = inject(GameStore);
  private readonly preferences = inject(Preferences);

  readonly battles = input.required<readonly Battle[]>();
  readonly closed = output();

  /** Each battle as a translation key and its values, told from the player's side. */
  protected readonly lines = computed(() => {
    const world = this.world.loaded()?.world;
    const player = this.game.state()?.country;
    const language = this.preferences.language();
    const grouped = new Intl.NumberFormat(language);
    return this.battles().map((battle) => {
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
  });
}
