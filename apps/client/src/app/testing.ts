import { ApplicationRef, Injectable } from '@angular/core';
import type { Provider } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { SwUpdate } from '@angular/service-worker';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { ARMY, BUDGET_LINES, loadWorld, pastOf } from '@strategist/core';
import type { ArmyRules, BudgetLine, HistoryFrame, SharedLine } from '@strategist/core';
import type { Topology } from '@strategist/map-render';

import en from '../../public/i18n/en.json';
import ru from '../../public/i18n/ru.json';
import { DRAW_SEED, GameStore } from './game';
import { GAME_STORAGE, HISTORY_STORAGE, LAST_TURN_STORAGE, RECORD_STORAGE } from './game-storage';
import type { GameStorage } from './game-storage';
import { SEEK_PAST } from './past';
import type { SeekPast } from './past';
import { PREFERENCE_STORAGE, SYSTEM_PREFERENCES } from './preferences';
import { SharesStore } from './shares';
import { WorldStore } from './world';

/** The army's numbers the tests reckon with, so that tuning the table breaks none of them. */
export const ARMY_IN_TESTS: ArmyRules = {
  upkeep: 10,
  crowding: 0,
  recruitPrice: 1_000,
  mobilisation: 0.01,
  trainingStrength: 4,
  trainingCost: 10,
  trainingPace: 0.05,
};
Object.assign(ARMY, ARMY_IN_TESTS);

/**
 * A world of four regions and three countries for component tests: two of France's are neighbours,
 * and Germany's Bavaria lies between France's Normandy and Austria's Tyrol, too strong for Germany
 * to find a target.
 */
export const TEST_WORLD = loadWorld(
  {
    regions: [
      { id: 'brittany', names: { en: 'Brittany', ru: 'Бретань' } },
      { id: 'normandy', names: { en: 'Normandy', ru: 'Нормандия' } },
      { id: 'bavaria', names: { en: 'Bavaria', ru: 'Бавария' } },
      { id: 'tyrol', names: { en: 'Tyrol', ru: 'Тироль' } },
    ],
    neighbours: {
      brittany: { normandy: 100 },
      normandy: { brittany: 100, bavaria: 100 },
      bavaria: { normandy: 100, tyrol: 300 },
      tyrol: { bavaria: 300 },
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
        color: '#b3474b',
      },
    ],
    ownership: { brittany: 'FRA', normandy: 'FRA', bavaria: 'DEU', tyrol: 'AUT' },
    population: { brittany: 3_400_000, normandy: 3_300_000, bavaria: 13_100_000, tyrol: 760_000 },
    army: { brittany: 13_600, normandy: 13_200, bavaria: 52_400, tyrol: 30_000 },
    welfare: { FRA: 63, DEU: 63, AUT: 63 },
  },
);

/** A map of unit squares in a row, one for each region given, each sharing a side with the next. */
export function squaresInARow(regions: readonly string[]): Topology {
  // Arc `x` is the side at `x`, shared by the squares either side of it; after the sides come each
  // square's top and bottom.
  const sides = regions.length + 1;
  return {
    type: 'Topology',
    arcs: [
      ...Array.from({ length: sides }, (_, x) => [
        [x, 0],
        [x, 1],
      ]),
      ...regions.flatMap((_, x) => [
        [
          [x, 1],
          [x + 1, 1],
        ],
        [
          [x + 1, 0],
          [x, 0],
        ],
      ]),
    ],
    objects: {
      regions: {
        type: 'GeometryCollection',
        geometries: regions.map((id, x) => ({
          type: 'Polygon',
          id,
          arcs: [[x, sides + 2 * x, ~(x + 1), sides + 2 * x + 1]],
        })),
      },
      background: { type: 'GeometryCollection', geometries: [] },
    },
  };
}

/** The app's translations, starting in English and re-rendered on a language switch, as in the app. */
export const TEST_TRANSLOCO = TranslocoTestingModule.forRoot({
  langs: { en, ru },
  translocoConfig: { availableLangs: ['en', 'ru'], defaultLang: 'en', reRenderOnLangChange: true },
});

/** Keeps the game in memory; a test may store one before the game starts. */
@Injectable()
export class MemoryGameStorage implements GameStorage {
  saved: unknown;

