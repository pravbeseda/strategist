import type { CountryId, RegionId, World } from './model.ts';
import type { Seed } from './random.ts';

/**
 * A detachment of `size` soldiers to march from `from` to `to` when its place in the queue comes at
 * the end of the turn: it joins the garrison there if its country holds `to` by then, and fights it
 * otherwise.
 */
export interface Order {
  readonly from: RegionId;
  readonly to: RegionId;
  readonly size: number;
}

/** The values of a country that change during the game. */
export interface CountryState {
  /** Coins, unrounded; never below 0, since the soldiers a country cannot pay desert. */
  readonly treasury: number;
  /** The whole coins it sets aside each turn for its spies on each of its borders. */
  readonly espionage: number;
  /** The whole coins a border was paid as the last turn ended; the spies work on them this turn. */
  readonly espionagePaid: number;
  /**
   * What everyone thinks of it: a whole number from the worst `REPUTATION_LIMIT` allows to 0. It
   * withholds its share of the country's taxes.
   */
  readonly reputation: number;
  /**
   * The whole percent of its income it spends on culture as a turn ends: the player's choice, or
   * the share the AI spent as the last turn ended.
   */
  readonly culture: number;
}

/**
 * The culture points of each nation in a region; a nation's share of the region's people is its
 * share of them.
 */
export type Nations = Readonly<Record<CountryId, number>>;

/** The culture points of a region's first owner's nation as the game begins, its only nation. */
export const NATION_START_POINTS = 4;

/** A war between two countries, which the AI agrees to end once it has been calm long enough. */
export interface War {
  /** The two countries, in the order of their ids. */
  readonly sides: readonly [CountryId, CountryId];
  /** The turn from which no side the AI plays has taken a region of the other. */
  readonly calmSince: number;
}

/** The relations of two countries, which their wars spoil and an enemy they share mends. */
export interface Relation {
  /** The two countries, in the order of their ids. */
  readonly sides: readonly [CountryId, CountryId];
  /** A whole number from the worst to the best `RELATIONS_LIMIT` allows, and never 0. */
  readonly value: number;
}

/**
 * A country's last look at a foreign garrison: as a battle for its region left it, or as its spies
 * found it.
 */
export interface Sighting {
  /** The turn the battle was fought in, or the turn the spies saw the garrison through. */
  readonly turn: number;
  readonly soldiers: number;
}

/** The game in progress: plain data, so that it can be saved and sent as it is. */
export interface GameState {
  readonly turn: number;
  /** The country the player governs. */
  readonly country: CountryId;
  /** Every war, the player's among them; every country at war acts. */
  readonly wars: readonly War[];
  /** The relations of every pair that has some; the rest are at 0. */
  readonly relations: readonly Relation[];
  /** Decides the order within each slice of the queues and the AI's choices of war and peace. */
  readonly seed: Seed;
  /** Every country of the world, the player's too. */
  readonly countries: Readonly<Record<CountryId, CountryState>>;
  /** The owner of each region, changed by battles. */
  readonly ownership: Readonly<Record<RegionId, CountryId>>;
  /** People in each region, unrounded. */
  readonly population: Readonly<Record<RegionId, number>>;
  /** Soldiers in each region, those ordered out included until their orders run. */
  readonly army: Readonly<Record<RegionId, number>>;
  /** The player's queue, run in this order; at most one order from a region to each target. */
  readonly orders: readonly Order[];
  /** The soldiers each region of the player's recruits at the end of the turn; recruiting ones only. */
  readonly recruits: Readonly<Record<RegionId, number>>;
  /** The fort level of each region that has a fort, from 1 to `MAX_FORT_LEVEL`. */
  readonly forts: Readonly<Record<RegionId, number>>;
  /** The player's regions whose fort rises a level at the end of the turn, in the order ordered. */
  readonly fortifying: readonly RegionId[];
  /**
   * The turn each region was last taken in, kept for the `PARTISAN_TURNS` its people may rise in,
   * as `uprising` gives them.
   */
  readonly taken: Readonly<Record<RegionId, number>>;
  /** The sightings each country has of foreign garrisons; none of a region it holds itself. */
  readonly intel: Readonly<Record<CountryId, Readonly<Record<RegionId, Sighting>>>>;
  /** The nations of each region, which culture spreads. */
  readonly nations: Readonly<Record<RegionId, Nations>>;
}

