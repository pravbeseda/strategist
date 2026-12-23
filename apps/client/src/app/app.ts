import { DOCUMENT, Component, computed, effect, inject, signal } from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';

import { CountryBar } from './country-bar';
import { CountryPicker } from './country-picker';
import { GameStore } from './game';
import { GameOverDialog } from './game-over-dialog';
import { InfluenceStore } from './influence';
import { InfluenceLegend } from './influence-legend';
import { MapHost } from './map-host';
import { MoveDialog } from './move-dialog';
import { Preferences } from './preferences';
import { RecruitDialog } from './recruit-dialog';
import { RegionPanel } from './region-panel';
import { SelectionStore } from './selection';
import { TurnBar } from './turn-bar';
import { TurnReport } from './turn-report';
import { WorldStore } from './world';

@Component({
  selector: 'app-root',
  imports: [
    CountryBar,
    CountryPicker,
    GameOverDialog,
    InfluenceLegend,
    MapHost,
    MoveDialog,
    RecruitDialog,
    RegionPanel,
    TranslocoPipe,
    TurnBar,
    TurnReport,
  ],
  template: `
    <app-map-host (failed)="mapFailed.set(true)" />
    <app-country-bar class="country-bar" />
    <app-move-dialog />
    <app-recruit-dialog />
    <app-game-over-dialog />
    <div class="panels">
      <app-turn-report class="report" [report]="game.report()" (closed)="game.closeReport()" />
      <div class="bottom">
        @if (status(); as status) {
          <p class="status" role="status">{{ status | transloco }}</p>
        } @else if (game.choosing()) {
          <app-country-picker class="panel" />
        } @else {
          <app-region-panel class="panel" />
          <div class="turn" [class.beside]="selection.selected() !== undefined">
            @if (influence.shown()) {
              <app-influence-legend class="legend" />
            }
            <app-turn-bar />
          </div>
        }
      </div>
    </div>
  `,
  styles: `
    :host {
      position: fixed;
      inset: 0;
    }
    /* Over the turn report, so that the open menu and cards stay within reach. */
    .country-bar {
      position: absolute;
      z-index: 1;
      top: max(12px, env(safe-area-inset-top));
      left: max(12px, env(safe-area-inset-left));
    }
    /* Below the country bar, so that the report does not cover it on a narrow screen; lets drags
       through to the map between the panels. Bottom panels taller than the column rise over its
       top rather than leave the screen. */
    .panels {
      position: absolute;
      top: calc(max(12px, env(safe-area-inset-top)) + 59px);
      left: max(12px, env(safe-area-inset-left));
      right: max(12px, env(safe-area-inset-right));
      bottom: max(12px, env(safe-area-inset-bottom));
      display: flex;
      flex-direction: column;
      justify-content: flex-end;
      gap: 8px;
      pointer-events: none;
    }
    /* At the top, in the room the bottom panels leave it, scrolling what does not fit. */
    .report {
      align-self: center;
      width: min(360px, 100%);
      min-height: 0;
      margin-bottom: auto;
      pointer-events: auto;
    }
    .bottom {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-end;
      gap: 8px;
    }
    /* On a narrow screen the region panel moves up a row rather than squeezing its words. */
    .bottom > * {
      pointer-events: auto;
      max-width: 100%;
    }
    .turn {
      flex: none;
      display: grid;
      justify-items: end;
      gap: 8px;
      margin-left: auto;
    }
    /* The map shows beside the narrower of the two. */
    .bottom > .turn {
      pointer-events: none;
    }
    .turn > * {
      pointer-events: auto;
    }
    /* On a narrow screen the panel of a region needs the room, and tells the attitudes itself. */
    @media (max-width: 719px) {
      .beside .legend {
        display: none;
      }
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
  protected readonly influence = inject(InfluenceStore);
  protected readonly selection = inject(SelectionStore);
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