  load(): Promise<unknown> {
    return Promise.resolve(this.saved);
  }

  save(game: unknown): Promise<void> {
    this.saved = game;
    return Promise.resolve();
  }
}

/** Keeps the record of the game in memory, apart from the game. */
@Injectable()
export class MemoryRecordStorage extends MemoryGameStorage {}

/** Keeps the last turn of the game in memory, apart from the game. */
@Injectable()
export class MemoryLastTurnStorage extends MemoryGameStorage {}

/** Keeps the history of the game in memory, apart from the game. */
@Injectable()
export class MemoryHistoryStorage extends MemoryGameStorage {}

/** The seed every test game starts with, so that its turns come out the same. */
export const TEST_SEED = 2;

const seekAtOnce: SeekPast = ({ world, record }) => Promise.resolve(pastOf(world, record));

/** A device in British English with a light theme, nothing saved and no service worker. */
export const TEST_DEVICE: Provider[] = [
  { provide: DRAW_SEED, useValue: () => TEST_SEED },
  { provide: SYSTEM_PREFERENCES, useValue: { language: 'en-GB', prefersDark: false } },
  { provide: PREFERENCE_STORAGE, useValue: { get: () => null, set: () => undefined } },
  MemoryGameStorage,
  { provide: GAME_STORAGE, useExisting: MemoryGameStorage },
  MemoryRecordStorage,
  { provide: RECORD_STORAGE, useExisting: MemoryRecordStorage },
  MemoryLastTurnStorage,
  { provide: LAST_TURN_STORAGE, useExisting: MemoryLastTurnStorage },
  MemoryHistoryStorage,
  { provide: HISTORY_STORAGE, useExisting: MemoryHistoryStorage },
  // jsdom has no workers, so the past is played again on the spot.
  { provide: SEEK_PAST, useValue: seekAtOnce },
  { provide: SwUpdate, useValue: { isEnabled: false } },
];

/**
 * Hands the test world to the app as if it had been downloaded, and waits for a stored game to
 * resume or, with none, for the player to be asked for a country.
 */
export async function loadTestWorld(): Promise<void> {
  TestBed.inject(GameStore);
  TestBed.inject(WorldStore).loaded.set({
    world: TEST_WORLD,
    topology: squaresInARow(['brittany', 'normandy', 'bavaria', 'tyrol']),
  });
  await TestBed.inject(ApplicationRef).whenStable();
}

/** Loads the test world and starts a game as the player of France. */
export async function playTestGame(): Promise<void> {
  await loadTestWorld();
  TestBed.inject(GameStore).start('FRA');
  await TestBed.inject(ApplicationRef).whenStable();
}

/** Spends `percent` whole percent of the budget on `line`, as the treasury's card does. */
export function setShare(line: SharedLine, percent: number): void {
  TestBed.inject(SharesStore).set(line, percent);
}

/**
 * jsdom has no `<dialog>` behaviour; this stands in for just enough of it. As the specification
 * says, and as WebKit does, `close()` without a value (an Escape) keeps the last `returnValue`.
 * Nor does jsdom lay anything out, so what waits for its size to change is never told.
 */
export function stubDialogs(): void {
  (globalThis as Partial<typeof globalThis>).ResizeObserver ??= class implements ResizeObserver {
    observe = () => undefined;
    unobserve = () => undefined;
    disconnect = () => undefined;
  };
  const dialog = HTMLDialogElement.prototype as Partial<HTMLDialogElement>;
  dialog.showModal ??= function (this: HTMLDialogElement) {
    this.open = true;
  };
  dialog.close ??= function (this: HTMLDialogElement, returnValue?: string) {
    if (returnValue !== undefined) this.returnValue = returnValue;
    this.open = false;
    this.dispatchEvent(new Event('close'));
  };
}

/** A frame of a history that holds a budget with these lines, 0 on the others, and no country. */
export function frameWithBudget(
  turn: number,
  lines: Readonly<Partial<Record<BudgetLine, number>>>,
): HistoryFrame {
  return { turn, countries: {}, budget: BUDGET_LINES.map((line) => lines[line] ?? 0) };
}
