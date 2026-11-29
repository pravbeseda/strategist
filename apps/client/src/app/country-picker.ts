import { Component, computed, inject } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

import { CountryChoice } from './country-choice';
import { GameStore } from './game';
import { MoveStore } from './move';
import { Preferences } from './preferences';
import { SelectionStore } from './selection';
import { WorldStore } from './world';

/** Asks the player for a country to govern, chosen on the map or at random, and starts the game. */
@Component({
  selector: 'app-country-picker',
  imports: [TranslocoPipe],
  template: `
    <p class="hint">
      {{ (game.droppedSave() ? 'choose.saveDropped' : 'choose.hint') | transloco }}
    </p>
    @if (country(); as country) {
      <p class="country">
        <span class="swatch" [style.background]="country.colour"></span>{{ country.name }}
      </p>
    }
    <div class="actions">
      <button type="button" (click)="choice.pickRandom()">{{ 'choose.random' | transloco }}</button>
      <button type="button" class="play" [disabled]="!country()" (click)="play()">
        {{ 'choose.play' | transloco }}
      </button>
    </div>
  `,
  styles: `
    :host {
      display: block;
      padding: 10px 14px;
      border-radius: 10px;
      background: var(--surface);
      border: 1px solid var(--border);
      color: var(--text);
      box-shadow: var(--shadow);
    }
    p {
      margin: 0;
    }
    .hint {
      color: var(--muted);
    }
    .country {
      margin-top: 2px;
      font-weight: 600;
      font-size: 17px;
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .swatch {
      width: 10px;
      height: 10px;
      border-radius: 2px;
      border: 1px solid var(--border);
    }
    .actions {
      margin-top: 10px;
      display: flex;
      gap: 8px;
    }
    button {
      min-height: 40px;
      padding: 0 14px;
      border-radius: 8px;
      border: 1px solid var(--border);
      background: transparent;
      color: var(--text);
      font: inherit;
      font-weight: 600;
      white-space: nowrap;
      cursor: pointer;
    }
    .play {
      border-color: transparent;
      background: var(--accent);
      color: var(--on-accent);
    }
    button:disabled {
      opacity: 0.5;
      cursor: default;
    }
    button:focus-visible {
      outline: 2px solid var(--accent);
      outline-offset: 2px;
    }
  `,
  host: { 'aria-live': 'polite' },
})
export class CountryPicker {
  private readonly world = inject(WorldStore);
  private readonly preferences = inject(Preferences);
  protected readonly game = inject(GameStore);
  protected readonly choice = inject(CountryChoice);
  private readonly selection = inject(SelectionStore);
  private readonly move = inject(MoveStore);

  protected readonly country = computed(() => {
    const id = this.choice.country();
    const country = id === undefined ? undefined : this.world.loaded()?.world.countries.get(id);
    return country && { name: country.names[this.preferences.language()], colour: country.color };
  });

  protected play(): void {
    const country = this.choice.country();
    if (country === undefined) return;
    this.game.start(country);
    this.choice.clear();
    // The new game starts without the last game's selection or an order in the making.
    this.selection.pick(undefined);
    this.move.cancel();
  }
}