/**
 * A game at its first turn, every treasury already holding that turn's income, if any, no spy paid
 * yet, every reputation clean, nothing spent on culture, and each region of its first owner's
 * nation alone.
 */
export function newGame(world: World, country: CountryId, seed: Seed): GameState {
  const regions = {
    ownership: Object.fromEntries(world.ownership),
    population: Object.fromEntries(world.population),
    army: Object.fromEntries(world.army),
  };
  return {
    turn: 1,
    country,
    wars: [],
    relations: [],
    seed,
    countries: Object.fromEntries(
      [...world.countries.keys()].map((id) => [
        id,
        {
          treasury: Math.max(0, budget({ ...regions, countries: {} }, id).income),
          espionage: 0,
          espionagePaid: 0,
          reputation: 0,
          culture: 0,
        },
      ]),
    ),
    ...regions,
    orders: [],
    recruits: {},
    forts: {},
    fortifying: [],
    intel: {},
    taken: {},
    nations: Object.fromEntries(
      [...world.ownership].map(([region, owner]) => [region, { [owner]: NATION_START_POINTS }]),
    ),
  };
}

/**
 * Whether a detachment of the player's may march from `from` to `to`: from a region of theirs into
 * a neighbouring one, theirs to move, foreign to attack.
 */
export function isOrderRoute(
  world: World,
  state: Pick<GameState, 'country' | 'ownership'>,
  from: RegionId,
  to: RegionId,
): boolean {
  return state.ownership[from] === state.country && world.neighbours.get(from)?.has(to) === true;
}

/** The soldiers of `region` that its orders take out of it this turn. */
export function orderedOut(state: Pick<GameState, 'orders'>, region: RegionId): number {
  return state.orders.reduce((sum, { from, size }) => (from === region ? sum + size : sum), 0);
}

/** The soldiers of `region` its orders leave free: the most a further order from it may take. */
export function availableSoldiers(state: GameState, region: RegionId): number {
  return (state.army[region] ?? 0) - orderedOut(state, region);
}

/** The regions a detachment of the player's can march to from `from` this turn. */
export function orderTargets(state: GameState, world: World, from: RegionId): RegionId[] {
  if (availableSoldiers(state, from) < 1) return [];
  return [...(world.neighbours.get(from) ?? [])].filter((to) =>
    isOrderRoute(world, state, from, to),
  );
}

/**
 * Queues a detachment of the player's, which stays in its garrison until the order runs, or merges
 * it into the order already queued on the same route. Throws `RangeError` for a route the rules
 * forbid or a size beyond the soldiers not yet ordered out.
 */
export function giveOrder(state: GameState, world: World, order: Order): GameState {
  const { from, to, size } = order;
  const available = availableSoldiers(state, from);
  if (!isOrderRoute(world, state, from, to)) {
    throw new RangeError(`No march from "${from}" to "${to}" for ${state.country}`);
  }
  if (!Number.isSafeInteger(size) || size < 1 || size > available) {
    throw new RangeError(
      `A detachment of ${String(size)} cannot leave ${String(available)} soldiers not yet ordered out`,
    );
  }
  const marching = state.orders.find((other) => other.from === from && other.to === to);
  return {
    ...state,
    orders: marching
      ? state.orders.map((other) =>
          other === marching ? { ...other, size: other.size + size } : other,
        )
      : [...state.orders, order],
  };
}

