import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  endTurn,
  favourite,
  giveOrder,
  newGame,
  NO_SHARES,
  pastOf,
  recordFrame,
  recordTurn,
  SAVE_VERSION,
  setShares,
  startHistory,
  startRecord,
  toSave,
} from '@strategist/core';
import type { GameState } from '@strategist/core';
import { describe, expect, it } from 'vitest';

import { GameStore } from './game';
import { GAME_STORAGE } from './game-storage';
import { SEEK_PAST } from './past';
import type { SeekPast } from './past';
import {
  loadTestWorld,
  MemoryGameStorage,
  MemoryHistoryStorage,
  MemoryLastTurnStorage,
  MemoryRecordStorage,
  setShare,
  TEST_DEVICE,
  TEST_SEED,
  TEST_WORLD,
} from './testing';

async function start(saved?: unknown, savedRecord?: unknown, savedLastTurn?: unknown) {
  TestBed.configureTestingModule({ providers: TEST_DEVICE });
  const storage = TestBed.inject(MemoryGameStorage);
  const recordStorage = TestBed.inject(MemoryRecordStorage);
  const lastTurnStorage = TestBed.inject(MemoryLastTurnStorage);
  storage.saved = saved;
  recordStorage.saved = savedRecord;
  lastTurnStorage.saved = savedLastTurn;
  const game = TestBed.inject(GameStore);
  await loadTestWorld();
  return { game, storage, recordStorage, lastTurnStorage };
}

/** The turn the player ends in `played`, as the game stores it. */
const lastTurn = (played: GameState) => ({
  played: toSave(played),
  ended: toSave(endTurn(played, TEST_WORLD).state),
});

