import { ALLIANCE } from './alliance-rules.ts';
import { mayAlly } from './alliances.ts';
import { mayAsk, mayBeCalled } from './calls.ts';
import { TRAINING_LIMIT } from './army.ts';
import { ATTITUDE_LIMIT } from './culture.ts';
import { startingNations } from './demography.ts';
import { spiedRegions } from './espionage.ts';
import {
  areAllied,
  disbandable,
  enemies,
  freeTreasury,
  isOrderRoute,
  MAX_FORT_LEVEL,
  nextFort,
  orderedOut,
  ownSoldiers,
  recruitable,
  REPUTATION_LIMIT,
  warBetween,
} from './game.ts';
import type {
  Alliance,
  Answer,
  Attitudes,
  Borders,
  Call,
  CountryState,
  GameState,
  Handover,
  Help,
  Nations,
  Order,
  Petition,
  Pledge,
  Relation,
  Sighting,
  TrainingSighting,
  War,
} from './game.ts';
import type { CountryId, RegionId, World } from './model.ts';
import { mayVisit } from './missions.ts';
import { PARTISAN_TURNS } from './partisans.ts';
import { mayTakeIn } from './petitions.ts';
import { isSeed } from './random.ts';
import type { Seed } from './random.ts';
import {
  GRATITUDE_LIMIT,
  MISSION_LIMIT,
  RELATIONS_LIMIT,
  SHARED_ENEMY_LIMIT,
} from './relations.ts';
import { BORDERS_PAUSE, maySign } from './treaties.ts';
import { areShares } from './shares.ts';
import { WELFARE_LEAST, WELFARE_LIMIT } from './welfare.ts';

/** Raised whenever a game saved by the last version no longer fits; older saves are then dropped. */
export const SAVE_VERSION = 29;

/** A game as it is stored on the device. */
export interface SavedGame {
  readonly version: number;
  readonly turn: number;
  readonly country: CountryId;
  readonly wars: readonly War[];
  readonly relations: readonly Relation[];
  readonly missions: Readonly<Record<CountryId, CountryId>>;
  readonly offers: readonly CountryId[];
  readonly offered: readonly CountryId[];
  /** Both left out while they are empty, as by the builds before the alliances. */
  readonly allianceOffers?: GameState['allianceOffers'];
  readonly allianceOffered?: GameState['allianceOffered'];
  /** Each left out while it is empty, as by the builds before the calls for help. */
  readonly calls?: GameState['calls'];
  readonly pledges?: GameState['pledges'];
  readonly petitions?: GameState['petitions'];
  readonly asked?: GameState['asked'];
  readonly answered?: GameState['answered'];
  readonly seed: Seed;
  readonly countries: Readonly<Record<CountryId, CountryState>>;
  readonly ownership: Readonly<Record<RegionId, CountryId>>;
  readonly population: Readonly<Record<RegionId, number>>;
  readonly army: Readonly<Record<RegionId, number>>;
  /** Left out while it is empty, as by the builds before the battles of several turns. */
  readonly abroad?: GameState['abroad'];
  readonly orders: readonly Order[];
  readonly recruits: Readonly<Record<RegionId, number>>;
  /** Left out while it is empty, as by the builds before the disbanding. */
  readonly disbanding?: GameState['disbanding'];
  readonly forts: Readonly<Record<RegionId, number>>;
  readonly fortifying: readonly RegionId[];
  readonly intel: Readonly<Record<CountryId, Readonly<Record<RegionId, Sighting>>>>;
  readonly seenTraining: GameState['seenTraining'];
  readonly taken: Readonly<Record<RegionId, number>>;
  readonly rebelling: Readonly<Record<RegionId, CountryId>>;
  readonly joined: Readonly<Record<RegionId, CountryId>>;
  /** Left out while it is empty, as by the builds before the armies in the land of allies. */
  readonly spoils?: GameState['spoils'];
  /** The region alone by the builds before the handovers. */
  readonly givenBack: readonly (Handover | RegionId)[];
  /** Left out while it is empty, as by the builds before the warnings. */
  readonly warned?: GameState['warned'];
  readonly attitudes: Readonly<Record<RegionId, Attitudes>>;
  /** Left out by the builds before the nations. */
  readonly nations?: GameState['nations'];
}

