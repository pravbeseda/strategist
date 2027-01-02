import { ARMY, dilutedTraining } from './army.ts';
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

/** A turn stands for a quarter, so that rates can be stated per year, as real statistics are. */
export const TURNS_PER_YEAR = 4;

/**
 * What a country spends of its budget each turn, in whole percents of what its army and its mission
 * leave, `SHARES_LIMIT` each at most; the rest goes to its treasury, which pays for what they come
 * to beyond a budget.
 */
export interface Shares {
  readonly welfare: number;
  /** For its spies. */
  readonly espionage: number;
  readonly culture: number;
  /** For the training of its army. */
  readonly training: number;
}

/** The values of a country that change during the game. */
export interface CountryState {
  /** Coins, unrounded; never below 0, since the soldiers a country cannot pay desert. */
  readonly treasury: number;
  /**
   * What it spends as the turn ends: the player's choice, or what the AI spent as the last turn
   * ended, with the share for welfare it has chosen for this one.
   */
  readonly shares: Shares;
  /**
   * What its spies have built up by spending on them: a point for each `SPY_PRICE` coins it spent
   * every turn for long, unrounded, with no upper bound. A region it takes has no network of them.
   */
  readonly espionage: number;
  /**
   * What everyone thinks of it: a whole number from the worst `REPUTATION_LIMIT` allows to 0. It
   * withholds its share of the country's taxes and trade.
   */
  readonly reputation: number;
  /**
   * What it has built up by spending on culture: 100 for each coin a person it spent every turn for
   * long, unrounded, with no upper bound.
   */
  readonly culture: number;
  /** How well its people live, from `WELFARE_LEAST` to `WELFARE_LIMIT`, unrounded. */
  readonly welfare: number;
  /** The level its army is trained to, from 0 to below 100, unrounded; recruits have none. */
  readonly training: number;
}

/** A region the player handed over, and what they had done by then in the turn, which it hangs on. */
export interface Handover {
  readonly region: RegionId;
  readonly to: CountryId;
  /** The countries still at war with the player. */
  readonly wars: readonly CountryId[];
  /** How many calls for help and petitions the player had answered. */
  readonly answered: number;
  /** The countries whose alliance the player had left. */
  readonly left: readonly CountryId[];
}

/** The attitude of a region's people towards each country they hold one towards, above 0. */
export type Attitudes = Readonly<Record<CountryId, number>>;

/** The part of a region's people of each nation that lives there, above 0 and 1 in all. */
export type Nations = Readonly<Record<CountryId, number>>;

/** The attitude of a region's people towards its first owner as the game begins, their only one. */
export const ATTITUDE_START = 50;

/**
 * What a country the AI plays fights a war for: a `region` of the enemy, since the turn it set out
 * for it, or the help of an `ally` while that is at war with the enemy; or the turn all that was
 * `over`, from which it attacks the enemy no more and agrees to peace.
 */
export type Goal =
  | { readonly region: RegionId; readonly since: number }
  | { readonly ally: CountryId }
  | { readonly over: number };

/** A war between two countries, which the AI agrees to end once it has been calm long enough. */
export interface War {
  /** The two countries, in the order of their ids. */
  readonly sides: readonly [CountryId, CountryId];
  /** The turn from which no side the AI plays has taken a region of the other. */
  readonly calmSince: number;
  /**
   * The side that began it by an attack on the other, and the turn it began for; none for a war one
   * joined to help another.
   */
  readonly attack?: { readonly by: CountryId; readonly turn: number };
  /**
   * The goal of each side the AI plays; none in a war from a build before the goals, which attacks
   * whatever is weak to its end.
   */
  readonly goals?: Readonly<Record<CountryId, Goal>>;
}

/** A declaration of war by `country` on `enemy`. */
export interface Declaration {
  readonly country: CountryId;
  readonly enemy: CountryId;
}

