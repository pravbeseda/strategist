import { DOCUMENT, Component, effect, inject } from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';

import { MapHost } from './map-host';
import { Preferences } from './preferences';
import { RegionPanel } from './region-panel';
import { SettingsBar } from './settings-bar';
import { WorldStore } from './world';

@Component({
  selector: 'app-root',
  imports: [MapHost, RegionPanel, SettingsBar, TranslocoPipe],
  template: `
    <app-map-host />
    <app-settings-bar class="settings" />
    @if (world.loaded()) {
      <app-region-panel class="panel" />
    } @else {
      <p class="status" role="status">
        {{ (world.failed() ? 'app.loadFailed' : 'app.loading') | transloco }}
      </p>
    }
  `,
  styles: `
    :host {
      position: fixed;
      inset: 0;
    }
    .settings {
      position: absolute;
      top: max(12px, env(safe-area-inset-top));
      right: max(12px, env(safe-area-inset-right));
    }
    .panel,
    .status {
      position: absolute;
      left: max(12px, env(safe-area-inset-left));
      bottom: max(12px, env(safe-area-inset-bottom));
      max-width: calc(100% - 24px);
    }
    .status {
      margin: 0;
      padding: 10px 14px;
      border-radius: 10px;
      background: var(--surface);
      color: var(--text);
    }
  `,
})
export class App {
  protected readonly world = inject(WorldStore);

  constructor() {
    const preferences = inject(Preferences);
    const transloco = inject(TranslocoService);
    const root = inject(DOCUMENT).documentElement;

    effect(() => {
      transloco.setActiveLang(preferences.language());
      root.lang = preferences.language();
    });
    effect(() => {
      root.dataset['theme'] = preferences.theme();
    });

    void this.world.load();
  }
}