describe('GameStore', () => {
  it('asks for a country when nothing is stored, and saves nothing yet', async () => {
    const { game, storage } = await start();

    expect(game.state()).toBeUndefined();
    expect(game.choosing()).toBe(true);
    expect(game.droppedSave()).toBe(false);
    expect(storage.saved).toBeUndefined();
  });

  it('starts and saves a game as the chosen country', async () => {
    const { game, storage } = await start();

    game.start('DEU');

    expect(game.state()).toEqual(newGame(TEST_WORLD, 'DEU', TEST_SEED));
    expect(game.choosing()).toBe(false);
    await TestBed.inject(ApplicationRef).whenStable();
    expect(storage.saved).toEqual(toSave(newGame(TEST_WORLD, 'DEU', TEST_SEED)));
  });

  it('resumes the stored game', async () => {
    const stored = {
      turn: 5,
      country: 'FRA',
      wars: [{ sides: ['DEU', 'FRA'], calmSince: 2 }],
      relations: [
        {
          sides: ['DEU', 'FRA'],
          peaceSince: 5,
          grievance: 45,
          sharedEnemy: 0,
          gratitude: 0,
          missions: [0, 0],
        },
      ],
      missions: {},
      offers: [],
      offered: [],
      allianceOffers: [],
      allianceOffered: [],
      calls: [],
      pledges: [],
      petitions: [],
      asked: [],
      answered: [],
      seed: 9,
      countries: {
        FRA: {
          treasury: 12_345.6,
          shares: { welfare: 12, espionage: 0, culture: 15, training: 0 },
          espionage: 60.5,
          reputation: -12,
          culture: 0,
          welfare: 41.5,
          training: 12.5,
        },
        DEU: {
          treasury: 78.9,
          shares: NO_SHARES,
          espionage: 0,
          reputation: 0,
          culture: 0,
          welfare: 63,
          training: 0,
        },
        AUT: {
          treasury: 0,
          shares: NO_SHARES,
          espionage: 0,
          reputation: 0,
          culture: 0,
          welfare: 63,
          training: 0,
        },
      },
      ownership: { brittany: 'FRA', normandy: 'FRA', bavaria: 'DEU', tyrol: 'AUT' },
      population: { brittany: 3.5e6, normandy: 3.3e6, bavaria: 1.3e7, tyrol: 7.6e5 },
      army: { brittany: 13_600, normandy: 13_200, bavaria: 52_400, tyrol: 30_000 },
      abroad: {},
      orders: [],
      recruits: { normandy: 12 },
      disbanding: { brittany: 34 },
      forts: { normandy: 2, bavaria: 1 },
      fortifying: [],
      intel: { FRA: { bavaria: { turn: 3, soldiers: 40_000 } } },
      seenTraining: { FRA: { DEU: { turn: 3, level: 20.5 } } },
      taken: {},
      rebelling: {},
      joined: {},
      spoils: {},
      givenBack: [],
      warned: { DEU: 2 },
      nations: {
        brittany: { FRA: 1 },
        normandy: { FRA: 0.875, DEU: 0.125 },
        bavaria: { DEU: 0.9, FRA: 0.05, AUT: 0.05 },
        tyrol: { AUT: 0.95, DEU: 0.05 },
      },
      attitudes: {
        brittany: { FRA: 53 },
        normandy: { FRA: 53, DEU: 2 },
        bavaria: { DEU: 52 },
        tyrol: { AUT: 50 },
      },
    };
    const { game } = await start({ version: SAVE_VERSION, ...stored });

    expect(game.state()).toEqual(stored);
    expect(game.choosing()).toBe(false);
    expect(game.droppedSave()).toBe(false);
  });

  it('drops a stored game that does not fit, and says so until a game starts', async () => {
    const { game } = await start({
      version: SAVE_VERSION,
      turn: 5,
      country: 'FRA',
      population: {},
    });

    expect(game.state()).toBeUndefined();
    expect(game.choosing()).toBe(true);
    expect(game.droppedSave()).toBe(true);

    game.start('FRA');
    expect(game.droppedSave()).toBe(false);
  });

  it('keeps the saves in order when the storage is slow', async () => {
    const writes: number[] = [];
    TestBed.configureTestingModule({ providers: TEST_DEVICE });
    TestBed.overrideProvider(GAME_STORAGE, {
      useValue: {
        load: () => Promise.resolve(undefined),
        // The second turn's save is the slowest.
        save: ({ turn }: { turn: number }) =>
          new Promise<void>((resolve) =>
            setTimeout(
              () => {
                writes.push(turn);
                resolve();
              },
              turn === 2 ? 20 : 0,
            ),
          ),
      },
    });
    const game = TestBed.inject(GameStore);
    await loadTestWorld();

    game.start('FRA');
    game.endTurn();
    game.endTurn();
    await TestBed.inject(ApplicationRef).whenStable();

    expect(writes).toEqual([1, 2, 3]);
  });

  it('saves every turn, and keeps the save while a new game waits for its country', async () => {
    const { game, storage } = await start();
    game.start('FRA');

    game.endTurn();
    await TestBed.inject(ApplicationRef).whenStable();
    expect((storage.saved as { turn: number }).turn).toBe(2);

    game.newGame();
    await TestBed.inject(ApplicationRef).whenStable();
    expect(game.state()).toBeUndefined();
    expect(game.choosing()).toBe(true);
    expect((storage.saved as { turn: number }).turn).toBe(2);

    game.start('DEU');
    await TestBed.inject(ApplicationRef).whenStable();
    expect(storage.saved).toEqual(toSave(newGame(TEST_WORLD, 'DEU', TEST_SEED)));
  });

  it('saves an order and its calling back', async () => {
    const { game, storage } = await start();
    const order = { from: 'brittany', to: 'normandy', size: 6_800 };
    game.start('FRA');

    game.order(order);
    await TestBed.inject(ApplicationRef).whenStable();
    expect((storage.saved as { orders: unknown }).orders).toEqual([order]);

    game.cancelOrder('brittany', 'normandy');
    await TestBed.inject(ApplicationRef).whenStable();
    expect((storage.saved as { orders: unknown }).orders).toEqual([]);
  });

  it('saves a share of the budget, the others keeping theirs', async () => {
    const { game, storage } = await start();
    game.start('FRA');

    setShare('culture', 60);
    setShare('espionage', 34);
    expect(game.state()?.countries['FRA']?.shares).toEqual({
      welfare: 6,
      espionage: 34,
      culture: 60,
      training: 0,
    });
    setShare('welfare', 53);
    await TestBed.inject(ApplicationRef).whenStable();

    const shares = { welfare: 53, espionage: 34, culture: 60, training: 0 };
    expect(game.state()?.countries['FRA']?.shares).toEqual(shares);
    expect(storage.saved).toEqual(toSave(setShares(newGame(TEST_WORLD, 'FRA', TEST_SEED), shares)));
  });

  it('reports the battles of the turn just ended, until closed or a new game asks for a country', async () => {
    const { game } = await start();
    game.start('FRA');
    game.order({ from: 'normandy', to: 'bavaria', size: 13_200 });

    game.endTurn();
    expect(game.report()).toMatchObject({
      battles: [
        {
          region: 'bavaria',
          attacker: 'FRA',
          defender: 'DEU',
          attackers: 13_200,
          defenders: 52_400,
          attackersLeft: 0,
          defendersLeft: 52_400 - 7_040,
          captured: false,
          fort: 0,
          attackerStrength: 1,
          defenderStrength: 1.875,
          attackerTraining: 0,
          defenderTraining: 0,
        },
      ],
      declarations: [],
      warnings: [],
      peaceOffers: [],
      destroyed: [],
      peace: [],
      deserters: 0,
      cuts: [],
      risings: [],
      rebelBattles: [],
      brokenOff: [],
      closed: [],
      offered: [],
      answers: [],
      shifts: [],
      rebellions: [],
    });
    game.closeReport();
    expect(game.report()).toBeUndefined();

    game.endTurn();
    expect(game.report()?.battles.map(({ attacker, region }) => [attacker, region])).toEqual([
      ['DEU', 'normandy'],
    ]);
    game.newGame();
    expect(game.report()).toBeUndefined();
  });

  it('opens the report of the last turn again once closed, until the next turn or a new game', async () => {
    const { game } = await start();
    game.start('FRA');
    expect(game.hasReport()).toBe(false);
    game.order({ from: 'normandy', to: 'bavaria', size: 13_200 });
    game.endTurn();
    const told = game.report();
    expect(told?.battles).toHaveLength(1);

    game.toggleReport();
    expect(game.report()).toBeUndefined();
    expect(game.hasReport()).toBe(true);
    game.toggleReport();
    expect(game.report()).toBe(told);

    game.closeReport();
    game.endTurn();
    expect(game.report()?.battles.map(({ attacker }) => attacker)).toEqual(['DEU']);

    game.newGame();
    expect(game.hasReport()).toBe(false);
  });

  it('tells the report of the last turn again after a restart, closed until asked for', async () => {
    const played = giveOrder(newGame(TEST_WORLD, 'FRA', TEST_SEED), TEST_WORLD, {
      from: 'normandy',
      to: 'bavaria',
      size: 13_200,
    });
    const { state, battles } = endTurn(played, TEST_WORLD);
    // What the player has ordered since does not make it another turn.
    const since = giveOrder(
      setShares(state, { welfare: 6, espionage: 0, culture: 30, training: 0 }),
      TEST_WORLD,
      {
        from: 'brittany',
        to: 'normandy',
        size: 100,
      },
    );

    const { game } = await start(toSave(since), undefined, lastTurn(played));

    expect(game.state()).toEqual(since);
    expect(game.report()).toBeUndefined();
    expect(game.hasReport()).toBe(true);
    game.toggleReport();
    expect(game.report()?.battles).toEqual(battles);
  });

  it('saves the last turn as the player ended it and as it left the game', async () => {
    const { game, lastTurnStorage } = await start();
    game.start('FRA');
    game.order({ from: 'normandy', to: 'bavaria', size: 13_200 });
    const played = game.state();
    game.endTurn();
    setShare('culture', 30);
    await TestBed.inject(ApplicationRef).whenStable();

    expect(lastTurnStorage.saved).toEqual(played && lastTurn(played));
  });

  const attacking = giveOrder(newGame(TEST_WORLD, 'FRA', TEST_SEED), TEST_WORLD, {
    from: 'normandy',
    to: 'bavaria',
    size: 13_200,
  });
  const { ended } = lastTurn(attacking);
  it.each([
    ['none was kept', undefined],
    ['the one kept does not fit', { played: { version: 1 }, ended }],
    ['the one kept is not of a turn', 'a turn'],
    ['the one kept is of another game', lastTurn({ ...attacking, seed: 3 })],
    ['the one kept is of another turn', lastTurn({ ...attacking, turn: 2 })],
    [
      'the rules now end it otherwise',
      // Without the culture that has spread: the seed, the owners and the garrisons are the same.
      { played: toSave(attacking), ended: { ...ended, attitudes: attacking.attitudes } },
    ],
  ])('has no report of the last turn after a restart when %s', async (_, savedLastTurn) => {
    const { game } = await start(ended, undefined, savedLastTurn);

    expect(game.state()?.turn).toBe(2);
    expect(game.hasReport()).toBe(false);
  });

  it("reports the regions of the player's or next to one whose favourite changed", async () => {
    const fresh = newGame(TEST_WORLD, 'FRA', TEST_SEED);
    // Germany's culture, at peace, tips Normandy, the player's, and Tyrol, far from them.
    const close = { FRA: 50, DEU: 49.9 };
    const cultured = {
      treasury: 0,
      shares: { welfare: 0, espionage: 0, culture: 50, training: 0 },
      espionage: 0,
      reputation: 0,
      culture: 100,
      welfare: 63,
      training: 0,
    };
    const { game } = await start(
      toSave({
        ...fresh,
        turn: 2,
        countries: { ...fresh.countries, DEU: cultured },
        attitudes: { ...fresh.attitudes, normandy: close, tyrol: { AUT: 50, DEU: 49.9 } },
      }),
    );

    game.endTurn();

    expect(favourite(game.state() ?? fresh, 'tyrol')).toBe('DEU');
    expect(game.report()?.shifts).toEqual([
      { region: 'normandy', country: 'DEU', previous: 'FRA' },
    ]);
  });

  it("reports the player's deserters, and after a quiet turn what it changed alone", async () => {
    const fresh = newGame(TEST_WORLD, 'FRA', TEST_SEED);
    const { game } = await start(
      toSave({
        ...fresh,
        countries: {
          ...fresh.countries,
          FRA: {
            treasury: 0,
            shares: NO_SHARES,
            espionage: 0,
            reputation: 0,
            culture: 0,
            welfare: 63,
            training: 0,
          },
        },
        // On the border, so that what desertion leaves there still gives Germany no target.
        army: { ...fresh.army, normandy: 1_000_000 },
      }),
    );

    // 6,857,452 coins of taxes and trade against 10,136,000 of upkeep: 327,855 soldiers go unpaid.
    game.endTurn();
    const quiet = {
      battles: [],
      declarations: [],
      warnings: [],
      peaceOffers: [],
      destroyed: [],
      peace: [],
      deserters: 0,
      cuts: [],
      risings: [],
      rebelBattles: [],
      brokenOff: [],
      closed: [],
      offered: [],
      answers: [],
      shifts: [],
      rebellions: [],
    };
    expect(game.report()).toMatchObject({ ...quiet, deserters: 327_855 });
    expect(game.report()?.changes.army.causes.deserted).toBe(-327_855);

    game.closeReport();
    game.endTurn();
    expect(game.report()).toMatchObject(quiet);
    expect(game.report()?.changes.army.causes.deserted).toBe(0);
  });

  it('reports a declaration of war on a turn without battles', async () => {
    const fresh = newGame(TEST_WORLD, 'FRA', TEST_SEED);
    // Half of Bavaria's 52,400 outnumbers Normandy's 1,000 at their strength, and seed 10 draws a war.
    const { game } = await start(
      toSave({ ...fresh, seed: 10, army: { ...fresh.army, normandy: 1_000 } }),
    );

    game.endTurn();
    expect(game.report()).toMatchObject({
      battles: [],
      declarations: [{ country: 'DEU', enemy: 'FRA' }],
      warnings: [],
      peaceOffers: [],
      destroyed: [],
      peace: [],
      deserters: 0,
      cuts: [],
      risings: [],
      rebelBattles: [],
      brokenOff: [],
      closed: [],
      offered: [],
      answers: [],
      shifts: [],
      rebellions: [],
    });
  });

  it('reports a war between two other countries on a turn without anything else', async () => {
    const fresh = newGame(TEST_WORLD, 'FRA', TEST_SEED);
    const poor = {
      treasury: 0,
      shares: NO_SHARES,
      espionage: 0,
      reputation: 0,
      culture: 0,
      welfare: 63,
      training: 0,
    };
    // Half of Bavaria's 52,400 outnumbers Tyrol's 1,000, which Austria has no coins to raise, and
    // seed 22 rolls a war.
    const { game } = await start(
      toSave({
        ...fresh,
        seed: 22,
        countries: { ...fresh.countries, AUT: poor },
        army: { ...fresh.army, tyrol: 1_000 },
      }),
    );

    game.endTurn();
    expect(game.report()).toMatchObject({
      battles: [],
      declarations: [{ country: 'DEU', enemy: 'AUT' }],
      warnings: [],
      peaceOffers: [],
      destroyed: [],
      peace: [],
      deserters: 0,
      cuts: [],
      risings: [],
      rebelBattles: [],
      brokenOff: [],
      closed: [],
      offered: [],
      answers: [],
      shifts: [],
      rebellions: [],
    });
  });

  it("reports a rising against the player's garrison, and none of others", async () => {
    const fresh = newGame(TEST_WORLD, 'FRA', TEST_SEED);
    // France holds Bavaria, taken last turn, against its 13,100 partisans; Austria Normandy against
    // France's 3,300; Germany holds Tyrol, so that it holds a region.
    const { game } = await start(
      toSave({
        ...fresh,
        turn: 3,
        ownership: { brittany: 'FRA', normandy: 'AUT', bavaria: 'FRA', tyrol: 'DEU' },
        army: { ...fresh.army, normandy: 100_000, bavaria: 100_000 },
        taken: { normandy: 2, bavaria: 2 },
      }),
    );

    game.endTurn();
    expect(game.report()?.risings).toMatchObject([
      { region: 'bavaria', attacker: 'DEU', defender: 'FRA', captured: false },
    ]);
  });

  it('reports a region of the player its partisans take back, and not a rising of theirs that fails', async () => {
    const fresh = newGame(TEST_WORLD, 'FRA', TEST_SEED);
    const poor = {
      treasury: 0,
      shares: NO_SHARES,
      espionage: 0,
      reputation: 0,
      culture: 0,
      welfare: 63,
      training: 0,
    };
    // Austria holds Normandy with 1,000 soldiers, worth 1,500 against France's 3,300 partisans, and
    // Brittany with 100,000.
    const { game } = await start(
      toSave({
        ...fresh,
        turn: 3,
        countries: { ...fresh.countries, AUT: poor },
        ownership: { ...fresh.ownership, brittany: 'AUT', normandy: 'AUT', bavaria: 'FRA' },
        army: { ...fresh.army, brittany: 100_000, normandy: 1_000, bavaria: 100_000 },
        taken: { brittany: 2, normandy: 2 },
      }),
    );

    game.endTurn();
    expect(game.report()?.risings).toMatchObject([
      { region: 'normandy', attacker: 'FRA', defender: 'AUT', captured: true },
    ]);
  });

  it('reports a country another destroys, but not the battle in which it fell', async () => {
    const fresh = newGame(TEST_WORLD, 'FRA', TEST_SEED);
    // Half of Bavaria's 52,400 outnumbers Tyrol's 1,000 at their strength.
    const { game } = await start(
      toSave({
        ...fresh,
        turn: 2,
        wars: [{ sides: ['AUT', 'DEU'], calmSince: 2 }],
        army: { ...fresh.army, tyrol: 1_000 },
      }),
    );

    game.endTurn();
    expect(game.state()?.ownership.tyrol).toBe('DEU');
    expect(game.report()).toMatchObject({
      battles: [],
      declarations: [],
      warnings: [],
      peaceOffers: [],
      destroyed: ['AUT'],
      peace: [],
      deserters: 0,
      cuts: [],
      risings: [],
      rebelBattles: [],
      brokenOff: [],
      closed: [],
      offered: [],
      answers: [],
      shifts: [],
      rebellions: [],
    });
  });

  it('reports a rebellion for the player that a third country broke off by taking the region', async () => {
    const fresh = newGame(TEST_WORLD, 'FRA', TEST_SEED);
    // Austria takes Bavaria, which rebels to join France, and France fights for nothing.
    const state: GameState = {
      ...fresh,
      turn: 2,
      wars: [{ sides: ['AUT', 'DEU'], calmSince: 2 }],
      army: { ...fresh.army, bavaria: 100, tyrol: 100_000 },
      attitudes: { ...fresh.attitudes, bavaria: { FRA: 60, DEU: 50 } },
      rebelling: { bavaria: 'FRA' },
      intel: { AUT: { bavaria: { turn: 1, soldiers: 100 } } },
    };
    const { game } = await start(toSave(state));
    game.endTurn();

    expect(game.state()?.ownership.bavaria).toBe('AUT');
    expect(game.report()).toMatchObject({
      battles: [],
      rebelBattles: [],
      brokenOff: [{ region: 'bavaria', country: 'FRA', holder: 'AUT', orphaned: false }],
      closed: [],
      offered: [],
      answers: [],
    });
  });

  it("reports a rebellion for the player or in the player's region, and none between others", async () => {
    const fresh = newGame(TEST_WORLD, 'FRA', TEST_SEED);
    const poor = {
      treasury: 0,
      shares: NO_SHARES,
      espionage: 0,
      reputation: 0,
      culture: 0,
      welfare: 63,
      training: 0,
    };
    /** The rebellions the report tells after a turn. */
    const told = async (state: GameState) => {
      const { game } = await start(toSave(state));
      game.endTurn();
      return game.report()?.rebellions;
    };
    // France holds Bavaria, whose people like Germany best and may rebel to join it in Tyrol, and
    // Germany's reputation is the better; seed 13 makes them.
    const ours: GameState = {
      ...fresh,
      turn: 3,
      seed: 13,
      countries: { FRA: { ...poor, reputation: -50 }, DEU: poor, AUT: poor },
      ownership: { brittany: 'FRA', normandy: 'FRA', bavaria: 'FRA', tyrol: 'DEU' },
      attitudes: { ...fresh.attitudes, tyrol: { DEU: 50 } },
      army: { brittany: 0, normandy: 0, bavaria: 100_000, tyrol: 0 },
    };

    expect(await told(ours)).toEqual([{ region: 'bavaria', country: 'DEU', holder: 'FRA' }]);
    TestBed.resetTestingModule();
    // The same rebellion against Austria is no business of the player's.
    const calm: GameState = {
      ...ours,
      countries: { FRA: poor, DEU: poor, AUT: { ...poor, reputation: -50 } },
      ownership: { ...ours.ownership, bavaria: 'AUT' },
    };
    const theirs = Array.from({ length: 50 }, (_, seed) => ({ ...calm, seed })).find(
      (state) => endTurn(state, TEST_WORLD).rebellions.length === 1,
    );
    if (!theirs) throw new Error('Bavaria rebels under some seed');
    expect((await told(theirs)) ?? []).toEqual([]);

    /** The regions whose rebellion the report tells the end of, once one there is fought. */
    const fought = async (state: GameState) => {
      TestBed.resetTestingModule();
      const { game } = await start(toSave({ ...state, rebelling: { bavaria: 'DEU' } }));
      game.endTurn();
      return game.report()?.rebelBattles.map(({ region }) => region) ?? [];
    };
    expect(await fought(ours)).toEqual(['bavaria']);
    expect(await fought(theirs)).toEqual([]);
  });

  it.each([
    ['fallen once the player has lost every region', 'DEU', 'fallen'],
    ['victorious once the player holds every region', 'FRA', 'victory'],
  ] as const)('knows the game has ended: %s', async (_, owner, outcome) => {
    const fresh = newGame(TEST_WORLD, 'FRA', TEST_SEED);
    const { game } = await start(
      toSave({
        ...fresh,
        ownership: { brittany: owner, normandy: owner, bavaria: owner, tyrol: owner },
      }),
    );

    expect(game.outcome()).toBe(outcome);
  });

  it('knows the game goes on while the player holds some regions but not every one', async () => {
    const { game } = await start();
    game.start('FRA');

    expect(game.outcome()).toBeUndefined();
  });

  it('records a new game from its first turn, and each turn as the player ends it', async () => {
    const { game, recordStorage } = await start();
    const order = { from: 'brittany', to: 'normandy', size: 6_800 };
    game.start('FRA');
    const first = game.state();
    expect(game.record()).toEqual(first && startRecord(first, 'dev'));

    game.order(order);
    const ordered = game.state();
    game.endTurn();
    const ended = game.state();
    await TestBed.inject(ApplicationRef).whenStable();

    const recorded =
      first && ordered && ended && recordTurn(startRecord(first, 'dev'), ordered, ended);
    expect(game.record()).toEqual(recorded);
    expect(recordStorage.saved).toEqual(recorded);
  });

  it('resumes the record of the stored game, which ends on its turn and seed', async () => {
    const fresh = newGame(TEST_WORLD, 'FRA', TEST_SEED);
    const ended = endTurn(fresh, TEST_WORLD).state;
    const record = recordTurn(startRecord(fresh, 'dev'), fresh, ended);

    const { game } = await start(toSave(ended), JSON.parse(JSON.stringify(record)));

    expect(game.record()).toEqual(record);
  });

  it('goes on with the record of the stored game in a new part on another build', async () => {
    const fresh = newGame(TEST_WORLD, 'FRA', TEST_SEED);
    const ended = endTurn(fresh, TEST_WORLD).state;
    const record = recordTurn(startRecord(fresh, 'abc123'), fresh, ended);

    const { game } = await start(toSave(ended), JSON.parse(JSON.stringify(record)));

    expect(game.record()?.parts).toEqual([
      ...record.parts,
      { commit: 'dev', start: toSave(ended), turns: [] },
    ]);
  });

  it.each([
    ['none was kept', undefined],
    ['the one kept is of another country', startRecord(newGame(TEST_WORLD, 'DEU', 3), 'dev')],
    [
      'the one kept is of another game of the country',
      startRecord({ ...newGame(TEST_WORLD, 'FRA', 3), turn: 5 }, 'dev'),
    ],
    ['the one kept does not fit the world', { version: 1, parts: [] }],
  ])('records a resumed game from its turn when %s', async (_, savedRecord) => {
    const stored = { ...newGame(TEST_WORLD, 'FRA', TEST_SEED), turn: 5 };
    const { game, recordStorage } = await start(toSave(stored), savedRecord);
    await TestBed.inject(ApplicationRef).whenStable();

    expect(game.record()).toEqual(startRecord(stored, 'dev'));
    expect(recordStorage.saved).toEqual(startRecord(stored, 'dev'));
  });

  it('keeps the record stored while a new game waits for its country, and replaces it once one starts', async () => {
    const { game, recordStorage } = await start();
    game.start('FRA');
    game.endTurn();
    await TestBed.inject(ApplicationRef).whenStable();
    const kept = recordStorage.saved;

    game.newGame();
    await TestBed.inject(ApplicationRef).whenStable();
    expect(game.record()).toBeUndefined();
    expect(recordStorage.saved).toBe(kept);

    game.start('DEU');
    await TestBed.inject(ApplicationRef).whenStable();
    expect(recordStorage.saved).toEqual(startRecord(newGame(TEST_WORLD, 'DEU', TEST_SEED), 'dev'));
  });

  it('keeps the history of the game, a frame a turn, and starts another with a new game', async () => {
    const { game } = await start();
    const historyStorage = TestBed.inject(MemoryHistoryStorage);
    game.start('FRA');
    const first = game.state();
    expect(game.history()).toEqual(first && startHistory(first));

    game.endTurn();
    await TestBed.inject(ApplicationRef).whenStable();
    expect(game.history()?.frames.map(({ turn }) => turn)).toEqual([1, 2]);
    const history = first && recordFrame(startHistory(first), endTurn(first, TEST_WORLD));
    expect(game.history()).toEqual(history);
    expect(historyStorage.saved).toEqual(history);

    game.newGame();
    expect(game.history()).toBeUndefined();
    game.start('DEU');
    expect(game.history()?.frames).toHaveLength(1);
  });

  it.each([
    ['goes on with the history of the stored game', true, [1, 2]],
    ['starts a history on the turn of a game stored without one', false, [2]],
  ])('%s', async (_, kept, turns) => {
    const fresh = newGame(TEST_WORLD, 'FRA', 3);
    const turn = endTurn(fresh, TEST_WORLD);
    const history = recordFrame(startHistory(fresh), turn);
    TestBed.configureTestingModule({ providers: TEST_DEVICE });
    TestBed.inject(MemoryGameStorage).saved = toSave(turn.state);
    if (kept) TestBed.inject(MemoryHistoryStorage).saved = JSON.parse(JSON.stringify(history));

    await loadTestWorld();

    const resumed = TestBed.inject(GameStore).history();
    expect(resumed?.frames.map(({ turn }) => turn)).toEqual(turns);
    expect(resumed?.frames.at(-1)).toEqual(history.frames.at(-1));
  });

  describe('with a history that lacks turns of its record', () => {
    /** France three turns on, its history as a build that kept no budgets left it. */
    const stored = () => {
      let state = newGame(TEST_WORLD, 'FRA', 3);
      let record = startRecord(state, 'dev');
      let whole = startHistory(state);
      for (let played = 0; played < 3; played++) {
        const turn = endTurn(state, TEST_WORLD);
        record = recordTurn(record, state, turn.state);
        whole = recordFrame(whole, turn);
        state = turn.state;
      }
      const frames = whole.frames.map(({ turn, countries }) => ({ turn, countries }));
      return { state, record, whole, history: { ...whole, frames } };
    };

    /** Resumes that game, its past sought by `seek`. */
    const resume = async (seek: SeekPast) => {
      const { state, record, whole, history } = stored();
      TestBed.configureTestingModule({
        providers: [...TEST_DEVICE, { provide: SEEK_PAST, useValue: seek }],
      });
      TestBed.inject(MemoryGameStorage).saved = toSave(state);
      TestBed.inject(MemoryRecordStorage).saved = JSON.parse(JSON.stringify(record));
      TestBed.inject(MemoryHistoryStorage).saved = JSON.parse(JSON.stringify(history));
      await loadTestWorld();
      return { game: TestBed.inject(GameStore), whole };
    };

    /** A search that waits to be told how far it is and when it is over. */
    const slowly = () => {
      const { promise, resolve } = Promise.withResolvers<undefined>();
      let tell: (percent: number) => void = () => undefined;
      const seek: SeekPast = async ({ world, record }, onPercent) => {
        tell = onPercent;
        await promise;
        return pastOf(world, record);
      };
      const finish = async () => {
        resolve(undefined);
        await new Promise((done) => setTimeout(done));
        await TestBed.inject(ApplicationRef).whenStable();
      };
      return {
        seek,
        finish,
        tell: (percent: number) => {
          tell(percent);
        },
      };
    };

    it('gives it them, and stores it so that they are sought no more', async () => {
      const { seek, finish, tell } = slowly();
      const { game, whole } = await resume(seek);
      expect(game.restored()).toBe(0);
      tell(40);
      expect(game.restored()).toBe(40);

      await finish();

      expect(game.restored()).toBeUndefined();
      expect(game.history()?.frames).toEqual(whole.frames);
      expect(TestBed.inject(MemoryHistoryStorage).saved).toEqual({ ...whole, pastSought: true });
    });

    it('keeps the turns the player has ended meanwhile', async () => {
      const { seek, finish } = slowly();
      const { game, whole } = await resume(seek);
      game.endTurn();
      const [, last] = game.history()?.frames.slice(-2) ?? [];

      await finish();

      expect(game.history()?.frames.slice(0, 3)).toEqual(whole.frames.slice(0, 3));
      expect(game.history()?.frames.at(-1)).toEqual(last);
      expect(game.history()?.frames.every(({ budget }, index) => budget || index === 4)).toBe(true);
    });

    it('gives none of them to another game begun meanwhile', async () => {
      const { seek, finish } = slowly();
      const { game } = await resume(seek);
      game.newGame();
      game.start('DEU');
      const history = game.history();
      expect(game.restored()).toBeUndefined();

      await finish();

      expect(game.history()).toBe(history);
    });
  });
});
