import { leaveAlliance, leftThisTurn, offerAlliance } from './alliances.ts';
import { answerCall, callForHelp } from './calls.ts';
import { enemies, fortify, giveOrder, setDisbanding, setRecruitment, warBetween } from './game.ts';
import type { Answer, GameState, Handover, Order, Shares } from './game.ts';
import { setMission } from './missions.ts';
import type { CountryId, RegionId, World } from './model.ts';
import { makePeace } from './peace.ts';
import { consent, declinePetition } from './petitions.ts';
import { isSeed } from './random.ts';
import type { Seed } from './random.ts';
import { handOver, heirOf } from './handover.ts';
import { fromSave, isHandover, isRecord as isObject, toSave } from './save.ts';
import type { SavedGame } from './save.ts';
import { areShares, NO_SHARES, setShares, SHARED_LINES } from './shares.ts';
import { closeBorders, closedThisTurn, offerBorders } from './treaties.ts';
import { endTurn } from './turn.ts';
import type { Turn } from './turn.ts';

/** Raised whenever older game records no longer fit the shape; they are then refused. */
export const RECORD_VERSION = 10;

/** The player's part of a turn as they ended it, and the seed the turn ended with. */
export interface RecordedTurn {
  /**
   * The seed after every chance of the turn: with the seed it began with, the one the turn before
   * ended with or the start's, it stands for all of them.
   */
  readonly seed: Seed;
  /** The countries still at war with the player. */
  readonly wars: readonly CountryId[];
  /**
   * The regions the player handed over, in the order given, on which their missions may hang; the
   * region alone by the builds before the handovers, which gave it to its `heirOf` it after every
   * peace of the turn and before all else.
   */
  readonly givenBack: readonly (Handover | RegionId)[];
  /** The neighbours the player closed their borders with. */
  readonly closed: readonly CountryId[];
  /** The neighbours the player offered open borders, in the order offered. */
  readonly offers: readonly CountryId[];
  /** The countries whose alliance the player left; left out without any. */
  readonly alliancesLeft?: readonly CountryId[];
  /** The neighbours the player offered an alliance, in the order offered; left out without any. */
  readonly allianceOffers?: readonly CountryId[];
  /** The calls for help the player answered, in the order answered; left out without any. */
  readonly answered?: readonly Pick<Answer, 'country' | 'agreed'>[];
  /** The countries the player agreed to take in; left out without any. */
  readonly takenIn?: readonly CountryId[];
  /** The countries the player called to their help, in the order called; left out without any. */
  readonly asked?: GameState['asked'];
  readonly orders: readonly Order[];
  readonly recruits: Readonly<Record<RegionId, number>>;
  /** The soldiers the player disbanded in each region; left out without any. */
  readonly disbanding?: Readonly<Record<RegionId, number>>;
  /** The regions whose fort the player ordered to rise, in the order ordered. */
  readonly fortifying: readonly RegionId[];
  /** What the player set to spend of their budget. */
  readonly shares: Shares;
  /** What the turn left of `shares`; left out when the treasury paid for all of them. */
  readonly sharesLeft?: Shares;
  /** The neighbour the player's mission is with; left out without one. */
  readonly mission?: CountryId;
}

/** The turns of a game played on one commit, from the save of the turn they began on. */
export interface RecordPart {
  /** The commit the turns were played on, `dev` outside a release. */
  readonly commit: string;
  /**
   * The save the turns began from, of the version of its own commit: a record reads its country,
   * turn and seed alone, and whoever needs the rest checks it with `fromSave`.
   */
  readonly start: Pick<SavedGame, 'country' | 'turn' | 'seed'>;
  readonly turns: readonly RecordedTurn[];
}

/**
 * A game as it can be played again: a part for each commit it was played on since the record began,
 * in the order played, each to be replayed by the rules of its own commit.
 */
export interface GameRecord {
  readonly version: number;
  readonly parts: readonly RecordPart[];
}

const newPart = (state: GameState, commit: string): RecordPart => ({
  commit,
  start: toSave(state),
  turns: [],
});

export function startRecord(state: GameState, commit: string): GameRecord {
  return { version: RECORD_VERSION, parts: [newPart(state, commit)] };
}

