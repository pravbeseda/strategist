import { TestBed } from '@angular/core/testing';
import { loadWorld } from '@strategist/core';
import type { MapView, MapViewInput, Topology } from '@strategist/map-render';
import { describe, expect, it } from 'vitest';

import { CREATE_MAP_VIEW, MapHost } from './map-host';
import { Preferences } from './preferences';
import { TEST_DEVICE, TEST_TRANSLOCO } from './testing';
import { WorldStore } from './world';

const world = loadWorld(
  {
    regions: [
      { id: 'brittany', names: { en: 'Brittany', ru: 'Бретань' } },
      { id: 'normandy', names: { en: 'Normandy', ru: 'Нормандия' } },
    ],
  },
  {
    countries: [{ id: 'FRA', names: { en: 'France', ru: 'Франция' }, color: '#7fa8d1' }],
    ownership: { brittany: 'FRA', normandy: 'FRA' },
    population: { brittany: 3_400_000, normandy: 3_300_000 },
    army: { brittany: 13_600, normandy: 0 },
  },
);

/** Starts the host on a stand-in renderer and returns the markers it was given, latest last. */
async function render() {
  const markers: ReadonlyMap<string, string>[] = [];
  const view = {
    regionCount: 2,
    setMarkers: (next: ReadonlyMap<string, string>) => markers.push(next),
    setTheme: () => undefined,
    setSelection: () => undefined,
    onSelect: () => () => undefined,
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
          markers.push(input.markers);
          return Promise.resolve(view);
        },
      },
    ],
  });
  TestBed.inject(WorldStore).loaded.set({ world, topology: {} as Topology });
  const fixture = TestBed.createComponent(MapHost);
  await fixture.whenStable();
  return { fixture, markers: () => markers.at(-1) };
}

const compact = (language: string, soldiers: number) =>
  new Intl.NumberFormat(language, { notation: 'compact' }).format(soldiers);

describe('MapHost', () => {
  it('marks every region that has soldiers with its army, abbreviated in the active language', async () => {
    const { fixture, markers } = await render();

    expect(markers()).toEqual(new Map([['brittany', compact('en', 13_600)]]));

    TestBed.inject(Preferences).setLanguage('ru');
    await fixture.whenStable();

    expect(markers()).toEqual(new Map([['brittany', compact('ru', 13_600)]]));
  });
});
