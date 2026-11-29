import {
  Component,
  DestroyRef,
  ElementRef,
  ErrorHandler,
  InjectionToken,
  afterNextRender,
  computed,
  effect,
  inject,
  isDevMode,
  output,
  signal,
  untracked,
} from '@angular/core';
import { createMapView, DARK_THEME, LIGHT_THEME } from '@strategist/map-render';
import type { MapView, Point } from '@strategist/map-render';

import { CountryChoice } from './country-choice';
import { GameStore } from './game';
import { Preferences } from './preferences';
import { SelectionStore } from './selection';
import { WorldStore } from './world';

/** Starts the renderer; a token so that component tests can replace PixiJS. */
export const CREATE_MAP_VIEW = new InjectionToken<typeof createMapView>('create map view', {
  factory: () => createMapView,
});

declare global {
  interface Window {
    /** Installed in development builds only, for the smoke tests. */
    strategistMap?: {
      regionScreenPoint(region: string): Point | undefined;
      hoveredRegion(): string | undefined;
      visibleMarkers(): string[];
    };
  }
}

/**
 * Hosts the PixiJS map. The renderer knows nothing about Angular: this component feeds it signals
 * and turns its events back into signals. `data-map-ready` appears once the first frame is drawn;
 * `failed` fires when the renderer cannot start.
 */
@Component({
  selector: 'app-map-host',
  template: '',
  styles: `
    :host {
      display: block;
      width: 100%;
      height: 100%;
      touch-action: none;
    }
  `,
  host: {
    '[attr.data-map-ready]': 'ready() || null',
    '[attr.data-region-count]': 'view()?.regionCount ?? null',
  },
})
export class MapHost {
  private readonly world = inject(WorldStore);
  private readonly selection = inject(SelectionStore);
  private readonly game = inject(GameStore);
  private readonly choice = inject(CountryChoice);
  private readonly preferences = inject(Preferences);
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly createMapView = inject(CREATE_MAP_VIEW);
  private readonly errorHandler = inject(ErrorHandler);

  readonly failed = output();

  protected readonly view = signal<MapView | undefined>(undefined);
  protected readonly ready = signal(false);
  private readonly mapTheme = computed(() =>
    this.preferences.theme() === 'dark' ? DARK_THEME : LIGHT_THEME,
  );
  /** Every region's army, abbreviated: the panel shows the exact number. */
  private readonly markers = computed(() => {
    const army = this.world.loaded()?.world.army ?? new Map<string, number>();
    const format = new Intl.NumberFormat(this.preferences.language(), { notation: 'compact' });
    return new Map(
      [...army]
        .filter(([, soldiers]) => soldiers > 0)
        .map(([region, soldiers]) => [region, format.format(soldiers)]),
    );
  });
  /**
   * The regions of the country chosen for a new game, or of the player's own country when the turn
   * bar highlights it; the rest of the map dims.
   */
  private readonly focus = computed(() => {
    const country = this.game.choosing()
      ? this.choice.country()
      : this.selection.countryShown()
        ? this.game.country()?.id
        : undefined;
    const ownership = this.world.loaded()?.world.ownership;
    if (country === undefined || !ownership) return undefined;
    return new Set(
      [...ownership].filter(([, owner]) => owner === country).map(([region]) => region),
    );
  });

  constructor() {
    const rendered = signal(false);
    afterNextRender(() => {
      rendered.set(true);
    });

    // Create the view once both the host element and the data are there.
    effect(() => {
      const loaded = this.world.loaded();
      if (!rendered() || !loaded || this.view()) return;
      const { world, topology } = loaded;
      const fills = new Map<string, string>();
      for (const [region, owner] of world.ownership) {
        const colour = world.countries.get(owner)?.color;
        if (colour) fills.set(region, colour);
      }
      this.createMapView(this.element, {
        topology,
        ownership: world.ownership,
        fills,
        // Untracked: a theme or language switch during start-up must not create a second view.
        markers: untracked(this.markers),
        theme: untracked(this.mapTheme),
      }).then(
        (view) => {
          view.onSelect((region) => {
            if (this.game.choosing()) this.choice.pickRegion(region);
            else this.selection.pick(region);
          });
          this.view.set(view);
          if (isDevMode()) {
            let hovered: string | undefined;
            view.onHover((region) => {
              hovered = region;
            });
            window.strategistMap = {
              regionScreenPoint: (region) => view.regionScreenPoint(region),
              hoveredRegion: () => hovered,
              visibleMarkers: () => view.visibleMarkers(),
            };
          }
          requestAnimationFrame(() => {
            this.ready.set(true);
          });
        },
        (error: unknown) => {
          this.errorHandler.handleError(error);
          this.failed.emit();
        },
      );
    });

    effect(() => {
      this.view()?.setTheme(this.mapTheme());
    });
    effect(() => {
      this.view()?.setMarkers(this.markers());
    });
    effect(() => {
      this.view()?.setSelection(this.game.choosing() ? undefined : this.selection.selected());
    });
    effect(() => {
      this.view()?.setFocus(this.focus());
    });
    // Centre the map on the focus, except a country tapped while choosing: it is on screen already.
    effect(() => {
      const regions = this.focus();
      const tapped = this.game.choosing() && !this.choice.pickedAtRandom();
      if (regions && !tapped) this.view()?.showRegions(regions);
    });

    inject(DestroyRef).onDestroy(() => {
      this.view()?.destroy();
      if (isDevMode()) delete window.strategistMap;
    });
  }
}
