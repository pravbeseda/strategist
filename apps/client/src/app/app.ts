import { DOCUMENT, Component, computed, effect, inject, signal } from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';

import { CountryPicker } from './country-picker';
import { FallenDialog } from './fallen-dialog';
import { GameStore } from './game';
import { GameMenu } from './game-menu';
import { MapHost } from './map-host';
import { MoveDialog } from './move-dialog';
import { Preferences } from './preferences';
import { RegionPanel } from './region-panel';
import { SettingsBar } from './settings-bar';
import { TurnBar } from './turn-bar';
import { TurnReport } from './turn-report';
import { WorldStore } from './world';

@Component({
  selector: 'app-root',
  imports: [
    CountryPicker,
    FallenDialog,
    GameMenu,
    MapHost,
    MoveDialog,
    RegionPanel,
    SettingsBar,
    TranslocoPipe,
    TurnBar,
    TurnReport,
  ],
  template: `
    <app-map-host (failed)="mapFailed.set(true)" />
    <app-game-menu class="menu" />
    <app-settings-bar class="settings" />
    <app-move-dialog />
    <app-fallen-dialog />
    <app-turn-report class="report" [battles]="game.report()" (closed)="game.closeReport()" />
    <div class="bottom">
      @if (status(); as status) {
        <p class="status" role="status">{{ status | transloco }}</p>
      } @else if (game.choosing()) {
        <app-country-picker class="panel" />
      } @else {
        <app-region-panel class="panel" />
        <app-turn-bar class="turn" />
      }
    </div>
  `,
  styles: `
    :host {
      position: fixed;
      inset: 0;
    }
    /* Over the turn report, so that its open items stay within reach. */
    .menu {
      position: absolute;
      z-index: 1;
      top: max(12px, env(safe-area-inset-top));
      left: max(12px, env(safe-area-inset-left));
    }
    .settings {
      position: absolute;
      top: max(12px, env(safe-area-inset-top));
      right: max(12px, env(safe-area-inset-right));
    }
    /* Below the menu and the settings buttons, so that it covers neither on a narrow screen. */
    .report {
      position: absolute;
      top: calc(max(12px, env(safe-area-inset-top)) + 52px);
      left: 0;
      right: 0;
      width: min(360px, calc(100% - 24px));
      margin: 0 auto;
    }
    /* Lets drags through to the map between the panels. */
    .bottom {
      position: absolute;
      left: max(12px, env(safe-area-inset-left));
      right: max(12px, env(safe-area-inset-right));
      bottom: max(12px, env(safe-area-inset-bottom));
      display: flex;
      flex-wrap: wrap;
      align-items: flex-end;
      gap: 8px;
      pointer-events: none;
    }
    /* On a narrow screen the region panel moves up a row rather than squeezing its words. */
    .bottom > * {
      pointer-events: auto;
      max-width: 100%;
    }
    .turn {
      flex: none;
      margin-left: auto;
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
  private readonly world = inject(WorldStore);
  protected readonly game = inject(GameStore);
  protected readonly mapFailed = signal(false);
  /** The translation key of the message shown instead of the region panel, if any. */
  protected readonly status = computed(() => {
    if (this.world.failed()) return 'app.loadFailed';
    if (this.mapFailed()) return 'app.mapUnavailable';
    return this.world.loaded() ? undefined : 'app.loading';
  });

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
