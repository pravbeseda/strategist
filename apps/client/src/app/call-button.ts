import { Component, computed, inject, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { callPause, enemyToCallAgainst, helpChance } from '@strategist/core';
import type { CountryId } from '@strategist/core';

import { GameStore } from './game';
import { Preferences } from './preferences';
import { WorldStore } from './world';

/**
 * The button that calls `country` to the player's help, with the enemy and the chance that it comes, or
 * the turns to wait after a refusal or in a truce, or takes the call back before it is answered;
 * nothing while it may not be called.
 */
@Component({
  selector: 'app-call-button',
  imports: [TranslocoPipe],
  template: `
    @if (call(); as call) {
      @if (call.asked) {
        <button type="button" (click)="game.withdrawCall(country())">
          {{ 'call.withdraw' | transloco }}
          <small>{{ 'treaty.awaited' | transloco }}</small>
        </button>
      } @else {
        <button
          type="button"
          [disabled]="call.hopeless || call.paused"
          (click)="game.callForHelp({ country: country(), enemy: call.enemy })"
        >
          {{ 'call.ask' | transloco }}
          <small>{{ (call.paused ? 'call.paused' : 'call.against') | transloco: call }}</small>
        </button>
      }
    }
  `,
  styleUrl: './action.css',
  styles: `
    :host {
      display: block;
    }
    /* Takes no room beside other buttons while there is nobody to call against. */
    :host(:empty) {
      display: none;
    }
    button {
      padding: 3px 8px;
      font-size: min(15px, 4.2vw);
      line-height: 1.2;
    }
    small {
      display: block;
      color: var(--muted);
      font-size: min(12px, 3.4vw);
      font-weight: 500;
    }
    button:disabled {
      opacity: 0.5;
      cursor: default;
    }
  `,
})
export class CallButton {
  private readonly world = inject(WorldStore);
  private readonly preferences = inject(Preferences);
  protected readonly game = inject(GameStore);

  readonly country = input.required<CountryId>();

  protected readonly call = computed(() => {
    const state = this.game.state();
    const world = this.world.loaded()?.world;
    const country = this.country();
    if (!state || !world) return undefined;
    const asked = state.asked.find((other) => other.country === country);
    const enemy = asked?.enemy ?? enemyToCallAgainst(state, world, country);
    if (enemy === undefined) return undefined;
    const language = this.preferences.language();
    const chance = helpChance(state, world, country, state.country, enemy);
    const pause = callPause(state, country, state.country, enemy);
    return {
      asked: asked !== undefined,
      enemy,
      name: world.countries.get(enemy)?.names[language] ?? enemy,
      chance: new Intl.NumberFormat(language, { style: 'percent' }).format(chance),
      hopeless: chance === 0,
      paused: pause > 0,
      turns: new Intl.NumberFormat(language).format(pause),
    };
  });
}