export function toSave(state: GameState): SavedGame {
  return {
    version: SAVE_VERSION,
    turn: state.turn,
    country: state.country,
    wars: state.wars,
    relations: state.relations.map(inOneShape),
    missions: state.missions,
    offers: state.offers,
    offered: state.offered,
    ...(state.allianceOffers.length > 0 ? { allianceOffers: state.allianceOffers } : {}),
    ...(state.allianceOffered.length > 0 ? { allianceOffered: state.allianceOffered } : {}),
    ...(state.calls.length > 0 ? { calls: state.calls } : {}),
    ...(state.pledges.length > 0 ? { pledges: state.pledges } : {}),
    ...(state.petitions.length > 0 ? { petitions: state.petitions } : {}),
    ...(state.asked.length > 0 ? { asked: state.asked } : {}),
    ...(state.answered.length > 0 ? { answered: state.answered } : {}),
    seed: state.seed,
    countries: state.countries,
    ownership: state.ownership,
    population: state.population,
    army: state.army,
    ...(Object.keys(state.abroad).length > 0 ? { abroad: state.abroad } : {}),
    orders: state.orders,
    recruits: state.recruits,
    ...(Object.keys(state.disbanding).length > 0 ? { disbanding: state.disbanding } : {}),
    forts: state.forts,
    fortifying: state.fortifying,
    intel: state.intel,
    seenTraining: state.seenTraining,
    taken: state.taken,
    rebelling: state.rebelling,
    joined: state.joined,
    ...(Object.keys(state.spoils).length > 0 ? { spoils: state.spoils } : {}),
    givenBack: state.givenBack,
    ...(Object.keys(state.warned).length > 0 ? { warned: state.warned } : {}),
    attitudes: state.attitudes,
    nations: state.nations,
  };
}

/**
 * The game a stored save holds, or `undefined` when it does not fit: another version, a country or
 * a set of countries or regions other than the world's, wars not of two different countries of the
 * world, calm since a turn no war could or for a goal there is not,
 * relations not of two such countries, out of their bounds
 * or moved before a turn has ended, a mission to a country its sender may not visit, an offer of
 * open borders or of an alliance to or from a country the player may sign none with, forts of no
 * level there is, a call, a pledge or an answer about the help in a war that is not on, or that may
 * not stand, a petition of a country the player may not take in, an army abroad of nobody or of a country that holds no region,
 * orders or forts ordered its ownership, forts or treasury forbid, recruitment outside it, a
 * disbanding outside it, where it recruits or of more than its orders leave there, a turn
 * taken not yet begun or whose people rise no more, a rebellion for the holder of its region, a
 * region that joined the player, or that they won for an ally, and is not theirs or came from them, spies, a reputation, a culture,
 * a welfare or a training out of its bounds or, before a turn has ended, other than the start's,
 * shares of the budget `areShares` refuses, a country's sightings of its own regions or its own
 * training, of a turn not yet played, or of this turn where its spies see nothing or a training is
 * another, a warning of no country or on no turn there was, an attitude out of its bounds, nations
 * of a region that are not 1 in all, or values no game can have or keep. One of a build before the
 * nations gets those of a new game by its seed. Saves come from outside the code.
 */
