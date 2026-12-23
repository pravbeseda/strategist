import { Component, computed, inject } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { DARK_THEME, LIGHT_THEME } from '@strategist/map-render';

import { influenceColour } from './influence';
import { Preferences } from './preferences';

/** What the colours and the outlines of the influence map mean. */
@Component({
  selector: 'app-influence-legend',
  imports: [TranslocoPipe],
  template: `
    <p>{{ 'influence.legend' | transloco }}</p>
    <div class="ramp" [style.background]="ramp"></div>
    <div class="scale" aria-hidden="true"><span>0</span><span>50</span><span>100</span></div>
    <p class="best">
      <span class="outline" [style.border-color]="outline()" aria-hidden="true"></span
      >{{ 'influence.best' | transloco }}
    </p>
  `,
  styles: `
    :host {
      display: block;
      box-sizing: border-box;
      width: 236px;
      padding: 8px 12px;
      border-radius: 10px;
      background: var(--surface);
      border: 1px solid var(--border);
      box-shadow: var(--shadow);
      color: var(--text);
      font-size: 13px;
    }
    p {
      margin: 0;
    }
    .ramp {
      height: 10px;
      margin-top: 5px;
      border-radius: 5px;
    }
    .scale {
      display: flex;
      justify-content: space-between;
      color: var(--muted);
      font-size: 11px;
    }
    .best {
      display: flex;
      align-items: center;
      gap: 6px;
      margin-top: 3px;
    }
    .outline {
      flex: none;
      box-sizing: border-box;
      width: 18px;
      height: 12px;
      border: 2.5px solid;
      border-radius: 3px;
    }
  `,
})
export class InfluenceLegend {
  private readonly preferences = inject(Preferences);
  protected readonly ramp = `linear-gradient(90deg, ${influenceColour(0)}, ${influenceColour(100)})`;
  protected readonly outline = computed(
    () => (this.preferences.theme() === 'dark' ? DARK_THEME : LIGHT_THEME).outline,
  );
}