/** Drops the order on a route; a route without one leaves the state as it is. */
export function cancelOrder(state: GameState, from: RegionId, to: RegionId): GameState {
  const orders = state.orders.filter((order) => order.from !== from || order.to !== to);
  return orders.length === state.orders.length ? state : { ...state, orders };
}

/**
 * What `country`, the player's unless given, knows of the garrison of `region`: all of it in a
 * region of its own or in one its spies see this turn, the sighting of another, dated by its turn,
 * or nothing.
 */
export function knownGarrison(
  state: Pick<GameState, 'turn' | 'country' | 'ownership' | 'army' | 'intel'>,
  region: RegionId,
  country: CountryId = state.country,
): { readonly soldiers: number; readonly turn?: number } | undefined {
  if (state.ownership[region] === country) return { soldiers: state.army[region] ?? 0 };
  const sighting = state.intel[country]?.[region];
  // Foreign garrisons move only as a turn ends, so a sighting of this turn is the garrison.
  return sighting?.turn === state.turn ? { soldiers: sighting.soldiers } : sighting;
}

/** The people and soldiers in the regions `country` holds. */
export function countryTotals(
  state: Pick<GameState, 'ownership' | 'population' | 'army'>,
  country: CountryId,
): { population: number; army: number } {
  let population = 0;
  let army = 0;
  for (const [region, owner] of Object.entries(state.ownership)) {
    if (owner !== country) continue;
    population += state.population[region] ?? 0;
    army += state.army[region] ?? 0;
  }
  return { population, army };
}

// shortcut: one tax and one upkeep for every country; per-country rates and a tax policy replace
// them with the economy.
/** Coins a person pays each turn. */
export const TAX_PER_PERSON = 1;
/** Coins a soldier costs each turn. */
export const SOLDIER_UPKEEP = 10;

/** The worst reputation a country can have, below 0; the best is 0. */
export const REPUTATION_LIMIT = 100;

/** What a country's people pay, its reputation loses it and its soldiers cost in a turn. */
export interface Budget {
  /** What its people pay before the sanctions. */
  readonly taxes: number;
  /** The taxes its reputation withholds: the share of them the reputation is of the worst. */
  readonly sanctions: number;
  readonly upkeep: number;
  /** The taxes less the sanctions and the upkeep, below 0 when the army costs more than is left. */
  readonly income: number;
}

/**
 * The budget of `country` over the regions it holds, by its reputation as `state` has it; a
 * country `state` has no reputation for is taken for clean.
 */
export function budget(
  state: Pick<GameState, 'countries' | 'ownership' | 'population' | 'army'>,
  country: CountryId,
): Budget {
  const { population, army } = countryTotals(state, country);
  const taxes = population * TAX_PER_PERSON;
  // The share first, so that the worst reputation's share of 1 withholds the taxes exactly.
  const sanctions =
    taxes * (Math.abs(state.countries[country]?.reputation ?? 0) / REPUTATION_LIMIT);
  const upkeep = army * SOLDIER_UPKEEP;
  return { taxes, sanctions, upkeep, income: taxes - sanctions - upkeep };
}

/** Coins a recruit costs. */
export const RECRUIT_PRICE = 1_000;
/** The share of a region's people it recruits at most in a turn. */
export const MOBILISATION_RATE = 0.01;

/**
 * The player's treasury less the recruitment and the forts ordered: what is left to spend this
 * turn.
 */
export function freeTreasury(
  state: Pick<GameState, 'country' | 'countries' | 'recruits' | 'forts' | 'fortifying'>,
): number {
  const recruits = Object.values(state.recruits).reduce((sum, size) => sum + size, 0);
  return (
    (state.countries[state.country]?.treasury ?? 0) -
    recruits * RECRUIT_PRICE -
    fortifyingCost(state)
  );
}

/**
 * The most the player's `region` may recruit this turn, its own recruitment counted back: its share
 * of the people as the turn began, as far as the free treasury pays; 0 for a region not theirs.
 */