export function fromSave(world: World, saved: unknown): GameState | undefined {
  if (!isRecord(saved) || saved['version'] !== SAVE_VERSION) return undefined;
  const { turn, country, seed } = saved;
  if (typeof turn !== 'number' || !Number.isSafeInteger(turn) || turn < 1) return undefined;
  if (typeof country !== 'string' || !world.countries.has(country)) return undefined;
  const wars = readWars(world, turn, saved['wars']);
  if (!isSeed(seed) || !wars) return undefined;
  const relations = readRelations(world, turn, wars, saved['relations']);
  if (!relations) return undefined;
  const countries = readCountries(world, turn, saved['countries']);
  const ownership = readRegions<CountryId>(
    world,
    saved['ownership'],
    (owner) => typeof owner === 'string' && world.countries.has(owner),
  );
  // Past the safe integers growth would soon overflow to Infinity, which JSON cannot store.
  const population = readRegions<number>(
    world,
    saved['population'],
    (people) => typeof people === 'number' && people >= 0 && people <= Number.MAX_SAFE_INTEGER,
  );
  const army = readRegions<number>(
    world,
    saved['army'],
    (soldiers) => typeof soldiers === 'number' && Number.isSafeInteger(soldiers) && soldiers >= 0,
  );
  if (!countries || !ownership || !population || !army) return undefined;
  const abroad = readAbroad(world, ownership, saved['abroad'] ?? {});
  if (!abroad) return undefined;
  const missions = readMissions(world, { wars, ownership }, saved['missions']);
  const standing = { country, wars, relations, ownership };
  const offers = readOffers(world, standing, maySign, saved['offers']);
  const offered = readOffers(world, standing, maySign, saved['offered']);
  const allianceOffers = readOffers(world, standing, mayAlly, saved['allianceOffers'] ?? []);
  const allianceOffered = readOffers(world, standing, mayAlly, saved['allianceOffered'] ?? []);
  if (!missions || !offers || !offered || !allianceOffers || !allianceOffered) return undefined;
  const calls = readList(saved['calls'] ?? [], (call) => isCall(standing, turn, call));
  const pledges = readList(saved['pledges'] ?? [], (pledge) => isPledge(standing, turn, pledge));
  const petitions = readList(saved['petitions'] ?? [], (petition) =>
    isPetition(standing, turn, petition),
  );
  const asked = readList(
    saved['asked'] ?? [],
    (help): help is Help =>
      isHelp(help) &&
      warBetween(standing, country, help.enemy) !== undefined &&
      mayBeCalled(standing, world, help.country, country, help.enemy),
  );
  const answered = readList(
    saved['answered'] ?? [],
    (answer): answer is Answer =>
      isRecord(answer) &&
      typeof answer['country'] === 'string' &&
      world.countries.has(answer['country']) &&
      typeof answer['agreed'] === 'boolean' &&
      typeof answer['allied'] === 'boolean',
  );
  if (!calls || !pledges || !petitions || !asked || !answered) return undefined;
  const orders = readOrders(
    world,
    { country, ownership, army, abroad, relations, wars },
    saved['orders'],
  );
  const forts = readForts(world, saved['forts']);
  if (!orders || !forts) return undefined;
  const fortifying = readFortifying(
    { country, countries, ownership, forts, abroad, relations },
    saved['fortifying'],
  );
  if (!fortifying) return undefined;
  const recruits = readRecruits(
    { country, countries, ownership, population, forts, fortifying },
    saved['recruits'],
  );
  const disbanding = readDisbanding(
    { country, ownership, army, orders, recruits: recruits ?? {} },
    saved['disbanding'] ?? {},
  );
  const intel = readIntel(world, { turn, countries, ownership, army }, saved['intel']);
  const seenTraining = readSeenTraining(world, { turn, countries }, saved['seenTraining']);
  const taken = readTaken(world, turn, saved['taken']);
  const attitudes = readAttitudes(world, saved['attitudes']);
  const nations = readNations(world, saved['nations'] ?? startingNations(world, seed));
  const rebelling = readClaims(world, saved['rebelling'], (region, to) => ownership[region] !== to);
  const theirs = (region: RegionId, other: CountryId) =>
    ownership[region] === country && other !== country;
  const joined = readClaims(world, saved['joined'], theirs);
  const spoils = readClaims(world, saved['spoils'] ?? {}, theirs);
  const givenBack = readGivenBack(world, { country, ownership }, saved['givenBack']);
  const warned = readWarned(world, turn, saved['warned'] ?? {});
  if (!recruits || !disbanding || !intel || !seenTraining || !taken || !attitudes) return undefined;
  if (!rebelling || !joined || !spoils || !givenBack || !warned || !nations) return undefined;
  // Once the recruits have joined, soldiers only move between regions or fall during the turn, so a
  // safe total keeps each of its garrisons safe.
  const soldiers = [
    ...Object.values(army),
    ...Object.values(abroad).flatMap((armies) => Object.values(armies)),
    ...Object.values(recruits),
  ].reduce((sum, count) => sum + count, 0);
  if (!Number.isSafeInteger(soldiers)) return undefined;
  return {
    turn,
    country,
    wars,
    relations,
    missions,
    offers,
    offered,
    allianceOffers,
    allianceOffered,
    calls,
    pledges,
    petitions,
    // Earlier builds let the player call who cannot get to the war or is in a truce with the enemy.
    asked: asked.filter((help) => mayAsk({ ...standing, turn, abroad }, world, help)),
    answered,
    seed,
    countries,
    ownership,
    population,
    army,
    abroad,
    orders,
    recruits,
    disbanding,
    forts,
    fortifying,
    intel,
    seenTraining,
    taken,
    rebelling,
    joined,
    spoils,
    givenBack,
    warned,
    attitudes,
    nations,
  };
}

/**
 * Wars of two different countries of the world, in the order of their ids, each pair once, calm
 * since a turn from 2, since a war starts at the end of turn 1 at the earliest, up to the game's,
 * and begun by one of the two, if told.
 */
function readWars(world: World, turn: number, value: unknown): War[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const wars: War[] = [];
  for (const entry of value as readonly unknown[]) {
    if (!isRecord(entry)) return undefined;
    const sides = readSides(world, entry['sides']);
    const { calmSince, attack, goals } = entry;
    const fits =
      sides !== undefined &&
      !warBetween({ wars }, ...sides) &&
      typeof calmSince === 'number' &&
      Number.isSafeInteger(calmSince) &&
      calmSince >= 2 &&
      calmSince <= turn;
    if (!fits) return undefined;
    if (attack !== undefined && !isAttack(sides, turn, attack)) return undefined;
    if (goals !== undefined && !areGoals(world, sides, turn, goals)) return undefined;
    wars.push({
      sides,
      calmSince,
      ...(attack !== undefined && { attack }),
      ...(goals !== undefined && { goals }),
    });
  }
  return wars;
}

