import { TestBed } from '@angular/core/testing';
import { loadWorld, newGame, NO_SHARES, toSave } from '@strategist/core';
import type { MapArrow, MapMarker, MapView, MapViewInput, Relation } from '@strategist/map-render';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { CountryChoice } from './country-choice';
import { GameStore } from './game';
import { ICONS } from './icons';
import { influenceColour, InfluenceStore } from './influence';
import { CREATE_MAP_VIEW, MapHost } from './map-host';
import { MoveStore } from './move';
import { Preferences } from './preferences';
import { SelectionStore } from './selection';
import { MemoryGameStorage, TEST_DEVICE, TEST_TRANSLOCO, squaresInARow } from './testing';
import { WorldStore } from './world';

const world = loadWorld(
  {
    regions: [
      { id: 'brittany', names: { en: 'Brittany', ru: 'Бретань' } },
      { id: 'normandy', names: { en: 'Normandy', ru: 'Нормандия' } },
      { id: 'bavaria', names: { en: 'Bavaria', ru: 'Бавария' } },
    ],
    neighbours: {
      brittany: { normandy: 100 },
      normandy: { brittany: 100, bavaria: 100 },
      bavaria: { normandy: 100 },
    },
  },
  {
    countries: [
      {
        id: 'FRA',
        names: { en: 'France', ru: 'Франция' },
        nation: { en: 'French', ru: 'французы' },
        color: '#7fa8d1',
      },
      {
        id: 'DEU',
        names: { en: 'Germany', ru: 'Германия' },
        nation: { en: 'Germans', ru: 'немцы' },
        color: '#c9a227',
      },
    ],
    ownership: { brittany: 'FRA', normandy: 'FRA', bavaria: 'DEU' },
    population: { brittany: 3_400_000, normandy: 3_300_000, bavaria: 13_100_000 },
    army: { brittany: 13_600, normandy: 0, bavaria: 0 },
    welfare: { FRA: 63, DEU: 63 },
  },
);

/**
 * The same map with Tyrol beyond Bavaria: Austria's, in France's colour, and across a sea crossing
 * from Normandy.
 */
const twins = loadWorld(
  {
    regions: [
      { id: 'brittany', names: { en: 'Brittany', ru: 'Бретань' } },
      { id: 'normandy', names: { en: 'Normandy', ru: 'Нормандия' } },
      { id: 'bavaria', names: { en: 'Bavaria', ru: 'Бавария' } },
      { id: 'tyrol', names: { en: 'Tyrol', ru: 'Тироль' } },
    ],
    neighbours: {
      brittany: { normandy: 100 },
      normandy: { brittany: 100, bavaria: 100, tyrol: 100 },
      bavaria: { normandy: 100, tyrol: 100 },
      tyrol: { bavaria: 100, normandy: 100 },
    },
  },
  {
    countries: [
      {
        id: 'FRA',
        names: { en: 'France', ru: 'Франция' },
        nation: { en: 'French', ru: 'французы' },
        color: '#7fa8d1',
      },
      {
        id: 'DEU',
        names: { en: 'Germany', ru: 'Германия' },
        nation: { en: 'Germans', ru: 'немцы' },
        color: '#c9a227',
      },
      {
        id: 'AUT',
        names: { en: 'Austria', ru: 'Австрия' },
        nation: { en: 'Austrians', ru: 'австрийцы' },
        color: '#7fa8d1',
      },
    ],
    ownership: { brittany: 'FRA', normandy: 'FRA', bavaria: 'DEU', tyrol: 'AUT' },
    population: { brittany: 3_400_000, normandy: 3_300_000, bavaria: 13_100_000, tyrol: 760_000 },
    army: { brittany: 13_600, normandy: 0, bavaria: 0, tyrol: 0 },
    welfare: { FRA: 63, DEU: 63, AUT: 63 },
  },
);

/**
 * Starts the host on a stand-in renderer that records what it is given, and can be tapped, with
 * `saved` as the stored game of `played`.
 */
