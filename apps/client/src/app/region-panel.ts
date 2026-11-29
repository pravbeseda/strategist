import { Component, computed, inject } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

import { GameStore } from './game';
import { Preferences } from './preferences';
import { SelectionStore } from './selection';
import { WorldStore } from './world';

/** The selected region and its country, in the player's language. */
@Component({
  selector: 'app-region-panel',
  imports: [TranslocoPipe],
  template: `
    @if (details(); as details) {
      <p class="region">{{ details.region }}</p>
      <p class="country">
        <span class="swatch" [style.background]="details.colour"></span>{{ details.country }}
      </p>
      @if (details.population; as people) {
        <p class="population">{{ 'panel.population' | transloco: { people } }}</p>
      }
      @if (details.army; as soldiers) {
        <p class="army">{{ 'panel.army' | transloco: { soldiers } }}</p>
      }
    } @else if (!selection.picked()) {
      <p class="hint">
        {{ (game.droppedSave() ? 'panel.saveDropped' : 'panel.hint') | transloco }}
      </p>
    }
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
    :host([hidden]) {
      display: none;
    }
    p {
      margin: 0;
    }
    .region {
      font-weight: 600;
      font-size: 17px;
    }
    .country {
      margin-top: 2px;
      color: var(--muted);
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
    .population,
    .army {
      margin-top: 2px;
      font-variant-numeric: tabular-nums;
    }
    .hint {
      color: var(--muted);
    }
  `,
  host: { 'aria-live': 'polite', '[hidden]': '!details() && selection.picked()' },
})
export class RegionPanel {
  private readonly world = inject(WorldStore);
  protected readonly selection = inject(SelectionStore);
  private readonly preferences = inject(Preferences);
  protected readonly game = inject(GameStore);

  protected readonly details = computed(() => {
    const loaded = this.world.loaded();
    const id = this.selection.selected();
    if (!loaded || id === undefined) return undefined;
    const region = loaded.world.regions.get(id);
    const owner = loaded.world.ownership.get(id);
    const country = owner === undefined ? undefined : loaded.world.countries.get(owner);
    if (!region || !country) return undefined;
    const language = this.preferences.language();
    const grouped = (count: number | undefined) =>
      count === undefined ? undefined : new Intl.NumberFormat(language).format(Math.round(count));
    return {
      region: region.names[language],
      country: country.names[language],
      colour: country.color,
      population: grouped(this.game.state()?.population[id]),
      army: grouped(loaded.world.army.get(id)),
    };
  });
}