/** The attack by one of `sides` that began their war for a turn there was. */
const isAttack = (
  sides: War['sides'],
  turn: number,
  value: unknown,
): value is NonNullable<War['attack']> =>
  isRecord(value) &&
  sides.some((side) => side === value['by']) &&
  isCount(value['turn']) &&
  value['turn'] >= 2 &&
  value['turn'] <= turn;

/**
 * What each of `sides` alone fights their war for: a region of the world or an ally that is neither
 * of them, or nothing any more, since a turn there was.
 */
const areGoals = (
  world: World,
  sides: War['sides'],
  turn: number,
  value: unknown,
): value is NonNullable<War['goals']> => {
  const isPast = (since: unknown) => isCount(since) && since >= 1 && since <= turn;
  return (
    isRecord(value) &&
    Object.entries(value).every(([country, goal]) => {
      if (!sides.includes(country) || !isRecord(goal)) return false;
      const { region, since, ally, over } = goal;
      switch (Object.keys(goal).sort().join()) {
        case 'region,since':
          return typeof region === 'string' && world.regions.has(region) && isPast(since);
        case 'ally':
          return typeof ally === 'string' && world.countries.has(ally) && !sides.includes(ally);
        default:
          return Object.keys(goal).length === 1 && isPast(over);
      }
    })
  );
};

/**
 * Relations of two different countries of the world, in the order of their ids, each pair once, at
 * peace since a turn up to the game's, each of their points a whole number from 0 to its limit, and
 * none at turn 1, since a turn's end first moves them. A pair at war keeps its grievance alone: its
 * peace counts from the game's turn, no enemy they shared, region given back, mission or alliance
 * gives it anything, and no treaty or alliance stands between them.
 */
function readRelations(
  world: World,
  turn: number,
  wars: readonly War[],
  value: unknown,
): Relation[] | undefined {
  if (!Array.isArray(value) || (turn === 1 && value.length > 0)) return undefined;
  const relations: Relation[] = [];
  const pairs = new Set<string>();
  for (const entry of value as readonly unknown[]) {
    if (!isRecord(entry)) return undefined;
    const sides = readSides(world, entry['sides']);
    const { peaceSince, grievance, sharedEnemy, gratitude, missions, borders } = entry;
    const { alliance, bond, sideBySide, refusedHelp } = entry;
    const fits =
      sides !== undefined &&
      !pairs.has(sides.join()) &&
      isCount(peaceSince) &&
      peaceSince >= 1 &&
      peaceSince <= turn &&
      isCount(grievance) &&
      grievance <= RELATIONS_LIMIT &&
      isCount(sharedEnemy) &&
      sharedEnemy <= SHARED_ENEMY_LIMIT &&
      isCount(gratitude) &&
      gratitude <= GRATITUDE_LIMIT &&
      isMissionPoints(missions) &&
      (!warBetween({ wars }, ...sides) ||
        (peaceSince === turn &&
          sharedEnemy === 0 &&
          gratitude === 0 &&
          borders === undefined &&
          alliance === undefined &&
          bond === undefined &&
          sideBySide === undefined &&
          missions.every((points) => points === 0))) &&
      (borders === undefined || isBorders(turn, borders)) &&
      (alliance === undefined || isAlliance(turn, alliance)) &&
      (bond === undefined || (isCount(bond) && bond >= 1 && bond <= ALLIANCE.bond)) &&
      (sideBySide === undefined ||
        (isCount(sideBySide) && sideBySide >= 1 && sideBySide <= ALLIANCE.sideBySide.most)) &&
      (refusedHelp === undefined ||
        (isCount(refusedHelp) &&
          refusedHelp >= 1 &&
          refusedHelp <= turn &&
          turn - refusedHelp < ALLIANCE.pause));
    if (!fits) return undefined;
    pairs.add(sides.join());
    relations.push(
      inOneShape({
        sides,
        peaceSince,
        grievance,
        sharedEnemy,
        gratitude,
        missions,
        borders,
        alliance,
        bond,
        sideBySide,
        refusedHelp,
      }),
    );
  }
  return relations;
}

/**
 * `relation` with its parts in one order and those it lacks left out, whatever order the turns gave
 * them in, so that equal games are saved as equal texts.
 */
function inOneShape(relation: Relation): Relation {
  const { borders, alliance, bond, sideBySide, refusedHelp } = relation;
  return {
    sides: relation.sides,
    peaceSince: relation.peaceSince,
    grievance: relation.grievance,
    sharedEnemy: relation.sharedEnemy,
    gratitude: relation.gratitude,
    missions: relation.missions,
    ...(borders !== undefined && { borders }),
    ...(alliance !== undefined && { alliance }),
    ...(bond !== undefined && { bond }),
    ...(sideBySide !== undefined && { sideBySide }),
    ...(refusedHelp !== undefined && { refusedHelp }),
  };
}