async function render(saved?: unknown, played = world) {
  const markers: ReadonlyMap<string, MapMarker>[] = [];
  let fills: ReadonlyMap<string, string> = new Map();
  let ownership: ReadonlyMap<string, string> = new Map();
  let relations: readonly Relation[] = [];
  let relationsSet = 0;
  let focus: ReadonlySet<string> | undefined;
  let selection: string | undefined;
  let outlined: ReadonlySet<string> = new Set();
  const shown: ReadonlySet<string>[] = [];
  let arrows: readonly MapArrow[] = [];
  let tapped: (region: string | undefined) => void = () => undefined;
  const view = {
    regionCount: 3,
    setFills: (next: ReadonlyMap<string, string>) => {
      fills = next;
    },
    setOwnership: (next: ReadonlyMap<string, string>) => {
      ownership = next;
    },
    setRelations: (next: readonly Relation[]) => {
      relations = next;
      relationsSet += 1;
    },
    setMarkers: (next: ReadonlyMap<string, MapMarker>) => markers.push(next),
    setTheme: () => undefined,
    setSelection: (region: string | undefined) => {
      selection = region;
    },
    setOutlined: (regions: ReadonlySet<string>) => {
      outlined = regions;
    },
    setFocus: (regions: ReadonlySet<string> | undefined) => {
      focus = regions;
    },
    showRegions: (regions: ReadonlySet<string>) => {
      shown.push(regions);
    },
    setArrows: (next: readonly MapArrow[]) => {
      arrows = next;
    },
    onSelect: (listener: (region: string | undefined) => void) => {
      tapped = listener;
      return () => undefined;
    },
    onHover: () => () => undefined,
    destroy: () => undefined,
  } as Partial<MapView> as MapView;
  TestBed.configureTestingModule({
    imports: [MapHost, TEST_TRANSLOCO],
    providers: [
      ...TEST_DEVICE,
      {
        provide: CREATE_MAP_VIEW,
        useValue: (_: HTMLElement, input: MapViewInput) => {
          ({ fills, ownership, relations } = input);
          markers.push(input.markers);
          return Promise.resolve(view);
        },
      },
    ],
  });
  TestBed.inject(MemoryGameStorage).saved = saved;
  TestBed.inject(WorldStore).loaded.set({
    world: played,
    topology: squaresInARow([...played.regions.keys()]),
  });
  const fixture = TestBed.createComponent(MapHost);
  await fixture.whenStable();
  return {
    fixture,
    /** The labels of the plates, for the tests that read no icon. */
    markers: () => {
      const last = markers.at(-1);
      return last && new Map([...last].map(([region, { label }]) => [region, label]));
    },
    plates: () => markers.at(-1),
    fills: () => fills,
    ownership: () => ownership,
    relations: () => relations,
    relationsSet: () => relationsSet,
    focus: () => focus,
    selection: () => selection,
    outlined: () => [...outlined],
    shown: () => shown.at(-1),
    showCount: () => shown.length,
    arrows: () => arrows,
    tap: async (region: string | undefined) => {
      tapped(region);
      await fixture.whenStable();
    },
  };
}

/** France at turn 4 of a war with Germany. */
const atWar = toSave({
  ...newGame(world, 'FRA', 1),
  turn: 4,
  wars: [{ sides: ['DEU', 'FRA'], calmSince: 2 }],
});

const compact = (language: string, soldiers: number) =>
  new Intl.NumberFormat(language, { notation: 'compact' }).format(soldiers);