/** Adds to the last part the turn the player ended in `played`, which ended in `ended`. */
export function recordTurn(record: GameRecord, played: GameState, ended: GameState): GameRecord {
  const last = record.parts.at(-1);
  if (!last) throw new RangeError('A game record has no part');
  const { givenBack, offers, allianceOffers, orders, recruits, disbanding, fortifying } = played;
  const { asked, answered } = played;
  const alliancesLeft = leftThisTurn(played);
  const takenIn = played.petitions.filter(({ agreed }) => agreed).map(({ country }) => country);
  const mission = played.missions[played.country];
  const shares = played.countries[played.country]?.shares ?? NO_SHARES;
  const sharesLeft = ended.countries[played.country]?.shares ?? shares;
  const turn = {
    seed: ended.seed,
    wars: enemies(played, played.country),
    givenBack,
    closed: closedThisTurn(played),
    offers,
    ...(alliancesLeft.length > 0 && { alliancesLeft }),
    ...(allianceOffers.length > 0 && { allianceOffers }),
    ...(answered.length > 0 && {
      answered: answered.map(({ country, agreed }) => ({ country, agreed })),
    }),
    ...(takenIn.length > 0 && { takenIn }),
    ...(asked.length > 0 && { asked }),
    orders,
    recruits,
    ...(Object.keys(disbanding).length > 0 && { disbanding }),
    fortifying,
    shares,
    ...(SHARED_LINES.some((line) => sharesLeft[line] !== shares[line]) && { sharesLeft }),
    ...(mission !== undefined && { mission }),
  };
  return {
    ...record,
    parts: [...record.parts.slice(0, -1), { ...last, turns: [...last.turns, turn] }],
  };
}

/**
 * The record to go on with for the game in `state`, resumed on `commit`. The record is of the game
 * when its last part is of the game's country and ends on the game's turn with the game's seed, a
 * number that two games share by chance once in four billion: on this commit it goes on as it is,
 * on another in a new part from `state`, since the rules of its own are not at hand. Any other
 * record is of another game, and a new one starts from `state`.
 */
export function resumeRecord(
  record: GameRecord | undefined,
  state: GameState,
  commit: string,
): GameRecord {
  const last = record?.parts.at(-1);
  const ofGame =
    last?.start.country === state.country &&
    last.start.turn + last.turns.length === state.turn &&
    (last.turns.at(-1)?.seed ?? last.start.seed) === state.seed;
  if (!record || !last || !ofGame) return startRecord(state, commit);
  if (last.commit === commit) return record;
  return { ...record, parts: [...record.parts, newPart(state, commit)] };
}

/**
 * The record a stored value holds, or `undefined` when it does not fit: another version, no part,
 * or a part with no commit, a start without a country of the world, a turn or a seed, or a turn not
 * of the shape `RecordedTurn` gives, with countries and regions of the world. Whether the rules
 * allow its start and each turn's input only its replay tells.
 */
export function fromRecord(world: World, value: unknown): GameRecord | undefined {
  if (!isObject(value) || value['version'] !== RECORD_VERSION) return undefined;
  const { parts } = value;
  if (!Array.isArray(parts) || parts.length === 0) return undefined;
  const read = (parts as readonly unknown[]).map((part) => readPart(world, part));
  if (!read.every((part): part is RecordPart => part !== undefined)) return undefined;
  return { version: RECORD_VERSION, parts: read };
}

function readPart(world: World, value: unknown): RecordPart | undefined {
  if (!isObject(value)) return undefined;
  const { commit, start, turns } = value;
  if (typeof commit !== 'string' || commit === '' || !isStart(world, start)) return undefined;
  if (!Array.isArray(turns)) return undefined;
  const entries = turns as readonly unknown[];
  if (!entries.every((turn): turn is RecordedTurn => isRecordedTurn(world, turn))) return undefined;
  return { commit, start, turns: entries };
}

function isStart(world: World, value: unknown): value is RecordPart['start'] {
  if (!isObject(value)) return false;
  const { country, turn, seed } = value;
  return (
    typeof country === 'string' &&
    world.countries.has(country) &&
    typeof turn === 'number' &&
    Number.isSafeInteger(turn) &&
    turn >= 1 &&
    isSeed(seed)
  );
}