/** Borders open since a turn from 2, or closed or refused in one of the last `BORDERS_PAUSE`. */
const isBorders = (turn: number, value: unknown): value is Borders => {
  if (!isRecord(value)) return false;
  const { kind, since } = value;
  if (!isCount(since) || since > turn) return false;
  if (kind === 'open') return since >= 2;
  return (kind === 'closed' || kind === 'refused') && since >= 1 && turn - since < BORDERS_PAUSE;
};

/** An alliance standing since a turn from 2, or ended or refused in one of the last `ALLIANCE.pause`. */
const isAlliance = (turn: number, value: unknown): value is Alliance => {
  if (!isRecord(value)) return false;
  const { kind, since } = value;
  if (!isCount(since) || since > turn) return false;
  if (kind === 'standing') return since >= 2;
  return (kind === 'ended' || kind === 'refused') && since >= 1 && turn - since < ALLIANCE.pause;
};

/** What the missions of the two countries of a pair gave, each a whole number up to its limit. */
const isMissionPoints = (value: unknown): value is Relation['missions'] =>
  Array.isArray(value) &&
  value.length === 2 &&
  value.every((points) => isCount(points) && points <= MISSION_LIMIT);

/** Countries of the world, each once, with which the player `may` sign what is offered. */
function readOffers(
  world: World,
  state: Pick<GameState, 'country' | 'wars' | 'relations' | 'ownership'>,
  may: typeof maySign,
  value: unknown,
): CountryId[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const offers = value as readonly unknown[];
  const fits = (country: unknown, index: number): country is CountryId =>
    typeof country === 'string' &&
    may(state, world, state.country, country) &&
    offers.indexOf(country) === index;
  return offers.every(fits) ? [...offers] : undefined;
}

/** Entries that each `fit`, of a country at most once. */
function readList<T extends { readonly country: CountryId }>(
  value: unknown,
  fits: (entry: unknown) => entry is T,
): T[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const entries = value as readonly unknown[];
  if (!entries.every((entry): entry is T => fits(entry))) return undefined;
  return new Set(entries.map(({ country }) => country)).size === entries.length
    ? [...entries]
    : undefined;
}

const isHelp = (value: unknown): value is Help =>
  isRecord(value) && typeof value['country'] === 'string' && typeof value['enemy'] === 'string';

/** What tells whether what the player and others ask of each other may stand. */
type Standing = Pick<GameState, 'country' | 'wars' | 'relations' | 'ownership'>;

/** Whether `value` asks the player for help in a war that is on, by a country at peace with them. */
const isCallIn = (state: Standing, value: unknown): value is Help =>
  isHelp(value) &&
  value.country !== state.country &&
  value.enemy !== state.country &&
  warBetween(state, value.country, value.enemy) !== undefined &&
  !warBetween(state, state.country, value.country);

/** A call of a turn there was, which obliges an ally alone, and for some turns at most. */
const isCall = (state: Standing, turn: number, value: unknown): value is Call => {
  if (!isCallIn(state, value)) return false;
  const { country, since, obliged } = value as Help & Record<string, unknown>;
  if (!isCount(since) || since < 2 || since > turn || typeof obliged !== 'boolean') return false;
  return (
    !obliged || (areAllied(state, state.country, country) && turn - since < ALLIANCE.callTurns)
  );
};

/** A pledge to an ally that may be kept still. */
const isPledge = (state: Standing, turn: number, value: unknown): value is Pledge => {
  if (!isCallIn(state, value)) return false;
  const { country, until } = value as Help & Record<string, unknown>;
  return (
    isCount(until) &&
    until > turn &&
    until <= turn + ALLIANCE.callTurns &&
    areAllied(state, state.country, country)
  );
};

/** A petition, of a turn there was, of a country at war that holds a region and the player may take in. */
const isPetition = (state: Standing, turn: number, value: unknown): value is Petition => {
  if (!isRecord(value)) return false;
  const { country, since, agreed } = value;
  return (
    typeof country === 'string' &&
    isCount(since) &&
    since >= 2 &&
    since <= turn &&
    typeof agreed === 'boolean' &&
    Object.values(state.ownership).includes(country) &&
    enemies(state, country).length > 0 &&
    mayTakeIn(state, country, state.country)
  );
};

/** Missions of countries of the world, each with a neighbour it is at peace with. */
function readMissions(
  world: World,
  state: Pick<GameState, 'wars' | 'ownership'>,
  value: unknown,
): Record<CountryId, CountryId> | undefined {
  if (!isRecord(value)) return undefined;
  const missions: Record<CountryId, CountryId> = {};
  for (const [from, to] of Object.entries(value)) {
    const fits =
      world.countries.has(from) && typeof to === 'string' && mayVisit(state, world, from, to);
    if (!fits) return undefined;
    missions[from] = to;
  }
  return missions;
}