describe('MapHost', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('marks no armies before a game', async () => {
    const { markers } = await render();

    expect(markers()).toEqual(new Map());
  });

  it("marks every region of the player's that has soldiers, abbreviated in the active language", async () => {
    const { fixture, markers } = await render();
    TestBed.inject(GameStore).start('FRA');
    await fixture.whenStable();

    expect(markers()).toEqual(new Map([['brittany', compact('en', 13_600)]]));

    TestBed.inject(Preferences).setLanguage('ru');
    await fixture.whenStable();

    expect(markers()).toEqual(new Map([['brittany', compact('ru', 13_600)]]));
  });

  it('marks a foreign region the player has sighted with a tilde, one a battle emptied too', async () => {
    const sighted = (soldiers: number) =>
      toSave({
        ...newGame(world, 'FRA', 1),
        turn: 3,
        intel: { FRA: { bavaria: { turn: 2, soldiers } } },
      });

    expect((await render(sighted(6_300))).markers()).toEqual(
      new Map([
        ['brittany', compact('en', 13_600)],
        ['bavaria', `~${compact('en', 6_300)}`],
      ]),
    );
    TestBed.resetTestingModule();
    expect((await render(sighted(0))).markers()?.get('bavaria')).toBe('~0');
  });

  it("marks a foreign region the player's spies see this turn without a tilde, an empty one too", async () => {
    const start = newGame(world, 'FRA', 1);
    /** France at turn 3, having paid its spies more than Germany, which holds `soldiers` in Bavaria. */
    const spied = (soldiers: number) =>
      toSave({
        ...start,
        turn: 3,
        countries: {
          FRA: {
            treasury: 0,
            shares: NO_SHARES,
            espionagePaid: 2,
            reputation: 0,
            culture: 0,
            welfare: 63,
            training: 0,
          },
          DEU: {
            treasury: 0,
            shares: NO_SHARES,
            espionagePaid: 1,
            reputation: 0,
            culture: 0,
            welfare: 63,
            training: 0,
          },
        },
        army: { ...start.army, bavaria: soldiers },
        intel: { FRA: { bavaria: { turn: 3, soldiers } } },
      });

    expect((await render(spied(6_300))).markers()?.get('bavaria')).toBe(compact('en', 6_300));
    TestBed.resetTestingModule();
    expect((await render(spied(0))).markers()?.get('bavaria')).toBe('0');
  });

  it('puts the tower and level of a fort before the garrison, on an empty or unseen region too', async () => {
    const fortified = toSave({
      ...newGame(world, 'FRA', 1),
      forts: { brittany: 2, normandy: 1, bavaria: 3 },
    });

    expect((await render(fortified)).plates()).toEqual(
      new Map<string, MapMarker>([
        ['brittany', { label: `2 · ${compact('en', 13_600)}`, icon: ICONS.fort.path }],
        ['normandy', { label: '1 · 0', icon: ICONS.fort.path }],
        ['bavaria', { label: '3', icon: ICONS.fort.path }],
      ]),
    );
  });

  it('chooses a country with a tap while choosing, and focuses the map on it', async () => {
    const { tap, focus, selection } = await render();

    await tap('normandy');

    expect(TestBed.inject(CountryChoice).country()).toBe('FRA');
    expect(focus()).toEqual(new Set(['brittany', 'normandy']));
    expect(selection()).toBeUndefined();
  });

  it('brings a country chosen at random on screen, and leaves the map be after a tap', async () => {
    const { fixture, tap, shown } = await render();

    await tap('normandy');
    expect(shown()).toBeUndefined();

    TestBed.inject(CountryChoice).pickRandom();
    await fixture.whenStable();
    expect(shown()).toEqual(new Set(['bavaria']));
  });

  it("highlights the player's country from the turn bar, centres on it once, and lets a tap end it", async () => {
    const { fixture, tap, focus, shown, showCount } = await render();
    const game = TestBed.inject(GameStore);
    game.start('FRA');
    await fixture.whenStable();

    TestBed.inject(SelectionStore).toggleCountry();
    await fixture.whenStable();
    expect(focus()).toEqual(new Set(['brittany', 'normandy']));
    expect(shown()).toEqual(new Set(['brittany', 'normandy']));

    game.endTurn();
    await fixture.whenStable();
    expect(showCount()).toBe(1);

    await tap('bavaria');
    expect(focus()).toBeUndefined();
  });

  it('highlights a region shown from the report, centres on it each time it is shown, and lets a tap end it', async () => {
    const { fixture, tap, focus, shown, showCount } = await render();
    const game = TestBed.inject(GameStore);
    game.start('FRA');
    const selection = TestBed.inject(SelectionStore);

    selection.showRegion('bavaria');
    await fixture.whenStable();
    expect(focus()).toEqual(new Set(['bavaria']));
    expect(shown()).toEqual(new Set(['bavaria']));

    game.endTurn();
    await fixture.whenStable();
    expect(showCount()).toBe(1);

    // The player may have dragged the map away since.
    selection.showRegion('bavaria');
    await fixture.whenStable();
    expect(showCount()).toBe(2);

    await tap('brittany');
    expect(focus()).toBeUndefined();
  });

  it("marks the game's garrisons and draws its orders as arrows", async () => {
    const { fixture, markers, arrows } = await render();
    const game = TestBed.inject(GameStore);
    game.start('FRA');

    game.order({ from: 'brittany', to: 'normandy', size: 6_800 });
    await fixture.whenStable();

    // The detachment stays in its garrison until the turn ends.
    expect(markers()).toEqual(new Map([['brittany', compact('en', 13_600)]]));
    const march = { from: 'brittany', to: 'normandy', label: compact('en', 6_800) };
    const colour = world.countries.get('FRA')?.color;
    expect(arrows()).toEqual([{ ...march, colour }]);

    // An arrow keeps the colour of its country on the influence map.
    TestBed.inject(InfluenceStore).toggle();
    await fixture.whenStable();
    expect(arrows()).toEqual([{ ...march, colour }]);
  });

  it("paints a captured region in the player's colour, and the scenario's again for a new game", async () => {
    const start = newGame(world, 'FRA', 1);
    const germany = {
      treasury: 0,
      shares: NO_SHARES,
      espionagePaid: 0,
      reputation: 0,
      culture: 0,
      welfare: 63,
      training: 0,
    };
    // Germany has no coins to man Bavaria with.
    const { fixture, fills, ownership, focus } = await render(
      toSave({
        ...start,
        countries: { ...start.countries, DEU: germany },
        army: { ...start.army, normandy: 13_600 },
      }),
    );
    const game = TestBed.inject(GameStore);
    game.order({ from: 'normandy', to: 'bavaria', size: 13_600 });
    game.endTurn();
    TestBed.inject(SelectionStore).toggleCountry();
    await fixture.whenStable();
    expect(fills().get('bavaria')).toBe('#7fa8d1');
    expect(ownership().get('bavaria')).toBe('FRA');
    expect(focus()).toEqual(new Set(['brittany', 'normandy', 'bavaria']));

    game.newGame();
    await fixture.whenStable();
    expect(fills().get('bavaria')).toBe('#c9a227');
    expect(ownership().get('bavaria')).toBe('DEU');
  });

  it("darkens a country that comes to border one of its colour, and never the player's", async () => {
    const withBavaria = (player: string) => {
      const game = newGame(twins, player, 1);
      return toSave({ ...game, ownership: { ...game.ownership, bavaria: 'FRA' } });
    };

    const asFrance = (await render(withBavaria('FRA'), twins)).fills();
    expect([asFrance.get('bavaria'), asFrance.get('tyrol')]).toEqual(['#7fa8d1', '#5f7e9d']);
    TestBed.resetTestingModule();
    const asAustria = (await render(withBavaria('AUT'), twins)).fills();
    expect([asAustria.get('bavaria'), asAustria.get('tyrol')]).toEqual(['#5f7e9d', '#7fa8d1']);
  });

  it('leaves its colour to a country that faces one of its colour across the sea only', async () => {
    const { fills } = await render(undefined, twins);

    expect(fills().get('tyrol')).toBe('#7fa8d1');
  });

  it('colours the influence map by the attitudes to the player, and outlines the foreign regions that like them best', async () => {
    const start = newGame(twins, 'FRA', 1);
    const { fixture, fills, outlined } = await render(
      toSave({
        ...start,
        turn: 3,
        attitudes: {
          brittany: { FRA: 80 },
          normandy: { DEU: 50, FRA: 20 },
          bavaria: { DEU: 40, FRA: 60 },
          tyrol: { AUT: 50 },
        },
      }),
      twins,
    );
    const countries = fills();
    expect(outlined()).toEqual([]);

    const influence = TestBed.inject(InfluenceStore);
    influence.toggle();
    await fixture.whenStable();
    expect([...fills()]).toEqual([
      ['brittany', influenceColour(80)],
      ['normandy', influenceColour(20)],
      ['bavaria', influenceColour(60)],
      ['tyrol', influenceColour(0)],
    ]);
    expect(outlined()).toEqual(['bavaria']);

    influence.toggle();
    await fixture.whenStable();
    expect(fills()).toEqual(countries);
    expect(outlined()).toEqual([]);
  });

  it('keeps the colours of the countries while there is no game', async () => {
    const { fixture, fills, outlined } = await render(undefined, twins);
    const countries = fills();

    TestBed.inject(InfluenceStore).toggle();
    await fixture.whenStable();
    expect(fills()).toEqual(countries);
    expect(outlined()).toEqual([]);
  });

  it('draws the border between two countries as one of war while they are at war', async () => {
    const { fixture, relations } = await render(atWar);

    expect(relations()).toEqual([{ sides: ['DEU', 'FRA'], kind: 'war' }]);

    TestBed.inject(GameStore).makePeace('DEU');
    await fixture.whenStable();
    expect(relations()).toEqual([]);
  });

  it("draws every open border, the player's or not, as one, and as any other once closed", async () => {
    const treaty = (sides: readonly [string, string]) => ({
      ...{ sides, peaceSince: 1, grievance: 0, sharedEnemy: 0, gratitude: 0 },
      missions: [0, 0] as const,
      borders: { kind: 'open', since: 2 } as const,
    });
    const { fixture, relations } = await render(
      toSave({
        ...newGame(twins, 'FRA', 1),
        turn: 3,
        relations: [treaty(['AUT', 'DEU']), treaty(['DEU', 'FRA'])],
      }),
      twins,
    );

    expect(relations()).toEqual([
      { sides: ['AUT', 'DEU'], kind: 'open' },
      { sides: ['DEU', 'FRA'], kind: 'open' },
    ]);

    TestBed.inject(GameStore).closeBorders('DEU');
    await fixture.whenStable();
    expect(relations()).toEqual([{ sides: ['AUT', 'DEU'], kind: 'open' }]);
  });

  it('leaves the borders as traced through a turn that changes no war', async () => {
    const { fixture, relations, relationsSet } = await render(atWar);
    const before = relationsSet();

    TestBed.inject(GameStore).endTurn();
    await fixture.whenStable();

    expect(relations()).toEqual([{ sides: ['DEU', 'FRA'], kind: 'war' }]);
    expect(relationsSet()).toBe(before);
  });

  it('draws no border as one of war before a game', async () => {
    const { relations } = await render();

    expect(relations()).toEqual([]);
  });

  it('focuses the map on where a detachment may go, and takes a tap there as its target', async () => {
    const { fixture, tap, focus } = await render();
    const moving = TestBed.inject(MoveStore);
    TestBed.inject(GameStore).start('FRA');
    await fixture.whenStable();

    moving.start('brittany');
    await fixture.whenStable();
    expect(focus()).toEqual(new Set(['brittany', 'normandy']));

    await tap('normandy');
    expect(moving.to()).toBe('normandy');

    moving.start('brittany');
    await tap('bavaria');
    expect(moving.from()).toBeUndefined();
    expect(TestBed.inject(SelectionStore).selected()).toBe('bavaria');
  });

  it.each([
    [
      'a region from the report',
      (selection: SelectionStore) => {
        selection.showRegion('bavaria');
      },
    ],
    [
      "the player's country",
      (selection: SelectionStore) => {
        selection.toggleCountry();
      },
    ],
  ])('leaves the map where a move ends after %s was highlighted', async (_, highlight) => {
    const { fixture, tap, focus, showCount } = await render();
    const moving = TestBed.inject(MoveStore);
    TestBed.inject(GameStore).start('FRA');
    highlight(TestBed.inject(SelectionStore));
    await fixture.whenStable();

    moving.start('brittany');
    await fixture.whenStable();
    await tap('normandy');
    moving.send(5_000);
    await fixture.whenStable();

    expect(focus()).toBeUndefined();
    expect(showCount()).toBe(1);
  });

  it('drops the focus of an unfinished move once a new game asks for a country', async () => {
    const { fixture, focus } = await render();
    const game = TestBed.inject(GameStore);
    game.start('FRA');
    TestBed.inject(MoveStore).start('brittany');

    game.newGame();
    await fixture.whenStable();

    expect(focus()).toBeUndefined();
  });

  it('selects regions with a tap once the game is on, without a focus', async () => {
    const { fixture, tap, focus, selection } = await render();
    TestBed.inject(GameStore).start('FRA');
    await fixture.whenStable();

    await tap('normandy');

    expect(TestBed.inject(SelectionStore).selected()).toBe('normandy');
    expect(selection()).toBe('normandy');
    expect(focus()).toBeUndefined();
  });
});
