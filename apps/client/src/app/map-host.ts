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
import {
  alliesOf,
  areAllied,
  armiesAbroad,
  attitudeOf,
  enemies,
  favourite,
  fortLevel,
  isContested,
  isGuarding,
  knownArmiesAbroad,
  knownGarrison,
  orderedOut,
  warsBegunIn,
} from '@strategist/core';
import type { GameState, RegionId } from '@strategist/core';
import { createMapView, DARK_THEME, landNeighbours, LIGHT_THEME } from '@strategist/map-render';
import type {
  ArrowKind,
  MapArmy,
  MapArrow,
  MapMarker,
  MapView,
  MarkerSide,
  Point,
  Relation,
} from '@strategist/map-render';

import { CountryChoice } from './country-choice';
import { countryColours } from './country-colours';
import { GameStore } from './game';
import { ICONS, SOLDIER } from './icons';
import { influenceColour, InfluenceStore } from './influence';
import { MoveStore } from './move';
import { Preferences } from './preferences';
import { SelectionStore } from './selection';
import { flagUrl, WorldStore } from './world';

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
  private readonly move = inject(MoveStore);
  private readonly influence = inject(InfluenceStore);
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
  private readonly compact = computed(
    () => new Intl.NumberFormat(this.preferences.language(), { notation: 'compact' }),
  );
  /** The regions each region shares a land border with. */
  private readonly borders = computed(() => {
    const loaded = this.world.loaded();
    return loaded && landNeighbours(loaded.topology);
  });
  /** What the people of each region think, while a game shows its influence map. */
  private readonly attitudes = computed(() =>
    this.influence.shown() ? this.game.state()?.attitudes : undefined,
  );
  /**
   * Every region in its owner's colour, a darker shade of it where the owner borders a country of
   * the same colour; on the influence map by the attitude of its people towards the player.
   */
  private readonly fills = computed(() => {
    const attitudes = this.attitudes();
    const player = this.game.country()?.id;
    if (attitudes && player !== undefined) {
      return new Map(
        Object.keys(attitudes).map((region) => [
          region,
          influenceColour(attitudeOf({ attitudes }, region, player)),
        ]),
      );
    }
    const loaded = this.world.loaded();
    const ownership = this.game.ownership();
    const borders = this.borders();
    const fills = new Map<string, string>();
    if (!loaded || !ownership || !borders) return fills;
    const colours = countryColours(loaded.world, ownership, borders, player);
    for (const [region, owner] of ownership) {
      const colour = colours.get(owner);
      if (colour) fills.set(region, colour);
    }
    return fills;
  });
  /** On the influence map, the foreign regions whose people like the player best of all. */
  private readonly outlined = computed((): ReadonlySet<string> => {
    const attitudes = this.attitudes();
    const ownership = this.game.ownership();
    const player = this.game.country()?.id;
    if (!attitudes || !ownership || player === undefined) return new Set();
    return new Set(
      [...ownership]
        .filter(
          ([region, owner]) => owner !== player && favourite({ attitudes }, region) === player,
        )
        .map(([region]) => region),
    );
  });
  /**
   * Every war, every alliance and every treaty of open borders, the player's or not: the border
   * between its two countries is drawn as one of war, of allies or as an open one.
   */
  private readonly relations = computed(
    (): Relation[] => {
      const state = this.game.state();
      return [
        ...(state?.wars ?? []).map(({ sides }) => ({ sides, kind: 'war' as const })),
        ...(state?.relations ?? []).flatMap(({ sides, alliance, borders }): Relation[] =>
          alliance?.kind === 'standing'
            ? [{ sides, kind: 'allied' }]
            : borders?.kind === 'open'
              ? [{ sides, kind: 'open' }]
              : [],
        ),
      ];
    },
    // Every turn lists them anew; one that changes none keeps the renderer's borders.
    { equal: sameRelations },
  );
  /**
   * The garrisons the player knows, abbreviated: each region of theirs that has soldiers, each
   * foreign one their spies see, an empty one too, since no army reads as unknown, and each other
   * foreign one as last sighted, behind a tilde; none before a game. A region with a fort shows a
   * tower and its level, alone where the army is empty or unseen. A region that is fought for shows
   * the mark of the battle to everyone, and the armies of others to those who see its garrison; an
   * ally's that guards it shows unseen too, without its size. The panel shows the exact number.
   */
  private readonly markers = computed(() => {
    const state = this.game.state();
    const format = this.compact();
    const markers = new Map<string, MapMarker>();
    if (!state) return markers;
    const foes = new Set(enemies(state, state.country));
    const allies = new Set(alliesOf(state, state.country));
    const sideOf = (region: string, country: string): MarkerSide => {
      if (country !== state.country) {
        return foes.has(country) ? 'enemy' : allies.has(country) ? 'ally' : 'other';
      }
      return orderedOut(state, region) > 0 ? 'ordered' : 'own';
    };
    for (const [region, holder] of Object.entries(state.ownership)) {
      const known = knownGarrison(state, region);
      const armyOf = (country: string, soldiers: number, mark = ''): MapArmy => ({
        side: sideOf(region, country),
        label: `${mark}${format.format(soldiers)}`,
        flag: flagUrl(country),
        ...(soldiers > 0 ? { figure: SOLDIER } : {}),
      });
      const army =
        known &&
        (known.soldiers > 0 || holder !== state.country) &&
        armyOf(holder, known.soldiers, known.turn === undefined ? '' : '~');
      // That an ally guards a region everyone knows, and its size who sees the garrison.
      const others = knownArmiesAbroad(state, region);
      const armies = Object.keys(armiesAbroad(state, region)).flatMap((country): MapArmy[] => {
        const soldiers = others?.[country];
        if (soldiers !== undefined) return [armyOf(country, soldiers)];
        return isGuarding(state, region, country) ? [{ ...armyOf(country, 1), label: '?' }] : [];
      });
      const level = fortLevel(state, region);
      const marker: MapMarker = {
        ...(army ? { army } : {}),
        ...(level > 0 ? { fort: { icon: ICONS.fort.path, level: String(level) } } : {}),
        ...(armies.length > 0 ? { others: armies } : {}),
        ...(isContested(state, region) ? { battle: ICONS.battle.path } : {}),
      };
      if (Object.keys(marker).length > 0) markers.set(region, marker);
    }
    return markers;
  });
  /** The player's detachments on the march, each an arrow of its `arrowKind` labelled with its size. */
  private readonly arrows = computed((): MapArrow[] => {
    const state = this.game.state();
    return (state?.orders ?? []).map(({ from, to, size }) => ({
      from,
      to,
      label: this.compact().format(size),
      kind: state ? arrowKind(state, to) : 'march',
    }));
  });
  /**
   * The regions of the country chosen for a new game; in a game, the region a detachment leaves
   * and the regions it may march to, or what is highlighted: the player's own country from the
   * menu, or a region from the turn report. The rest of the map dims.
   */
  private readonly focus = computed(() => {
    const from = this.move.from();
    if (!this.game.choosing() && from !== undefined) {
      return new Set([from, ...this.move.targets()]);
    }
    const region = this.selection.regionShown();
    if (!this.game.choosing() && region !== undefined) return new Set([region]);
    const country = this.game.choosing()
      ? this.choice.country()
      : this.selection.countryShown()
        ? this.game.country()?.id
        : undefined;
    const ownership = this.game.ownership();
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
      this.createMapView(this.element, {
        topology: loaded.topology,
        // Untracked: a change of the game, the theme or the language during start-up must not
        // create a second view.
        ownership: untracked(this.game.ownership) ?? loaded.world.ownership,
        relations: untracked(this.relations),
        fills: untracked(this.fills),
        markers: untracked(this.markers),
        theme: untracked(this.mapTheme),
      }).then(
        (view) => {
          view.onSelect((region) => {
            if (this.game.choosing()) this.choice.pickRegion(region);
            // A pick beside the targets of a move ends the move and selects as usual.
            else if (this.move.from() === undefined || !this.move.pick(region)) {
              this.selection.pick(region);
            }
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
      this.view()?.setFills(this.fills());
    });
    effect(() => {
      this.view()?.setOutlined(this.outlined());
    });
    effect(() => {
      const ownership = this.game.ownership();
      if (ownership) this.view()?.setOwnership(ownership);
    });
    effect(() => {
      this.view()?.setRelations(this.relations());
    });
    effect(() => {
      this.view()?.setMarkers(this.markers());
    });
    effect(() => {
      this.view()?.setArrows(this.arrows());
    });
    effect(() => {
      this.view()?.setSelection(this.game.choosing() ? undefined : this.selection.selected());
    });
    effect(() => {
      this.view()?.setFocus(this.focus());
    });
    // Centre the map on a country chosen at random or shown from the menu, or on a region shown
    // from the turn report; a tapped country and the targets of a move are on screen already.
    effect(() => {
      const regions = this.focus();
      const offScreen = this.game.choosing()
        ? this.choice.pickedAtRandom()
        : this.move.from() === undefined;
      if (regions && offScreen) this.view()?.showRegions(regions);
    });

    inject(DestroyRef).onDestroy(() => {
      this.view()?.destroy();
      if (isDevMode()) delete window.strategistMap;
    });
  }
}

/** What an order into `region` does: one into the land of an ally helps it, unless it begins a war. */
function arrowKind(state: GameState, region: RegionId): ArrowKind {
  const holder = state.ownership[region];
  if (holder === undefined || holder === state.country) return 'march';
  const helps = areAllied(state, holder, state.country) && warsBegunIn(state, region).length === 0;
  return helps ? 'help' : 'attack';
}

function sameRelations(a: readonly Relation[], b: readonly Relation[]): boolean {
  return (
    a.length === b.length &&
    a.every(({ sides, kind }, index) => {
      const other = b[index];
      return other?.kind === kind && other.sides[0] === sides[0] && other.sides[1] === sides[1];
    })
  );
}