export function recruitable(
  state: Pick<
    GameState,
    'country' | 'countries' | 'ownership' | 'population' | 'recruits' | 'forts' | 'fortifying'
  >,
  region: RegionId,
): number {
  if (state.ownership[region] !== state.country) return 0;
  const paid = freeTreasury(state) + (state.recruits[region] ?? 0) * RECRUIT_PRICE;
  return Math.min(recruitLimit(state, region), Math.floor(paid / RECRUIT_PRICE));
}

/** The most `region` recruits in a turn, whoever holds it: its share of the people. */
export function recruitLimit(state: Pick<GameState, 'population'>, region: RegionId): number {
  return Math.floor((state.population[region] ?? 0) * MOBILISATION_RATE);
}

/**
 * Orders the recruitment of the player's `region`, replacing the one ordered; 0 cancels it. Throws
 * `RangeError` for a region not theirs or a size beyond `recruitable`.
 */
export function setRecruitment(state: GameState, region: RegionId, size: number): GameState {
  if (state.ownership[region] !== state.country) {
    throw new RangeError(`No recruitment in "${region}" for ${state.country}`);
  }
  const most = recruitable(state, region);
  if (!Number.isSafeInteger(size) || size < 0 || size > most) {
    throw new RangeError(`${String(size)} recruits in "${region}" exceed ${String(most)}`);
  }
  if (size === (state.recruits[region] ?? 0)) return state;
  const recruits = Object.fromEntries(
    Object.entries({ ...state.recruits, [region]: size }).filter(([, recruited]) => recruited > 0),
  );
  return { ...state, recruits };
}

/**
 * The state once `recruits` have left the people of their regions for the garrisons, each paid for
 * by its region's owner.
 */
export function withRecruits(
  state: GameState,
  recruits: Readonly<Record<RegionId, number>>,
): GameState {
  const population = { ...state.population };
  const army = { ...state.army };
  const countries = { ...state.countries };
  for (const [region, size] of Object.entries(recruits)) {
    const owner = state.ownership[region];
    const payer = owner === undefined ? undefined : countries[owner];
    if (owner === undefined || !payer) continue;
    population[region] = (population[region] ?? 0) - size;
    army[region] = (army[region] ?? 0) + size;
    countries[owner] = { ...payer, treasury: payer.treasury - size * RECRUIT_PRICE };
  }
  return { ...state, population, army, countries };
}

/**
 * The factor of a defender's strength at each fort level of its region, from none to the highest:
 * the attackers it is worth before the other factors.
 */
export const FORT_STRENGTH: readonly number[] = [1.5, 2, 2.5, 3];

/** The highest fort level. */
export const MAX_FORT_LEVEL = FORT_STRENGTH.length - 1;

/** Coins the first fort level costs; each level costs this many times its number. */
export const FORT_PRICE = 1_000_000;

/** Coins it costs to raise a fort to `level`. */
export function fortPrice(level: number): number {
  return level * FORT_PRICE;
}

/** Coins the forts the player ordered this turn cost, each the price of its next level. */
export function fortifyingCost(state: Pick<GameState, 'forts' | 'fortifying'>): number {
  return state.fortifying.reduce((sum, region) => sum + fortPrice(fortLevel(state, region) + 1), 0);
}

/** The fort level of `region`: 0 without a fort. */
export function fortLevel(state: Pick<GameState, 'forts'>, region: RegionId): number {
  return state.forts[region] ?? 0;
}

/** The factor of a defender's strength behind a fort of `level`, 0 for none. */
export function fortStrength(level: number): number {
  const strength = FORT_STRENGTH[level];
  if (strength === undefined) throw new RangeError(`No fort has level ${String(level)}`);
  return strength;
}

/** What a defender's strength is multiplied by on land its country held as the game began. */
export const HOME_STRENGTH = 1.25;

