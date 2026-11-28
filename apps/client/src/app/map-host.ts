import {
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  effect,
  inject,
  isDevMode,
  signal,
  untracked,
} from '@angular/core';
import { createMapView, DARK_THEME, LIGHT_THEME } from '@strategist/map-render';
import type { MapView, Point } from '@strategist/map-render';

import { Preferences } from './preferences';
import { SelectionStore } from './selection';
import { WorldStore } from './world';

declare global {
  interface Window {
    /** Installed in development builds only, for the smoke tests. */
    strategistMap?: { regionScreenPoint(region: string): Point | undefined };
  }
}

/**
 * Hosts the PixiJS map. The renderer knows nothing about Angular: this component feeds it signals
 * and turns its events back into signals. `data-map-ready` appears once the first frame is drawn.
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
  private readonly preferences = inject(Preferences);
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  protected readonly view = signal<MapView | undefined>(undefined);
  protected readonly ready = signal(false);
  private readonly mapTheme = computed(() =>
    this.preferences.theme() === 'dark' ? DARK_THEME : LIGHT_THEME,
  );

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
      void createMapView(this.element, {
        topology,
        ownership: world.ownership,
        fills,
        // Untracked: a theme switch during start-up must not create a second view.
        theme: untracked(this.mapTheme),
      }).then((view) => {
        view.onSelect((region) => {
          this.selection.selected.set(region);
        });
        this.view.set(view);
        if (isDevMode()) {
          window.strategistMap = { regionScreenPoint: (region) => view.regionScreenPoint(region) };
        }
        requestAnimationFrame(() => {
          this.ready.set(true);
        });
      });
    });

    effect(() => {
      this.view()?.setTheme(this.mapTheme());
    });
    effect(() => {
      this.view()?.setSelection(this.selection.selected());
    });

    inject(DestroyRef).onDestroy(() => {
      this.view()?.destroy();
      if (isDevMode()) delete window.strategistMap;
    });
  }
}