function isRecordedTurn(world: World, value: unknown): value is RecordedTurn {
  if (!isObject(value)) return false;
  const { seed, wars, givenBack, closed, offers, orders, recruits, fortifying } = value;
  const { disbanding, shares, sharesLeft, mission, alliancesLeft, allianceOffers } = value;
  const { asked, answered, takenIn } = value;
  return (
    isSeed(seed) &&
    areShares(shares) &&
    (sharesLeft === undefined || areShares(sharesLeft)) &&
    (mission === undefined || (typeof mission === 'string' && world.countries.has(mission))) &&
    areAmong(world.countries, wars) &&
    areAmong(world.countries, closed) &&
    areAmong(world.countries, offers) &&
    (alliancesLeft === undefined || areAmong(world.countries, alliancesLeft)) &&
    (allianceOffers === undefined || areAmong(world.countries, allianceOffers)) &&
    (asked === undefined || areCalls(world, asked)) &&
    (answered === undefined || areAnswers(world, answered)) &&
    (takenIn === undefined || areAmong(world.countries, takenIn)) &&
    Array.isArray(givenBack) &&
    givenBack.every((given) => areAmong(world.regions, [given]) || isHandover(world, given)) &&
    Array.isArray(orders) &&
    orders.every(
      (order) =>
        isObject(order) &&
        typeof order['from'] === 'string' &&
        world.regions.has(order['from']) &&
        typeof order['to'] === 'string' &&
        world.regions.has(order['to']) &&
        isSoldiers(order['size']),
    ) &&
    isByRegion(world, recruits) &&
    (disbanding === undefined || isByRegion(world, disbanding)) &&
    areAmong(world.regions, fortifying)
  );
}

/** Whether `value` is a list of calls for the help of countries of `world` against others. */
const areCalls = (world: World, value: unknown): boolean =>
  Array.isArray(value) &&
  value.every(
    (call) =>
      isObject(call) &&
      [call['country'], call['enemy']].every(
        (id) => typeof id === 'string' && world.countries.has(id),
      ),
  );

/** Whether `value` is a list of answers to countries of `world`. */
const areAnswers = (world: World, value: unknown): boolean =>
  Array.isArray(value) &&
  value.every(
    (answer) =>
      isObject(answer) &&
      typeof answer['country'] === 'string' &&
      world.countries.has(answer['country']) &&
      typeof answer['agreed'] === 'boolean',
  );

/** Whether `value` is a list of the keys of `known`. */
const areAmong = (known: ReadonlyMap<string, unknown>, value: unknown): boolean =>
  Array.isArray(value) && value.every((id) => typeof id === 'string' && known.has(id));

/** Whether `value` gives some soldiers of regions of `world`. */
const isByRegion = (world: World, value: unknown): boolean =>
  isObject(value) &&
  Object.entries(value).every(([region, size]) => world.regions.has(region) && isSoldiers(size));

const isSoldiers = (value: unknown): boolean =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 1;

/** A turn played again: the state the player ended it in, and what the turn did. */
export interface ReplayedTurn {
  readonly played: GameState;
  readonly turn: Turn;
}

/** A turn of a record that cannot be played again as it was. */
export class ReplayError extends Error {
  readonly turn: number;

  constructor(turn: number, reason: string) {
    super(`Turn ${String(turn)}: ${reason}`);
    this.name = 'ReplayError';
    this.turn = turn;
  }
}

/**
 * Plays the turns of a part of a record again, one by one: from the state the last left, it makes
 * peace with every country no longer at war, hands over the regions handed over in theirs, closes
 * the borders closed, refuses the calls for help and the petitions refused, leaves the alliances left,
 * agrees to the other calls and to the petitions agreed to, offers open borders and alliances and
 * calls for help in their order, gives the orders in theirs, orders the forts in theirs and sets the
 * mission, the recruits, the soldiers disbanded and the shares of the budget, through the rules the
 * client plays by, then ends the turn. Throws `ReplayError` at the first turn whose seed differs from
 * the recorded one, which means the rules differ from those it was played by, or whose input the
 * rules forbid.
 */