/** What the past left between two countries, in whole points; `relationsReasons` reads it. */
export interface Relation {
  /** The two countries, in the order of their ids. */
  readonly sides: readonly [CountryId, CountryId];
  /** The turn their peace counts from: 1 if they never fought, the turn under way at war. */
  readonly peaceSince: number;
  /** What their wars and the regions that left one for the other took, up to `RELATIONS_LIMIT`. */
  readonly grievance: number;
  /** What the enemies they shared gave, up to `SHARED_ENEMY_LIMIT`. */
  readonly sharedEnemy: number;
  /** What the regions one gave back to the other gave, up to `GRATITUDE_LIMIT`. */
  readonly gratitude: number;
  /** What the mission of each of the two with the other gave, up to `MISSION_LIMIT`. */
  readonly missions: readonly [number, number];
  /** What stands of a treaty of open borders between them; nothing for most. */
  readonly borders?: Borders | undefined;
  /** What stands of an alliance between them; nothing for most. */
  readonly alliance?: Alliance | undefined;
  /** What the years of their alliance gave, up to `ALLIANCE.bond`; nothing for most. */
  readonly bond?: number | undefined;
  /** What the battles they fought side by side gave, up to `ALLIANCE.sideBySide`; nothing for most. */
  readonly sideBySide?: number | undefined;
  /**
   * The turn in which the player last refused it help or was refused it, or left its call without an
   * answer, kept for the `ALLIANCE.pause` in which neither calls the other; nothing for most.
   */
  readonly refusedHelp?: number | undefined;
}

/**
 * The borders of two countries: open by a treaty since a turn, or closed by one of them or refused
 * to the player in it, kept for the `BORDERS_PAUSE` in which the two sign no treaty.
 */
export interface Borders {
  readonly kind: 'open' | 'closed' | 'refused';
  readonly since: number;
}

/**
 * The alliance of two countries: standing since a turn, or ended by one of them or refused to the
 * player in it, kept for the `ALLIANCE.pause` in which the two sign none.
 */
export interface Alliance {
  readonly kind: 'standing' | 'ended' | 'refused';
  readonly since: number;
}

/** The help against `enemy` that one country asks of another. */
export interface Help {
  readonly country: CountryId;
  readonly enemy: CountryId;
}

/** A call of another country for the player's help, which waits for an answer. */
export interface Call extends Help {
  /** The turn it came in. */
  readonly since: number;
  /** Whether the alliance of the two obliges the player to come, so that it waits for some turns. */
  readonly obliged: boolean;
}

/** The player's word to help `country` against `enemy` before the turn `until` begins. */
export interface Pledge extends Help {
  readonly until: number;
}

/** The petition of a country about to be lost to join the player, which waits for an answer. */
export interface Petition {
  readonly country: CountryId;
  /** The turn it came in. */
  readonly since: number;
  /** Whether the player has agreed, so that it joins as the turn ends. */
  readonly agreed: boolean;
}