/** Two different countries of the world, in the order of their ids. */
function readSides(world: World, value: unknown): [CountryId, CountryId] | undefined {
  if (!Array.isArray(value) || value.length !== 2) return undefined;
  const [first, second] = value as readonly unknown[];
  return typeof first === 'string' &&
    typeof second === 'string' &&
    first < second &&
    world.countries.has(first) &&
    world.countries.has(second)
    ? [first, second]
    : undefined;
}

/**
 * A state for exactly every country of the world, with no spies, no reputation lost, no culture, no
 * training and the welfare of the scenario at turn 1, since the five first move as it ends, and the
 * shares of its budget. A training below its limit may round to it.
 */
function readCountries(
  world: World,
  turn: number,
  value: unknown,
): Record<CountryId, CountryState> | undefined {
  if (!isRecord(value) || Object.keys(value).length !== world.countries.size) return undefined;
  const countries: Record<CountryId, CountryState> = {};
  for (const [country, state] of Object.entries(value)) {
    if (!world.countries.has(country) || !isRecord(state)) return undefined;
    const { treasury, shares, espionage, reputation, culture, welfare, training } = state;
    // Past the safe integers a treasury could no longer count single coins.
    const fits =
      typeof treasury === 'number' &&
      treasury >= 0 &&
      treasury <= Number.MAX_SAFE_INTEGER &&
      typeof espionage === 'number' &&
      espionage >= 0 &&
      espionage <= Number.MAX_SAFE_INTEGER &&
      typeof reputation === 'number' &&
      Number.isSafeInteger(reputation) &&
      reputation <= 0 &&
      reputation >= -REPUTATION_LIMIT &&
      typeof culture === 'number' &&
      culture >= 0 &&
      culture <= Number.MAX_SAFE_INTEGER &&
      typeof welfare === 'number' &&
      welfare >= WELFARE_LEAST &&
      welfare <= WELFARE_LIMIT &&
      typeof training === 'number' &&
      training >= 0 &&
      training <= TRAINING_LIMIT &&
      areShares(shares) &&
      (turn > 1 ||
        (espionage === 0 &&
          reputation === 0 &&
          culture === 0 &&
          training === 0 &&
          welfare === world.welfare.get(country)));
    if (!fits) return undefined;
    countries[country] = {
      treasury,
      shares,
      espionage,
      reputation,
      culture,
      welfare,
      training,
    };
  }
  return countries;
}

/** A value for exactly every region of the world, each passing `fits`. */
function readRegions<T>(
  world: World,
  value: unknown,
  fits: (value: unknown) => boolean,
): Readonly<Record<RegionId, T>> | undefined {
  if (!isRecord(value)) return undefined;
  const regions = Object.keys(value);
  const valid =
    regions.length === world.regions.size &&
    regions.every((region) => world.regions.has(region) && fits(value[region]));
  return valid ? (value as Readonly<Record<RegionId, T>>) : undefined;
}

/**
 * Orders on routes the rules allow, each of a whole number of soldiers, one per route, and no more
 * of them out of a region than its garrison holds.
 */
function readOrders(
  world: World,
  state: Pick<GameState, 'country' | 'ownership' | 'army' | 'abroad' | 'relations' | 'wars'>,
  value: unknown,
): Order[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const orders: Order[] = [];
  const routes = new Set<string>();
  for (const entry of value as readonly unknown[]) {
    if (!isRecord(entry)) return undefined;
    const { from, to, size } = entry;
    if (typeof from !== 'string' || typeof to !== 'string') return undefined;
    if (!isOrderRoute(world, state, from, to)) return undefined;
    if (typeof size !== 'number' || !Number.isSafeInteger(size) || size < 1) return undefined;
    const route = `${from}>${to}`;
    if (routes.has(route)) return undefined;
    routes.add(route);
    orders.push({ from, to, size });
  }
  const fit = orders.every(({ from }) => orderedOut({ orders }, from) <= ownSoldiers(state, from));
  return fit ? orders : undefined;
}

/**
 * The armies in regions of the world of countries that hold a region, each of some soldiers, and at
 * least one in each region. One may be at peace with the holder, or be the holder's own by now: the
 * player's peace and a region they gave back leave it there until the turn ends.
 */
function readAbroad(
  world: World,
  ownership: GameState['ownership'],
  value: unknown,
): GameState['abroad'] | undefined {
  if (!isRecord(value)) return undefined;
  const alive = new Set(Object.values(ownership));
  const fits = Object.entries(value).every(
    ([region, armies]) =>
      world.regions.has(region) &&
      isRecord(armies) &&
      Object.keys(armies).length > 0 &&
      Object.entries(armies).every(
        ([country, soldiers]) => alive.has(country) && isCount(soldiers) && soldiers > 0,
      ),
  );
  return fits ? (value as GameState['abroad']) : undefined;
}