export function* replay(world: World, part: RecordPart): Generator<ReplayedTurn, void, void> {
  let state = fromSave(world, part.start);
  if (!state) throw new ReplayError(part.start.turn, 'the start does not fit the world');
  for (const entry of part.turns) {
    const played = playInput(
      {
        ...state,
        offers: [],
        allianceOffers: [],
        petitions: state.petitions.map((petition) => ({ ...petition, agreed: false })),
        asked: [],
        orders: [],
        recruits: {},
        disbanding: {},
        fortifying: [],
      },
      world,
      entry,
    );
    const turn = endTurn(played, world);
    if (turn.state.seed !== entry.seed) {
      throw new ReplayError(state.turn, 'the seed differs from the recorded one');
    }
    yield { played, turn };
    state = turn.state;
  }
}

function playInput(state: GameState, world: World, entry: RecordedTurn): GameState {
  const strange = entry.wars.find((country) => !warBetween(state, state.country, country));
  if (strange !== undefined) {
    throw new ReplayError(state.turn, `${strange} is not at war with ${state.country}`);
  }
  const both = Object.keys(entry.disbanding ?? {}).find((region) => region in entry.recruits);
  if (both !== undefined) {
    throw new ReplayError(state.turn, `"${both}" recruits and disbands at once`);
  }
  try {
    // A part may start within a turn, some of its regions handed over and borders closed already.
    let played = state;
    for (const given of entry.givenBack.slice(state.givenBack.length)) {
      const older = typeof given === 'string';
      const by = older ? { wars: entry.wars, answered: 0, left: [] } : given;
      played = negotiated(withPeace(played, by.wars), entry, by);
      const region = older ? given : given.region;
      const to = older ? heirOf(played, region) : given.to;
      if (to === undefined) throw new RangeError(`No one waits for "${region}"`);
      played = handOver(played, world, region, to);
    }
    played = withPeace(played, entry.wars);
    const closed = closedThisTurn(played);
    played = entry.closed
      .filter((country) => !closed.includes(country))
      .reduce((now, country) => closeBorders(now, country), played);
    played = negotiated(played, entry, {
      answered: entry.answered?.length ?? 0,
      left: entry.alliancesLeft ?? [],
    });
    played = (entry.takenIn ?? []).reduce((now, country) => consent(now, country), played);
    played = entry.offers.reduce((now, country) => offerBorders(now, world, country), played);
    played = (entry.allianceOffers ?? []).reduce(
      (now, country) => offerAlliance(now, world, country),
      played,
    );
    played = (entry.asked ?? []).reduce((now, help) => callForHelp(now, world, help), played);
    played = setMission(played, world, entry.mission);
    played = entry.orders.reduce((now, order) => giveOrder(now, world, order), played);
    played = entry.fortifying.reduce((now, region) => fortify(now, region), played);
    played = Object.entries(entry.recruits).reduce(
      (now, [region, size]) => setRecruitment(now, region, size),
      played,
    );
    played = Object.entries(entry.disbanding ?? {}).reduce(
      (now, [region, size]) => setDisbanding(now, region, size),
      played,
    );
    return setShares(played, entry.shares);
  } catch (error) {
    if (error instanceof RangeError) throw new ReplayError(state.turn, error.message);
    throw error;
  }
}

/** `state` at peace with every enemy of the player but those of `wars`. */
const withPeace = (state: GameState, wars: readonly CountryId[]): GameState =>
  enemies(state, state.country)
    .filter((country) => !wars.includes(country))
    .reduce((now, country) => makePeace(now, country), state);

/**
 * `state` with the first answers of `entry` given, as many as the player had `answered`, and the
 * alliances left that they had `left`. A refusal may end an alliance by itself, and an end may make
 * the room to agree to another call, so the refusals come first and what is agreed to last.
 */
function negotiated(
  state: GameState,
  entry: RecordedTurn,
  { answered, left }: Pick<Handover, 'answered' | 'left'>,
): GameState {
  const answers = (entry.answered ?? []).slice(state.answered.length, answered);
  const answer = (now: GameState, reply: boolean) =>
    answers
      .filter(({ agreed }) => agreed === reply)
      .reduce(
        (then, { country }) =>
          then.petitions.some((petition) => petition.country === country)
            ? declinePetition(then, country)
            : answerCall(then, country, reply),
        now,
      );
  const refused = answer(state, false);
  const gone = leftThisTurn(refused);
  const parted = left
    .filter((country) => !gone.includes(country))
    .reduce((now, country) => leaveAlliance(now, country), refused);
  return answer(parted, true);
}