/** The share of a soldier's strength the worst reputation of its country takes. */
export const REPUTATION_STRENGTH = 0.5;

/** The share of its strength a soldier of a country of `reputation` keeps. */
export function reputationStrength(reputation: number): number {
  return 1 - (REPUTATION_STRENGTH * Math.abs(reputation)) / REPUTATION_LIMIT;
}

/** A defender's strength: the attackers of strength 1 it is worth, and the factors of it. */
export interface Defence {
  /** What `fortStrength` gives for the fort of its region. */
  readonly fort: number;
  /** `HOME_STRENGTH` on its own land, 1 elsewhere. */
  readonly home: number;
  /** What `reputationStrength` gives for its country. */
  readonly reputation: number;
  /** The product of the factors. */
  readonly total: number;
}

/**
 * The strength of a defender behind a fort of `level`, on land its country held as the game began
 * when `home`, for a country of `reputation`.
 */
export function defence(level: number, home: boolean, reputation: number): Defence {
  const factors = {
    fort: fortStrength(level),
    home: home ? HOME_STRENGTH : 1,
    reputation: reputationStrength(reputation),
  };
  return { ...factors, total: factors.fort * factors.home * factors.reputation };
}

/** The strength of a defender of `region` for its holder, behind its fort or one of `level`. */
export function defenderStrength(
  state: Pick<GameState, 'forts' | 'ownership' | 'countries'>,
  world: World,
  region: RegionId,
  level: number = fortLevel(state, region),
): Defence {
  const holder = state.ownership[region];
  const home = holder !== undefined && world.ownership.get(region) === holder;
  const reputation = holder === undefined ? 0 : (state.countries[holder]?.reputation ?? 0);
  return defence(level, home, reputation);
}

/** The strength of an attacker of `country`: its reputation's share. */
export function attackerStrength(state: Pick<GameState, 'countries'>, country: CountryId): number {
  return reputationStrength(state.countries[country]?.reputation ?? 0);
}

/** The soldiers of strength `against` that `soldiers` of strength `strength` are worth. */
export function soldiersWorth(soldiers: number, strength: number, against: number): number {
  // Strengths are fractions with small denominators, so a millionth off a whole number is the
  // floating point's error.
  return Math.round((soldiers * strength * 1e6) / against) / 1e6;
}

/** A fort level a region may rise to, and its price. */
export interface FortStep {
  readonly level: number;
  readonly price: number;
}

/**
 * The level the fort of the player's `region` may rise to this turn, one above its own; `undefined`
 * for a region not theirs, at `MAX_FORT_LEVEL`, or already ordered to rise.
 */
export function nextFort(
  state: Pick<GameState, 'country' | 'ownership' | 'forts' | 'fortifying'>,
  region: RegionId,
): FortStep | undefined {
  if (state.ownership[region] !== state.country || state.fortifying.includes(region)) {
    return undefined;
  }
  const level = fortLevel(state, region) + 1;
  return level > MAX_FORT_LEVEL ? undefined : { level, price: fortPrice(level) };
}

/**
 * Orders the fort of the player's `region` to rise a level as the turn ends. Throws `RangeError`
 * when `nextFort` gives no level, or the free treasury does not pay for it.
 */
export function fortify(state: GameState, region: RegionId): GameState {
  const next = nextFort(state, region);
  if (!next || next.price > freeTreasury(state)) {
    throw new RangeError(`No fort level to raise in "${region}" for ${state.country}`);
  }
  return { ...state, fortifying: [...state.fortifying, region] };
}

/** Drops the order to raise the fort of `region`; a region without one leaves the state as it is. */
export function cancelFortify(state: GameState, region: RegionId): GameState {
  if (!state.fortifying.includes(region)) return state;
  return { ...state, fortifying: state.fortifying.filter((other) => other !== region) };
}