/** A fort level from 1 to `MAX_FORT_LEVEL` for regions of the world. */
function readForts(world: World, value: unknown): Record<RegionId, number> | undefined {
  if (!isRecord(value)) return undefined;
  const forts: Record<RegionId, number> = {};
  for (const [region, level] of Object.entries(value)) {
    const fits =
      world.regions.has(region) && isCount(level) && level >= 1 && level <= MAX_FORT_LEVEL;
    if (!fits) return undefined;
    forts[region] = level;
  }
  return forts;
}

/** Regions of the world, each with a country of the world that `fits` it. */
function readClaims(
  world: World,
  value: unknown,
  fits: (region: RegionId, country: CountryId) => boolean,
): Record<RegionId, CountryId> | undefined {
  if (!isRecord(value)) return undefined;
  const claims: Record<RegionId, CountryId> = {};
  for (const [region, country] of Object.entries(value)) {
    const known =
      world.regions.has(region) && typeof country === 'string' && world.countries.has(country);
    if (!known || !fits(region, country)) return undefined;
    claims[region] = country;
  }
  return claims;
}

/** Whether `value` is a region of `world` handed over, whenever that was in its turn. */
export const isHandover = (world: World, value: unknown): value is Handover => {
  if (!isRecord(value)) return false;
  const { region, to, wars, answered, left } = value;
  return (
    typeof region === 'string' &&
    world.regions.has(region) &&
    [[to], wars, left].every(
      (countries) =>
        Array.isArray(countries) &&
        countries.every((id) => typeof id === 'string' && world.countries.has(id)),
    ) &&
    isCount(answered)
  );
};

/** Regions of the world handed over by the player, each once and to who holds it now. */
function readGivenBack(
  world: World,
  state: Pick<GameState, 'country' | 'ownership'>,
  value: unknown,
): Handover[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const given = value.map((entry: unknown) =>
    typeof entry === 'string'
      ? { region: entry, to: state.ownership[entry], wars: [], answered: 0, left: [] }
      : entry,
  );
  const fits = given.every(
    (entry): entry is Handover =>
      isHandover(world, entry) &&
      entry.to === state.ownership[entry.region] &&
      entry.to !== state.country,
  );
  return fits && new Set(given.map(({ region }) => region)).size === given.length
    ? given
    : undefined;
}

/**
 * The turns regions of the world were taken in, none after the game's turn and each recent enough
 * for its people to rise still.
 */
function readTaken(
  world: World,
  now: number,
  value: unknown,
): Record<RegionId, number> | undefined {
  if (!isRecord(value)) return undefined;
  const taken: Record<RegionId, number> = {};
  for (const [region, turn] of Object.entries(value)) {
    const rising = isCount(turn) && turn >= 1 && turn <= now && turn + PARTISAN_TURNS > now;
    if (!world.regions.has(region) || !rising) return undefined;
    taken[region] = turn;
  }
  return taken;
}

/**
 * The attitudes of exactly every region of the world: towards countries of the world, each above 0
 * and up to `ATTITUDE_LIMIT`; a region may hold none.
 */
function readAttitudes(world: World, value: unknown): Record<RegionId, Attitudes> | undefined {
  const fits = (attitudes: unknown) =>
    isRecord(attitudes) &&
    Object.entries(attitudes).every(
      ([country, attitude]) =>
        world.countries.has(country) &&
        typeof attitude === 'number' &&
        attitude > 0 &&
        attitude <= ATTITUDE_LIMIT,
    );
  return readRegions<Attitudes>(world, value, fits);
}

/** How far off 1 the nations of a region may add up, by the rounding of all the turns. */
const NATIONS_ROUNDING = 1e-6;

/** The nations of exactly every region of the world: of its countries, each above 0, 1 in all. */
function readNations(world: World, value: unknown): GameState['nations'] | undefined {
  const fits = (nations: unknown) =>
    isRecord(nations) &&
    Object.entries(nations).every(
      ([country, part]) => world.countries.has(country) && typeof part === 'number' && part > 0,
    ) &&
    Math.abs(Object.values(nations as Nations).reduce((sum, part) => sum + part, 0) - 1) <
      NATIONS_ROUNDING;
  return readRegions<Nations>(world, value, fits);
}

/** Forts ordered in regions of the player's, each once, that `nextFort` and the treasury allow. */
function readFortifying(
  state: Pick<GameState, 'country' | 'countries' | 'ownership' | 'forts' | 'abroad' | 'relations'>,
  value: unknown,
): RegionId[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const fortifying: RegionId[] = [];
  for (const region of value as readonly unknown[]) {
    if (typeof region !== 'string' || !nextFort({ ...state, fortifying }, region)) return undefined;
    fortifying.push(region);
  }
  return freeTreasury({ ...state, recruits: {}, fortifying }) >= 0 ? fortifying : undefined;
}

