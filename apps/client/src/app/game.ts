import {
  ErrorHandler,
  Injectable,
  InjectionToken,
  PendingTasks,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import {
  answerCall,
  borderRegions,
  callForHelp,
  cancelFortify,
  cancelOrder,
  closeBorders,
  consent,
  declinePetition,
  endTurn,
  fortify,
  fromHistory,
  fromRecord,
  fromSave,
  handOver,
  giveOrder,
  isDefeated,
  isVictorious,
  lacksPast,
  leaveAlliance,
  makePeace,
  newGame,
  NO_SHARES,
  offerAlliance,
  offerBorders,
  peaceOffers,
  recordFrame,
  recordTurn,
  resumeHistory,
  resumeRecord,
  setMission,
  setDisbanding,
  setRecruitment,
  setShares,
  SHARED_LINES,
  startHistory,
  startRecord,
  toSave,
  turnChanges,
  withdrawAllianceOffer,
  withdrawCall,
  withdrawOffer,
  withPast,
} from '@strategist/core';
import type {
  Battle,
  CountryId,
  GameHistory,
  GameRecord,
  GameState,
  Help,
  Order,
  RecordPart,
  RegionId,
  Seed,
  SharedLine,
  Shares,
  Turn,
  TurnChanges,
  World,
} from '@strategist/core';

import { GAME_STORAGE, HISTORY_STORAGE, LAST_TURN_STORAGE, RECORD_STORAGE } from './game-storage';
import { SEEK_PAST } from './past';
import { WorldStore } from './world';

/** Draws the seed of a new game; a token so that tests can play the same game every time. */
export const DRAW_SEED = new InjectionToken<() => Seed>('draw seed', {
  factory: () => () => Math.floor(Math.random() * 2 ** 32),
});

/** Set by the build to the commit it builds; absent from the dev server and the tests. */
declare const BUILD_COMMIT: string | undefined;

/** The commit the client was built from, which a game record names; `dev` outside a build. */
export const COMMIT = new InjectionToken<string>('commit', {
  factory: () => (typeof BUILD_COMMIT === 'string' ? BUILD_COMMIT : 'dev'),
});

/**
 * A rebellion that ended without its battle: the region, the country it was for, whoever holds the
 * region now, and whether that country is destroyed.
 */
export interface BrokenRebellion {
  readonly region: RegionId;
  readonly country: CountryId;
  readonly holder: CountryId;
  readonly orphaned: boolean;
}

/** A share of the budget that a turn lowered, in percent. */
export interface ShareCut {
  readonly line: SharedLine;
  readonly from: number;
  readonly to: number;
}

/**
 * What a turn tells the player: what it changed, the shares of the budget that gave way, the wars
 * declared, those the player's spies warn of, the player's battles, the risings against the
 * player's garrisons and those of the player's partisans that won a region, the wars the orders of
 * others began, the player's orders an army that came first had dropped, the regions an ally won
 * whose people like the player best, those another country handed over to the player, the regions of the
 * player's or next to one, as the turn left them, whose favourite changed, the rebellions for the
 * player or in a region of the player's as they begin and their battles, the countries destroyed and
 * those that rose again,
 * the wars ended in peace, the enemies that offer it to the player, the answers to the player's
 * offers of open borders, the countries that closed theirs or offer to open them, the same of
 * alliances, what came of the calls for help between the player and others, the countries that joined
 * another, the soldiers deserted.
 */
export type Report = {
  readonly changes: TurnChanges;
  readonly brokenOff: readonly BrokenRebellion[];
  /** The countries that closed their borders with the player. */
  readonly closed: readonly CountryId[];
  /** The countries that offer the player open borders. */
  readonly offered: readonly CountryId[];
  /** The allies that left the player. */
  readonly allianceLeft: readonly CountryId[];
  /** The countries that offer the player an alliance. */
  readonly allianceOffered: readonly CountryId[];
  /** The enemies that offer the player peace. */
  readonly peaceOffers: readonly CountryId[];
  /** The shares of the player's budget the treasury could no longer pay for. */
  readonly cuts: readonly ShareCut[];
} & Pick<
  Turn,
  | 'battles'
  | 'risings'
  | 'rebelBattles'
  | 'shifts'
  | 'rebellions'
  | 'declarations'
  | 'warsBegun'
  | 'forestalled'
  | 'freed'
  | 'handed'
  | 'warnings'
  | 'destroyed'
  | 'revived'
  | 'peace'
  | 'answers'
  | 'allianceAnswers'
  | 'helpAnswers'
  | 'joined'
  | 'failures'
  | 'unanswered'
  | 'deserted'
  | 'joinings'
  | 'postponed'
  | 'deserters'
>;

/**
 * The game in progress: resumed from storage when a world loads, started once the player has chosen
 * a country, and saved after every change; its record and its history, saved after every turn; and
 * the report of its last turn, told again on resuming by playing that turn again. A history that
 * lacks turns its record has gets them while the player plays on.
 */
@Injectable({ providedIn: 'root' })
export class GameStore {
  private readonly world = inject(WorldStore);
  private readonly storage = inject(GAME_STORAGE);
  private readonly recordStorage = inject(RECORD_STORAGE);
  private readonly lastTurnStorage = inject(LAST_TURN_STORAGE);
  private readonly historyStorage = inject(HISTORY_STORAGE);
  private readonly commit = inject(COMMIT);
  private readonly pendingTasks = inject(PendingTasks);
  private readonly errorHandler = inject(ErrorHandler);
  private readonly drawSeed = inject(DRAW_SEED);
  private readonly seekPast = inject(SEEK_PAST);
  private readonly game = signal<GameState | undefined>(undefined);
  private readonly gameRecord = signal<GameRecord | undefined>(undefined);
  private readonly gameHistory = signal<GameHistory | undefined>(undefined);
  private readonly lastReport = signal<Report | undefined>(undefined);
  private readonly readingReport = signal(false);
  private readonly askingForCountry = signal(false);
  private readonly dropped = signal(false);
  private readonly seeking = signal<
    { readonly game: RecordPart['start']; readonly percent: number } | undefined
  >(undefined);
  /** The saves in flight, one after another, so that a slow storage cannot keep an older game. */
  private saving = Promise.resolve();

  readonly state = this.game.asReadonly();
  /**
   * The record of the game in progress, from its first turn, or from the turn it was resumed on when
   * no record of it was kept; a new part begins each time the game resumes on another build.
   */
  readonly record = this.gameRecord.asReadonly();
  /**
   * Where the countries stood on the turns of the game in progress, from its first turn, or from the
   * turn it was resumed on when no history of it was kept.
   */
  readonly history = this.gameHistory.asReadonly();
  /** How many percent of the turns its history lacks are played again, while they are. */
  readonly restored = computed(() => {
    const seeking = this.seeking();
    return seeking && this.isStillOn(seeking.game) ? seeking.percent : undefined;
  });
  /** The country the player governs, while a game is on. */
  readonly country = computed(() => {
    const id = this.game()?.country;
    return id === undefined ? undefined : this.world.loaded()?.world.countries.get(id);
  });
  /** The owner of every region: the game's, or the scenario's before a game starts. */
  readonly ownership = computed(
    () => {
      const state = this.game();
      return state
        ? new Map(Object.entries(state.ownership))
        : this.world.loaded()?.world.ownership;
    },
    // Only a battle changes the map, so an order or a turn without one keeps the renderer's borders.
    { equal: sameOwners },
  );
  /** Whether a turn has ended whose report can be told. */
  readonly hasReport = computed(() => this.lastReport() !== undefined);
  /**
   * What the last turn has to tell while the player reads it: from the turn's end, or from opening
   * it again, until they close it.
   */
  readonly report = computed(() => (this.readingReport() ? this.lastReport() : undefined));
  /**
   * How the game has ended, if it has: the player's country fallen, every region lost, or
   * victorious, every region held.
   */
  readonly outcome = computed((): 'fallen' | 'victory' | undefined => {
    const state = this.game();
    if (state === undefined) return undefined;
    if (isDefeated(state)) return 'fallen';
    return isVictorious(state) ? 'victory' : undefined;
  });
  /** Whether the player is choosing a country for a new game; there is no game meanwhile. */
  readonly choosing = this.askingForCountry.asReadonly();
  /** Whether a stored game did not fit; starting a game clears it. */
  readonly droppedSave = this.dropped.asReadonly();

  constructor() {
    effect(() => {
      const loaded = this.world.loaded();
      if (loaded) this.pendingTasks.run(() => this.resume(loaded.world));
    });
  }

  /** Starts a game as the player of `country`. */
  start(country: CountryId): void {
    const loaded = this.world.loaded();
    if (!loaded) return;
    const state = newGame(loaded.world, country, this.drawSeed());
    this.play(state, {
      record: startRecord(state, this.commit),
      history: startHistory(state),
    });
  }

  endTurn(): void {
    const state = this.game();
    const loaded = this.world.loaded();
    if (!state || !loaded) return;
    const record = this.gameRecord();
    const history = this.gameHistory();
    const turn = endTurn(state, loaded.world);
    this.play(turn.state, {
      record: record && recordTurn(record, state, turn.state),
      history: history && recordFrame(history, turn),
      played: state,
    });
    this.lastReport.set(reportOf(state, turn, loaded.world));
    this.readingReport.set(true);
  }

  /** Opens the report of the last turn, or closes it. */
  toggleReport(): void {
    this.readingReport.update((reading) => !reading);
  }

  closeReport(): void {
    this.readingReport.set(false);
  }

  /** Queues a detachment; the order must follow the rules, as `orderTargets` gives them. */
  order(order: Order): void {
    const state = this.game();
    const loaded = this.world.loaded();
    if (state && loaded) this.play(giveOrder(state, loaded.world, order));
  }

  /** Drops the order on the route. */
  cancelOrder(from: RegionId, to: RegionId): void {
    const state = this.game();
    if (state) this.play(cancelOrder(state, from, to));
  }

  /** Orders `size` recruits in the player's `region`, 0 cancelling it, as `recruitable` allows. */
  recruit(region: RegionId, size: number): void {
    const state = this.game();
    if (state) this.play(setRecruitment(state, region, size));
  }

  /** Sends `size` soldiers of the player's `region` home, 0 cancelling it, as `disbandable` allows. */
  disband(region: RegionId, size: number): void {
    const state = this.game();
    if (state) this.play(setDisbanding(state, region, size));
  }

  /** Orders the fort of the player's `region` to rise a level, as `nextFort` and the treasury allow. */
  fortify(region: RegionId): void {
    const state = this.game();
    if (state) this.play(fortify(state, region));
  }

  /** Drops the order to raise the fort of `region`. */
  cancelFortify(region: RegionId): void {
    const state = this.game();
    if (state) this.play(cancelFortify(state, region));
  }

  /** Spends the budget by `shares` each turn, which `areShares` must take. */
  setShares(shares: Shares): void {
    const state = this.game();
    if (state) this.play(setShares(state, shares));
  }

  /**
   * Sends the player's mission to `country`, which `mayVisit` must allow, or recalls it with none.
   */
  setMission(country: CountryId | undefined): void {
    const state = this.game();
    const loaded = this.world.loaded();
    if (state && loaded) this.play(setMission(state, loaded.world, country));
  }

  /** Makes peace with `country`, which `turnsToPeace` must give 0. */
  makePeace(country: CountryId): void {
    const state = this.game();
    if (state) this.play(makePeace(state, country));
  }

  /** Offers `country`, with which the player `maySign`, open borders, which it answers as the turn ends. */
  offerBorders(country: CountryId): void {
    const state = this.game();
    const loaded = this.world.loaded();
    if (state && loaded) this.play(offerBorders(state, loaded.world, country));
  }

  /** Takes the offer to `country` back. */
  withdrawOffer(country: CountryId): void {
    const state = this.game();
    if (state) this.play(withdrawOffer(state, country));
  }

  /** Closes the player's borders with `country`, which must be open. */
  closeBorders(country: CountryId): void {
    const state = this.game();
    if (state) this.play(closeBorders(state, country));
  }

  /** Offers `country`, with which the player `mayAlly`, an alliance, which it answers as the turn ends. */
  offerAlliance(country: CountryId): void {
    const state = this.game();
    const loaded = this.world.loaded();
    if (state && loaded) this.play(offerAlliance(state, loaded.world, country));
  }

  /** Takes the offer of an alliance to `country` back. */
  withdrawAllianceOffer(country: CountryId): void {
    const state = this.game();
    if (state) this.play(withdrawAllianceOffer(state, country));
  }

  /** Leaves the player's alliance with `country`, which must stand. */
  leaveAlliance(country: CountryId): void {
    const state = this.game();
    if (state) this.play(leaveAlliance(state, country));
  }

  /** Calls a country to the player's help, which `enemyToCallAgainst` must allow; it answers as the turn ends. */
  callForHelp(help: Help): void {
    const state = this.game();
    const loaded = this.world.loaded();
    if (state && loaded) this.play(callForHelp(state, loaded.world, help));
  }

  /** Takes the call to `country` back. */
  withdrawCall(country: CountryId): void {
    const state = this.game();
    if (state) this.play(withdrawCall(state, country));
  }

  /** Answers the call of `country`, which the player must `mayAgree` to if they do. */
  answerCall(country: CountryId, agreed: boolean): void {
    const state = this.game();
    if (state) this.play(answerCall(state, country, agreed));
  }

  /** Agrees to take `country` in as the turn ends, or takes that back. */
  consent(country: CountryId, agreed: boolean): void {
    const state = this.game();
    if (state) this.play(consent(state, country, agreed));
  }

  /** Refuses to take `country` in. */
  declinePetition(country: CountryId): void {
    const state = this.game();
    if (state) this.play(declinePetition(state, country));
  }

  /** Hands the player's `region` over to `to`, one of its `heirsOf`. */
  handOver(region: RegionId, to: CountryId): void {
    const state = this.game();
    const loaded = this.world.loaded();
    if (state && loaded) this.play(handOver(state, loaded.world, region, to));
  }

  /**
   * Goes back to choosing a country. The game and its record stay saved until the next one starts.
   * Does nothing before the game has started, so that resuming cannot undo it.
   */
  newGame(): void {
    if (!this.game()) return;
    this.game.set(undefined);
    this.gameRecord.set(undefined);
    this.gameHistory.set(undefined);
    this.lastReport.set(undefined);
    this.askingForCountry.set(true);
  }

  private async resume(world: World): Promise<void> {
    const [saved, savedRecord, savedLastTurn, savedHistory] = await Promise.all([
      this.storage.load(),
      this.recordStorage.load(),
      this.lastTurnStorage.load(),
      this.historyStorage.load(),
    ]);
    const restored = saved === undefined ? undefined : fromSave(world, saved);
    if (restored) {
      this.play(restored, {
        record: resumeRecord(fromRecord(world, savedRecord), restored, this.commit),
        history: resumeHistory(fromHistory(world, savedHistory), restored),
      });
      this.lastReport.set(retoldReport(world, savedLastTurn, restored));
      void this.restorePast(world);
      return;
    }
    this.askingForCountry.set(true);
    this.dropped.set(saved !== undefined);
  }

  /** Gives the history of the game the turns it lacks, once, from the record of the game. */
  private async restorePast(world: World): Promise<void> {
    const record = this.gameRecord();
    const history = this.gameHistory();
    if (!record || !history || !lacksPast(history, record)) return;
    const game = record.parts[0]?.start;
    if (!game) return;
    try {
      this.seeking.set({ game, percent: 0 });
      const past = await this.seekPast({ world, record }, (percent) => {
        this.seeking.set({ game, percent });
      });
      // The player may have gone on meanwhile, or left the game for another.
      const state = this.game();
      const now = this.gameHistory();
      if (state && now && this.isStillOn(game)) this.play(state, { history: withPast(now, past) });
    } catch (error) {
      this.errorHandler.handleError(error);
    } finally {
      this.seeking.set(undefined);
    }
  }

  /** Whether the record of the game being played begins with `start`, that very object. */
  private isStillOn(start: RecordPart['start']): boolean {
    return this.gameRecord()?.parts[0]?.start === start;
  }

  /**
   * Moves the game on to `state`, and its record and its history on when they change; `played` is
   * the game as the player ended the turn, when one has ended.
   */
  private play(
    state: GameState,
    {
      record,
      history,
      played,
    }: {
      record?: GameRecord | undefined;
      history?: GameHistory | undefined;
      played?: GameState;
    } = {},
  ): void {
    this.game.set(state);
    if (record) this.gameRecord.set(record);
    if (history) this.gameHistory.set(history);
    this.askingForCountry.set(false);
    this.dropped.set(false);
    const save = toSave(state);
    this.saving = this.saving
      .then(async () => {
        await this.storage.save(save);
        if (record) await this.recordStorage.save(record);
        if (played) await this.lastTurnStorage.save({ played: toSave(played), ended: save });
        // The last, so that a storage that fills up goes without the charts first.
        if (history) await this.historyStorage.save(history);
      })
      .catch((error: unknown) => {
        this.errorHandler.handleError(error);
      });
    this.pendingTasks.run(() => this.saving);
  }
}

/** What `turn`, played from `played`, tells the player. */
function reportOf(played: GameState, turn: Turn, world: World): Report {
  const { state, declarations, warnings, destroyed, peace, answers, deserters } = turn;
  const ofPlayer = ({ attacker, defender, guards = [] }: Battle) =>
    [attacker, defender, ...guards.map(({ country }) => country)].includes(state.country);
  const battles = turn.battles.filter(ofPlayer);
  const rebelBattles = turn.rebelBattles.filter(ofPlayer);
  const risings = turn.risings.filter(
    ({ attacker, defender, captured }) =>
      defender === state.country || (attacker === state.country && captured),
  );
  const near = new Set(borderRegions(state, world, state.country));
  const shifts = turn.shifts.filter(
    ({ region }) => state.ownership[region] === state.country || near.has(region),
  );
  const rebellions = turn.rebellions.filter(({ country, holder }) =>
    [country, holder].includes(state.country),
  );
  const planned = played.countries[played.country]?.shares ?? NO_SHARES;
  const left = state.countries[state.country]?.shares ?? NO_SHARES;
  return {
    changes: turnChanges(played, turn),
    cuts: SHARED_LINES.filter((line) => left[line] < planned[line]).map((line) => ({
      line,
      from: planned[line],
      to: left[line],
    })),
    battles,
    risings,
    rebelBattles,
    brokenOff: brokenOff(played, turn),
    shifts,
    rebellions,
    declarations,
    warsBegun: turn.warsBegun.filter(({ country }) => country !== state.country),
    forestalled: turn.forestalled,
    freed: turn.freed.filter(({ ally }) => ally === state.country),
    handed: turn.handed.filter(({ to }) => to === state.country),
    warnings,
    destroyed,
    revived: turn.revived,
    peace,
    answers,
    closed: turn.closings
      .filter(({ partner }) => partner === state.country)
      .map(({ country }) => country),
    offered: state.offered,
    allianceAnswers: turn.allianceAnswers,
    helpAnswers: turn.helpAnswers,
    joined: turn.joined,
    failures: turn.failures.filter(({ country, ally }) => [country, ally].includes(state.country)),
    unanswered: turn.unanswered,
    joinings: turn.joinings,
    postponed: turn.postponed,
    deserted: turn.deserted.filter(({ ally }) => ally === state.country),
    allianceLeft: turn.departures
      .filter(({ partner }) => partner === state.country)
      .map(({ country }) => country),
    allianceOffered: state.allianceOffered,
    peaceOffers: peaceOffers(state),
    deserters,
  };
}

/**
 * The rebellions for the player or in a region of theirs that `turn`, played from `played`, broke
 * off: the region was captured, or the country it was for destroyed. One in a region the player
 * fought for is left out, since that battle tells its end.
 */
function brokenOff(played: GameState, { state, battles, rebelBattles }: Turn): BrokenRebellion[] {
  const player = state.country;
  const holders = new Set(Object.values(state.ownership));
  const told = new Set([
    ...battles.flatMap(({ region, attacker, defender }) =>
      [attacker, defender].includes(player) ? [region] : [],
    ),
    ...rebelBattles.map(({ region }) => region),
  ]);
  return Object.entries(played.rebelling).flatMap(([region, country]) => {
    const holder = state.ownership[region];
    const ofPlayer = country === player || played.ownership[region] === player;
    return ofPlayer && !told.has(region) && holder !== undefined
      ? [{ region, country, holder, orphaned: !holders.has(country) }]
      : [];
  });
}

/**
 * The report of the last turn of the game in `state`, told by playing the turn in `saved` again.
 * There is none when that turn does not fit, is of another game or an earlier turn, or no longer
 * ends as it did, by rules that have changed since.
 */
function retoldReport(world: World, saved: unknown, state: GameState): Report | undefined {
  const { played, ended } = (saved ?? {}) as { played?: unknown; ended?: unknown };
  const before = fromSave(world, played);
  if (!before) return undefined;
  const turn = endTurn(before, world);
  const ofGame =
    turn.state.country === state.country &&
    turn.state.turn === state.turn &&
    turn.state.seed === state.seed;
  const asItEnded = JSON.stringify(toSave(turn.state)) === JSON.stringify(ended);
  return ofGame && asItEnded ? reportOf(before, turn, world) : undefined;
}

function sameOwners(
  a: ReadonlyMap<RegionId, CountryId> | undefined,
  b: ReadonlyMap<RegionId, CountryId> | undefined,
): boolean {
  if (a === b) return true;
  if (!a || !b || a.size !== b.size) return false;
  return [...a].every(([region, owner]) => b.get(region) === owner);
}