/** The state once the fort of each of `regions` has risen a level, paid for by its owner. */
export function withForts(state: GameState, regions: readonly RegionId[]): GameState {
  const forts = { ...state.forts };
  const countries = { ...state.countries };
  for (const region of regions) {
    const owner = state.ownership[region];
    const payer = owner === undefined ? undefined : countries[owner];
    if (owner === undefined || !payer) continue;
    const level = (forts[region] ?? 0) + 1;
    forts[region] = level;
    countries[owner] = { ...payer, treasury: payer.treasury - fortPrice(level) };
  }
  return { ...state, forts, countries };
}

/**
 * The chance a turn gives a country at peace that finds a target on a neighbour, the player or any
 * other, to declare war on it, at relations of 0; `declarationChance` gives it at any other.
 */
export const WAR_CHANCE = 0.05;

/** The turns a war must stay calm before it may end in peace. */
export const PEACE_CALM_TURNS = 2;

/** The chance a turn gives a war between two countries the AI plays, calm long enough, to end. */
export const AI_PEACE_CHANCE = 0.2;

/** `one` and `other` in the order of their ids, as a war holds them. */
export function sidesOf(one: CountryId, other: CountryId): readonly [CountryId, CountryId] {
  return one < other ? [one, other] : [other, one];
}

/** The war between `one` and `other`, if they are at war. */
export function warBetween(
  state: Pick<GameState, 'wars'>,
  one: CountryId,
  other: CountryId,
): War | undefined {
  const [first, second] = sidesOf(one, other);
  return state.wars.find(({ sides }) => sides[0] === first && sides[1] === second);
}

/** Every country at war, in the order of their ids. */
export function countriesAtWar(state: Pick<GameState, 'wars'>): CountryId[] {
  return [...new Set(state.wars.flatMap(({ sides }) => sides))].sort();
}

/** The countries at war with `country`, in the order of their ids. */
export function enemies(state: Pick<GameState, 'wars'>, country: CountryId): CountryId[] {
  return state.wars
    .filter(({ sides }) => sides.includes(country))
    .map(({ sides }) => (sides[0] === country ? sides[1] : sides[0]))
    .sort();
}

/** The calm turns `war` still needs at `turn` before it may end in peace. */
export function calmTurnsLeft(war: War, turn: number): number {
  return Math.max(0, war.calmSince + PEACE_CALM_TURNS - turn);
}

/** The calm turns `country` still needs before it agrees to peace; `undefined` at peace. */
export function turnsToPeace(
  state: Pick<GameState, 'turn' | 'country' | 'wars'>,
  country: CountryId,
): number | undefined {
  const war = warBetween(state, state.country, country);
  return war && calmTurnsLeft(war, state.turn);
}

/** The player's orders into the regions of `country`. */
export function ordersAgainst(
  state: Pick<GameState, 'orders' | 'ownership'>,
  country: CountryId,
): Order[] {
  return state.orders.filter(({ to }) => state.ownership[to] === country);
}

/**
 * Ends the war with `country` and drops the player's orders into its regions, which would start it
 * again; every region stays with whoever holds it. Throws `RangeError` for a country at peace or
 * one with calm turns to go.
 */
export function makePeace(state: GameState, country: CountryId): GameState {
  if (turnsToPeace(state, country) !== 0) {
    throw new RangeError(`${country} does not agree to peace with ${state.country}`);
  }
  const war = warBetween(state, state.country, country);
  const against = ordersAgainst(state, country);
  return {
    ...state,
    wars: state.wars.filter((other) => other !== war),
    orders: state.orders.filter((order) => !against.includes(order)),
  };
}

/** Whether the player has lost every region. */
export function isDefeated(state: GameState): boolean {
  return !Object.values(state.ownership).includes(state.country);
}

/** Whether the player holds every region, every other country destroyed. */
export function isVictorious(state: GameState): boolean {
  return Object.values(state.ownership).every((owner) => owner === state.country);
}