/**
 * Recruitment in regions of the player's, each of whole soldiers, cut to what `recruitable` allows:
 * the prices may have changed since the game was saved.
 */
function readRecruits(
  state: Pick<
    GameState,
    'country' | 'countries' | 'ownership' | 'population' | 'forts' | 'fortifying'
  >,
  value: unknown,
): Record<RegionId, number> | undefined {
  if (!isRecord(value)) return undefined;
  const recruits: Record<RegionId, number> = {};
  for (const [region, size] of Object.entries(value)) {
    if (state.ownership[region] !== state.country) return undefined;
    if (typeof size !== 'number' || !Number.isSafeInteger(size) || size < 1) return undefined;
    const most = recruitable({ ...state, recruits }, region);
    if (most > 0) recruits[region] = Math.min(size, most);
  }
  return recruits;
}

/**
 * Soldiers to disband in regions of the player's that recruit none, each of a whole number of those
 * its orders leave there.
 */
function readDisbanding(
  state: Pick<GameState, 'country' | 'ownership' | 'army' | 'orders' | 'recruits'>,
  value: unknown,
): Record<RegionId, number> | undefined {
  if (!isRecord(value)) return undefined;
  const disbanding: Record<RegionId, number> = {};
  for (const [region, size] of Object.entries(value)) {
    if (!isCount(size) || size < 1 || state.recruits[region] !== undefined) return undefined;
    if (size > disbandable(state, region)) return undefined;
    disbanding[region] = size;
  }
  return disbanding;
}

/**
 * The sightings of countries of the world, each of a region its country does not hold and of a
 * whole number of soldiers, from a turn before the game's, or from the game's own for a region the
 * country's spies see, with its garrison.
 */
function readIntel(
  world: World,
  state: Pick<GameState, 'turn' | 'countries' | 'ownership' | 'army'>,
  value: unknown,
): Record<CountryId, Record<RegionId, Sighting>> | undefined {
  if (!isRecord(value)) return undefined;
  const spied = spiedRegions(state, world);
  const intel: Record<CountryId, Record<RegionId, Sighting>> = {};
  for (const [country, sightings] of Object.entries(value)) {
    if (!world.countries.has(country) || !isRecord(sightings)) return undefined;
    const shown = new Set(spied.get(country));
    const seen: Record<RegionId, Sighting> = {};
    for (const [region, sighting] of Object.entries(sightings)) {
      if (!isRecord(sighting)) return undefined;
      const { turn, soldiers } = sighting;
      const fits =
        world.regions.has(region) &&
        state.ownership[region] !== country &&
        isCount(turn) &&
        turn >= 1 &&
        isCount(soldiers) &&
        (turn < state.turn ||
          (turn === state.turn && shown.has(region) && soldiers === state.army[region]));
      if (!fits) return undefined;
      seen[region] = { turn, soldiers };
    }
    intel[country] = seen;
  }
  return intel;
}

/**
 * The sightings countries of the world have of the levels of others, each of a level an army can
 * have, from a turn before the game's, or from the game's own with the level the army has.
 */
function readSeenTraining(
  world: World,
  state: Pick<GameState, 'turn' | 'countries'>,
  value: unknown,
): Record<CountryId, Record<CountryId, TrainingSighting>> | undefined {
  if (!isRecord(value)) return undefined;
  const seenTraining: Record<CountryId, Record<CountryId, TrainingSighting>> = {};
  for (const [viewer, sightings] of Object.entries(value)) {
    if (!world.countries.has(viewer) || !isRecord(sightings)) return undefined;
    const seen: Record<CountryId, TrainingSighting> = {};
    for (const [country, sighting] of Object.entries(sightings)) {
      if (!isRecord(sighting)) return undefined;
      const { turn, level } = sighting;
      const fits =
        world.countries.has(country) &&
        country !== viewer &&
        isCount(turn) &&
        turn >= 1 &&
        typeof level === 'number' &&
        level >= 0 &&
        level <= TRAINING_LIMIT &&
        (turn < state.turn ||
          (turn === state.turn && level === state.countries[country]?.training));
      if (!fits) return undefined;
      seen[country] = { turn, level };
    }
    seenTraining[viewer] = seen;
  }
  return seenTraining;
}

/** The turn, from the first to the game's own, on which each country was told of in a warning. */
function readWarned(world: World, turn: number, value: unknown): GameState['warned'] | undefined {
  if (!isRecord(value)) return undefined;
  const fits = Object.entries(value).every(
    ([country, told]) => world.countries.has(country) && isCount(told) && told >= 1 && told <= turn,
  );
  return fits ? (value as GameState['warned']) : undefined;
}

/** A whole number from 0 that keeps every unit apart: coins, soldiers, turns. */
const isCount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;

export const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