/** What the player answered to the call of `country`, or that they refused its petition. */
export interface Answer {
  readonly country: CountryId;
  readonly agreed: boolean;
  /** Whether it allied the two. */
  readonly allied: boolean;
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

/** A country's last look at the level of another's army: in a battle, or through its spies. */
export interface TrainingSighting {
  /** The turn the battle was fought in, or the turn the spies saw a garrison of it through. */
  readonly turn: number;
  readonly level: number;
}

/** The game in progress: plain data, so that it can be saved and sent as it is. */
export interface GameState {
  readonly turn: number;
  /** The country the player governs. */
  readonly country: CountryId;
  /** Every war, the player's among them; every country at war acts. */
  readonly wars: readonly War[];
  /** What stands between every pair that ever fought, shared an enemy or had a mission. */
  readonly relations: readonly Relation[];
  /** The neighbour each country keeps a mission with, at most one; none for the rest. */
  readonly missions: Readonly<Record<CountryId, CountryId>>;
  /** The neighbours the player offers open borders, who answer as the turn ends. */
  readonly offers: readonly CountryId[];
  /** The neighbours who offer the player open borders for this turn. */
  readonly offered: readonly CountryId[];
  /** The neighbours the player offers an alliance, who answer as the turn ends. */
  readonly allianceOffers: readonly CountryId[];
  /** The neighbours who offer the player an alliance for this turn. */
  readonly allianceOffered: readonly CountryId[];
  /** The calls of others for the player's help, at most one of each. */
  readonly calls: readonly Call[];
  /** What the player has agreed to on such calls and not done yet. */
  readonly pledges: readonly Pledge[];
  /** The countries that ask to join the player, each once. */
  readonly petitions: readonly Petition[];
  /** The countries the player calls to their help, each once, who answer as the turn ends. */
  readonly asked: readonly Help[];
  /** The calls answered and the petitions refused by the player this turn, in that order. */
  readonly answered: readonly Answer[];
  /** Decides the order within each slice of the queues, the AI's choices and the births. */
  readonly seed: Seed;
  /** Every country of the world, the player's too. */
  readonly countries: Readonly<Record<CountryId, CountryState>>;
  /** The owner of each region, changed by battles. */
  readonly ownership: Readonly<Record<RegionId, CountryId>>;
  /** People in each region, unrounded. */
  readonly population: Readonly<Record<RegionId, number>>;
  /** Soldiers of the holder in each region, those ordered out included until their orders run. */
  readonly army: Readonly<Record<RegionId, number>>;
  /**
   * The armies in the regions of others, by region and country; only regions with one. They fight
   * for the region, guard that of an ally, or leave it as the turn ends where the player has made
   * peace or left the alliance.
   */
  readonly abroad: Readonly<Record<RegionId, Readonly<Record<CountryId, number>>>>;
  /** The player's queue, run in this order; at most one order from a region to each target. */
  readonly orders: readonly Order[];
  /** The soldiers each region of the player's recruits at the end of the turn; recruiting ones only. */
  readonly recruits: Readonly<Record<RegionId, number>>;
  /** The soldiers each region of the player's sends home as the turn ends; none where it recruits. */
  readonly disbanding: Readonly<Record<RegionId, number>>;
  /** The fort level of each region that has a fort, from 1 to `MAX_FORT_LEVEL`. */
  readonly forts: Readonly<Record<RegionId, number>>;
  /** The player's regions whose fort rises a level at the end of the turn, in the order ordered. */
  readonly fortifying: readonly RegionId[];
  /**
   * The turn each region was last taken in, kept for the `PARTISAN_TURNS` its people may rise in,
   * as `uprising` gives them.
   */
  readonly taken: Readonly<Record<RegionId, number>>;
  /** The regions up in rebellion, fought for as this turn ends, each with the country it is for. */
  readonly rebelling: Readonly<Record<RegionId, CountryId>>;
  /**
   * The regions that left another country for the player's as the last turn ended, each with that
   * country, to which the player may still give it back.
   */
  readonly joined: Readonly<Record<RegionId, CountryId>>;
  /**
   * The regions the player won as the last turn ended whose people like an ally of theirs best, each
   * with that ally, to which the player may give it.
   */
  readonly spoils: Readonly<Record<RegionId, CountryId>>;
  /** The regions the player has handed over this turn, in the order given. */
  readonly givenBack: readonly Handover[];
  /** The turn each country the player was lately warned of was told on, as `warWarnings` tells. */
  readonly warned: Readonly<Record<CountryId, number>>;
  /** The sightings each country has of foreign garrisons; none of a region it holds itself. */
  readonly intel: Readonly<Record<CountryId, Readonly<Record<RegionId, Sighting>>>>;
  /** The sightings each country has of the levels of other countries' armies. */
  readonly seenTraining: Readonly<Record<CountryId, Readonly<Record<CountryId, TrainingSighting>>>>;
  /** The attitudes of the people of each region, which culture and a better life raise. */
  readonly attitudes: Readonly<Record<RegionId, Attitudes>>;
  /** The nations of the people of each region, which the births move to that of its holder. */
  readonly nations: Readonly<Record<RegionId, Nations>>;
}

/** The soldiers the player has in `region`: the garrison of their own, or their army abroad there. */
export function ownSoldiers(
  state: Pick<GameState, 'country' | 'ownership' | 'army' | 'abroad'>,
  region: RegionId,
): number {
  return state.ownership[region] === state.country
    ? (state.army[region] ?? 0)
    : (state.abroad[region]?.[state.country] ?? 0);
}

/** What tells whom an army meets where it goes. */
type Met = Fought & Pick<GameState, 'relations'>;

/**
 * The countries whose armies one of `country` meets as an enemy in `region`: in a region of its own
 * or of an ally those that fight for it, in any other its holder and the allies that guard it.
 */
export function opponentsIn(state: Met, region: RegionId, country: CountryId): CountryId[] {
  const holder = state.ownership[region];
  if (holder === undefined) return [];
  const others = Object.keys(armiesAbroad(state, region)).filter((other) => other !== country);
  return holder === country || areAllied(state, holder, country)
    ? others.filter((other) => isFighting(state, region, other))
    : [holder, ...others.filter((other) => isGuarding(state, region, other))];
}

/** The countries at peace with the player that an order into `region` begins a war with. */
export function warsBegunIn(
  state: Met & Pick<GameState, 'country'>,
  region: RegionId,
): CountryId[] {
  return opponentsIn(state, region, state.country).filter(
    (other) => !warBetween(state, state.country, other),
  );
}

/**
 * Whether a detachment of the player's may march from `from` to `to`, next to each other, where no
 * ally of theirs is among the `opponentsIn` it. From a region of theirs it may go anywhere; an army
 * abroad into a region of theirs or of an ally, and one that guards a region into one of an enemy at
 * war with them too.
 */
export function isOrderRoute(
  world: World,
  state: Met & Pick<GameState, 'country'>,
  from: RegionId,
  to: RegionId,
): boolean {
  const { country } = state;
  const holder = state.ownership[to];
  if (world.neighbours.get(from)?.has(to) !== true || holder === undefined) return false;
  if (opponentsIn(state, to, country).some((other) => areAllied(state, country, other))) {
    return false;
  }
  if (state.ownership[from] === country) return true;
  if (state.abroad[from]?.[country] === undefined) return false;
  if (holder === country || areAllied(state, holder, country)) return true;
  return isGuarding(state, from, country) && warBetween(state, country, holder) !== undefined;
}

/** The soldiers of `region` that its orders take out of it this turn. */
export function orderedOut(state: Pick<GameState, 'orders'>, region: RegionId): number {
  return state.orders.reduce((sum, { from, size }) => (from === region ? sum + size : sum), 0);
}

/**
 * The soldiers of `region` its orders and its disbanding leave free: the most a further order from
 * it may take.
 */
export function availableSoldiers(state: GameState, region: RegionId): number {
  return ownSoldiers(state, region) - orderedOut(state, region) - (state.disbanding[region] ?? 0);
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
 * region of its own, in one it fights for or in one its spies see this turn, the sighting of
 * another, dated by its turn, or nothing.
 */
export function knownGarrison(
  state: Pick<GameState, 'turn' | 'country' | 'ownership' | 'army' | 'abroad' | 'intel'>,
  region: RegionId,
  country: CountryId = state.country,
): { readonly soldiers: number; readonly turn?: number } | undefined {
  if (state.ownership[region] === country || state.abroad[region]?.[country] !== undefined) {
    return { soldiers: state.army[region] ?? 0 };
  }
  const sighting = state.intel[country]?.[region];
  // Foreign garrisons move only as a turn ends, so a sighting of this turn is the garrison.
  return sighting?.turn === state.turn ? { soldiers: sighting.soldiers } : sighting;
}

/** The people in the regions `country` holds, and its soldiers there and abroad. */
export function countryTotals(
  state: Pick<GameState, 'ownership' | 'population' | 'army' | 'abroad'>,
  country: CountryId,
): { population: number; army: number } {
  let population = 0;
  let army = 0;
  for (const [region, owner] of Object.entries(state.ownership)) {
    if (owner !== country) continue;
    population += state.population[region] ?? 0;
    army += state.army[region] ?? 0;
  }
  for (const armies of Object.values(state.abroad)) army += armies[country] ?? 0;
  return { population, army };
}

/** The worst reputation a country can have, below 0; the best is 0. */
export const REPUTATION_LIMIT = 100;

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
    recruits * ARMY.recruitPrice -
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
  const paid = freeTreasury(state) + (state.recruits[region] ?? 0) * ARMY.recruitPrice;
  return Math.min(recruitLimit(state, region), Math.floor(paid / ARMY.recruitPrice));
}

/** The most `region` recruits in a turn, whoever holds it: its share of the people. */
export function recruitLimit(state: Pick<GameState, 'population'>, region: RegionId): number {
  return Math.floor((state.population[region] ?? 0) * ARMY.mobilisation);
}

/**
 * `sizes` with that of `region` replaced by `size`, or dropped for 0; `sizes` itself where that
 * changes nothing.
 */
function withSize(
  sizes: Readonly<Record<RegionId, number>>,
  region: RegionId,
  size: number,
): Readonly<Record<RegionId, number>> {
  if (size === (sizes[region] ?? 0)) return sizes;
  return Object.fromEntries(
    Object.entries({ ...sizes, [region]: size }).filter(([, other]) => other > 0),
  );
}

/**
 * Orders the recruitment of the player's `region`, replacing the one ordered, and the disbanding
 * there too; 0 cancels it. Throws `RangeError` for a region not theirs or a size beyond
 * `recruitable`.
 */
export function setRecruitment(state: GameState, region: RegionId, size: number): GameState {
  if (state.ownership[region] !== state.country) {
    throw new RangeError(`No recruitment in "${region}" for ${state.country}`);
  }
  const most = recruitable(state, region);
  if (!Number.isSafeInteger(size) || size < 0 || size > most) {
    throw new RangeError(`${String(size)} recruits in "${region}" exceed ${String(most)}`);
  }
  const recruits = withSize(state.recruits, region, size);
  if (recruits === state.recruits) return state;
  const disbanding = size > 0 ? withSize(state.disbanding, region, 0) : state.disbanding;
  return { ...state, recruits, disbanding };
}

/**
 * The most soldiers the player's `region` may disband this turn: those not ordered out; 0 for a
 * region not theirs.
 */
export function disbandable(
  state: Pick<GameState, 'country' | 'ownership' | 'army' | 'orders'>,
  region: RegionId,
): number {
  if (state.ownership[region] !== state.country) return 0;
  return (state.army[region] ?? 0) - orderedOut(state, region);
}

/**
 * Orders the player's `region` to send `size` soldiers home, replacing the disbanding ordered, and
 * the recruitment there too; 0 cancels it. Throws `RangeError` for a region not theirs or a size
 * beyond `disbandable`.
 */
export function setDisbanding(state: GameState, region: RegionId, size: number): GameState {
  if (state.ownership[region] !== state.country) {
    throw new RangeError(`No soldiers to disband in "${region}" for ${state.country}`);
  }
  const most = disbandable(state, region);
  if (!Number.isSafeInteger(size) || size < 0 || size > most) {
    throw new RangeError(`${String(size)} to disband in "${region}" exceed ${String(most)}`);
  }
  const disbanding = withSize(state.disbanding, region, size);
  if (disbanding === state.disbanding) return state;
  const recruits = size > 0 ? withSize(state.recruits, region, 0) : state.recruits;
  return { ...state, recruits, disbanding };
}

/**
 * The state once the soldiers the player disbands have gone home to the people of their regions,
 * and `recruits`, the player's unless given, have left the people of theirs for the garrisons, each
 * paid for by its region's owner, whose army they leave `dilutedTraining`.
 */
export function mustered(
  state: GameState,
  recruits: Readonly<Record<RegionId, number>> = state.recruits,
): GameState {
  const population = { ...state.population };
  const army = { ...state.army };
  const countries = { ...state.countries };
  for (const [region, size] of Object.entries(state.disbanding)) {
    population[region] = (population[region] ?? 0) + size;
    army[region] = (army[region] ?? 0) - size;
  }
  const remaining = { ...state, army: { ...army } };
  const joining = new Map<CountryId, number>();
  for (const [region, size] of Object.entries(recruits)) {
    const owner = state.ownership[region];
    const payer = owner === undefined ? undefined : countries[owner];
    if (owner === undefined || !payer) continue;
    population[region] = (population[region] ?? 0) - size;
    army[region] = (army[region] ?? 0) + size;
    countries[owner] = { ...payer, treasury: payer.treasury - size * ARMY.recruitPrice };
    joining.set(owner, (joining.get(owner) ?? 0) + size);
  }
  for (const [country, size] of joining) {
    const own = countries[country];
    if (!own) continue;
    const soldiers = countryTotals(remaining, country).army;
    countries[country] = { ...own, training: dilutedTraining(own.training, soldiers, size) };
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

/** A fort level a region may rise to, and its price. */
export interface FortStep {
  readonly level: number;
  readonly price: number;
}

/**
 * The level the fort of the player's `region` may rise to this turn, one above its own; `undefined`
 * for a region not theirs, one with an army in it that is no ally's guard, at `MAX_FORT_LEVEL`, or
 * already ordered to rise.
 */
export function nextFort(
  state: Pick<GameState, 'country' | 'forts' | 'fortifying'> & Guarded,
  region: RegionId,
): FortStep | undefined {
  if (
    state.ownership[region] !== state.country ||
    state.fortifying.includes(region) ||
    isBeset(state, region)
  ) {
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

/** The turns between two offers of peace by an enemy that agrees to it. */
const PEACE_OFFER_PAUSE = 20;

/**
 * The chance a turn gives a war between two countries the AI plays to end, calm long enough and with
 * no side that `refusesPeace`.
 */
export const AI_PEACE_CHANCE = 0.5;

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

/** The relations of a state by their pairs, found once for each list of them. */
const pairsOf = new WeakMap<readonly Relation[], ReadonlyMap<string, Relation>>();

/** What stands between `one` and `other`; nothing for a pair as one that never met. */
export function relationOf(
  { relations }: Pick<GameState, 'relations'>,
  one: CountryId,
  other: CountryId,
): Relation | undefined {
  let pairs = pairsOf.get(relations);
  if (!pairs) {
    pairs = new Map(relations.map((relation) => [relation.sides.join(), relation]));
    pairsOf.set(relations, pairs);
  }
  return pairs.get(sidesOf(one, other).join());
}

/** Whether an alliance stands between `one` and `other`. */
export function areAllied(
  state: Pick<GameState, 'relations'>,
  one: CountryId,
  other: CountryId,
): boolean {
  return relationOf(state, one, other)?.alliance?.kind === 'standing';
}

/** The allies of `country`, in the order of their ids. */
export function alliesOf(state: Pick<GameState, 'relations'>, country: CountryId): CountryId[] {
  return state.relations
    .filter(({ sides, alliance }) => alliance?.kind === 'standing' && sides.includes(country))
    .map(({ sides }) => (sides[0] === country ? sides[1] : sides[0]))
    .sort();
}

/** The armies of other countries in `region`, by country; empty where none stands. */
export function armiesAbroad(
  state: Pick<GameState, 'abroad'>,
  region: RegionId,
): Readonly<Record<CountryId, number>> {
  return state.abroad[region] ?? {};
}

/** What tells whether an army abroad fights. */
export type Fought = Pick<GameState, 'ownership' | 'abroad' | 'wars'>;

/** Whether `country` fights for `region`: an army of it stands there, at war with the holder. */
export function isFighting(state: Fought, region: RegionId, country: CountryId): boolean {
  const holder = state.ownership[region];
  return (
    armiesAbroad(state, region)[country] !== undefined &&
    holder !== undefined &&
    holder !== country &&
    warBetween(state, holder, country) !== undefined &&
    Object.values(state.ownership).includes(country)
  );
}

/** Whether `region` is fought for: an army at war with its holder stands there. */
export function isContested(state: Fought, region: RegionId): boolean {
  return Object.keys(armiesAbroad(state, region)).some((country) =>
    isFighting(state, region, country),
  );
}

/** What tells whether an army abroad guards the region it stands in. */
type Guarded = Pick<GameState, 'ownership' | 'abroad' | 'relations'>;

/**
 * Whether `country` guards `region`: an army of it stands there, it is allied with the holder, and it
 * holds a region itself.
 */
export function isGuarding(state: Guarded, region: RegionId, country: CountryId): boolean {
  const holder = state.ownership[region];
  return (
    armiesAbroad(state, region)[country] !== undefined &&
    holder !== undefined &&
    areAllied(state, holder, country) &&
    Object.values(state.ownership).includes(country)
  );
}

/** Whether an army stands in `region` that is neither its holder's nor guards it. */
export function isBeset(state: Guarded, region: RegionId): boolean {
  return Object.keys(armiesAbroad(state, region)).some(
    (country) => !isGuarding(state, region, country),
  );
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

/** Whether `country` fights `war` for a goal it has neither reached nor given up. */
export function refusesPeace(war: War, country: CountryId): boolean {
  const goal = war.goals?.[country];
  return goal !== undefined && !('over' in goal);
}

/**
 * The calm turns `country` still needs before it agrees to peace, and no end of them while it
 * `refusesPeace`; `undefined` at peace.
 */
export function turnsToPeace(
  state: Pick<GameState, 'turn' | 'country' | 'wars'>,
  country: CountryId,
): number | undefined {
  const war = warBetween(state, state.country, country);
  return war && (refusesPeace(war, country) ? Infinity : calmTurnsLeft(war, state.turn));
}

/**
 * The enemies that offer the player peace this turn, in the order of their ids: each as it comes to
 * agree to it, and once in `PEACE_OFFER_PAUSE` turns after that.
 */
export function peaceOffers(state: Pick<GameState, 'turn' | 'country' | 'wars'>): CountryId[] {
  return enemies(state, state.country).filter((enemy) => {
    const war = warBetween(state, state.country, enemy);
    if (!war || refusesPeace(war, enemy)) return false;
    const goal = war.goals?.[enemy];
    const over = goal && 'over' in goal ? goal.over : 0;
    const agreed = state.turn - Math.max(over, war.calmSince + PEACE_CALM_TURNS);
    return agreed >= 0 && agreed % PEACE_OFFER_PAUSE === 0;
  });
}

/**
 * The player's orders that would begin a war with `country` at peace: into the regions of others
 * where it is among the `opponentsIn` them.
 */
export function ordersAgainst(
  state: Met & Pick<GameState, 'country' | 'orders'>,
  country: CountryId,
): Order[] {
  return state.orders.filter(
    ({ to }) =>
      state.ownership[to] !== state.country &&
      opponentsIn(state, to, state.country).includes(country),
  );
}

/** Whether the player has lost every region. */
export function isDefeated(state: GameState): boolean {
  return !Object.values(state.ownership).includes(state.country);
}

/** Whether the player holds every region, every other country destroyed. */
export function isVictorious(state: GameState): boolean {
  return Object.values(state.ownership).every((owner) => owner === state.country);
}
