import { AI_CULTURE_SHARE } from './culture.ts';
import {
  AI_ESPIONAGE_PEACE,
  AI_ESPIONAGE_START,
  AI_ESPIONAGE_STEP,
  AI_ESPIONAGE_WAR,
  assumedGarrison,
  borderRegions,
  outspies,
} from './espionage.ts';
import {
  AI_PEACE_CHANCE,
  budget,
  calmTurnsLeft,
  enemies,
  fortLevel,
  fortPrice,
  MAX_FORT_LEVEL,
  RECRUIT_PRICE,
  recruitLimit,
  REPUTATION_LIMIT,
  SOLDIER_UPKEEP,
  warBetween,
} from './game.ts';
import type { GameState, Order, War } from './game.ts';
import type { CountryId, RegionId, World } from './model.ts';
import { PARTISAN_STRENGTH, uprising } from './partisans.ts';
import { between } from './random.ts';
import type { Dice } from './random.ts';
import { declarationChance, relationsBetween } from './relations.ts';
import { attackerStrength, defenderStrength, soldiersWorth } from './strength.ts';

/** The odds of an attack up to which a country the AI plays never makes it. */
export const AI_ODDS_NEVER = 0.8;

/** The odds of an attack from which a country the AI plays always makes it. */
export const AI_ODDS_CERTAIN = 1.25;

/** The share of a border region's people a country the AI plays keeps there as a garrison. */
export const AI_GARRISON_SHARE = 0.004;

/** The least a bad reputation leaves of the chance to declare war of a country the AI plays. */
export const AI_RESTRAINT_FLOOR = 0.05;

/**
 * The orders of `country` against every country at war with it, planned from its own garrisons as
 * they stand and the enemy's as `assumedGarrison` gives them: what it has seen, or an estimate.
 * Each of its regions next to an enemy rolls for each neighbouring region of any enemy, with a
 * chance that rises with the `attackOdds` from nothing at `AI_ODDS_NEVER` to a certainty at
 * `AI_ODDS_CERTAIN`, and sends what is `sendable`, half its garrison but never the guard its
 * partisans call for, at the weakest of those whose roll came up, the first of its neighbours among
 * equals; with none it stays. Then each of its regions away from the enemy sends what is sendable
 * one step towards the nearest region next to one, counted over the country's own regions, the
 * first on the map among equally near ones; a region with no way there stays.
 */
export function aiOrders(state: GameState, world: World, country: CountryId, dice: Dice): Order[] {
  const isFoe = enemyRegion(state, country);
  const regions = regionsOf(state, world, country);

  const attacks: Order[] = [];
  const steps = new Map<RegionId, number>();
  for (const region of regions) {
    if (![...neighboursOf(world, region)].some(isFoe)) continue;
    steps.set(region, 0);
    let target: RegionId | undefined;
    for (const neighbour of neighboursOf(world, region)) {
      if (!isFoe(neighbour)) continue;
      const odds = attackOdds(state, country, region, neighbour);
      if (dice.roll() >= between(odds, AI_ODDS_NEVER, AI_ODDS_CERTAIN)) continue;
      if (
        target === undefined ||
        assumedGarrison(state, country, neighbour) < assumedGarrison(state, country, target)
      ) {
        target = neighbour;
      }
    }
    if (target !== undefined) {
      attacks.push({ from: region, to: target, size: sendable(state, region) });
    }
  }

  // Steps to the front over the country's own regions, outwards from it.
  for (const [region, step] of steps) {
    for (const neighbour of neighboursOf(world, region)) {
      if (state.ownership[neighbour] === country && !steps.has(neighbour)) {
        steps.set(neighbour, step + 1);
      }
    }
  }

  const moves: Order[] = [];
  for (const region of regions) {
    const step = steps.get(region);
    const size = sendable(state, region);
    if (!step || size < 1) continue;
    const nearer = regions.find(
      (other) => steps.get(other) === step - 1 && neighboursOf(world, region).has(other),
    );
    if (nearer !== undefined) moves.push({ from: region, to: nearer, size });
  }
  return [...attacks, ...moves];
}

/**
 * The recruitment of `country`, planned from `state`, which `endTurn` gives once the forts of the
 * turn are paid for: first, in the order of the map, the soldiers each of its regions lacks of its
 * `guard`, as far as its treasury pays; then the rest of its treasury spent on its regions next to
 * a country at war with it, in proportion to their people, each rounded down; then, in the order of
 * the map, the soldiers each of its regions next to another country, at war with it or not, lacks
 * of `AI_GARRISON_SHARE` of its people, with a chance of the share of them it lacks, as far as the
 * treasury pays and the income of the turn feeds all of its recruits; each region held to its
 * limit, the coins left over kept.
 */
export function aiRecruits(
  state: GameState,
  world: World,
  country: CountryId,
  dice: Dice,
): Record<RegionId, number> {
  const recruits: Record<RegionId, number> = {};
  const regions = regionsOf(state, world, country);
  let affordable = affordableRecruits(state, country);
  for (const region of regions) {
    const lacking = guard(state, region) - (state.army[region] ?? 0);
    const size = Math.min(lacking, recruitLimit(state, region), affordable);
    if (size > 0) {
      recruits[region] = size;
      affordable -= size;
    }
  }
  const front = frontOf(state, world, country);
  const people = front.reduce((sum, region) => sum + (state.population[region] ?? 0), 0);
  for (const region of front) {
    const share = Math.floor((affordable * (state.population[region] ?? 0)) / people);
    const size = Math.min(recruitLimit(state, region) - (recruits[region] ?? 0), share);
    if (size > 0) recruits[region] = (recruits[region] ?? 0) + size;
  }
  const recruited = Object.values(recruits).reduce((sum, size) => sum + size, 0);
  const fed = Math.floor(Math.max(0, budget(state, country).income) / SOLDIER_UPKEEP);
  let left = Math.min(affordableRecruits(state, country), fed) - recruited;
  for (const region of regions) {
    if ([...neighboursOf(world, region)].every((other) => state.ownership[other] === country)) {
      continue;
    }
    const planned = recruits[region] ?? 0;
    const garrison = Math.floor((state.population[region] ?? 0) * AI_GARRISON_SHARE);
    const lacking = garrison - (state.army[region] ?? 0) - planned;
    if (lacking < 1 || dice.roll() >= between(lacking, 0, garrison)) continue;
    const size = Math.min(lacking, recruitLimit(state, region) - planned, left);
    if (size > 0) {
      recruits[region] = planned + size;
      left -= size;
    }
  }
  return recruits;
}

/**
 * The region whose fort `country` raises a level this turn, planned from the state as the turn
 * began: of its regions with a garrison and below `MAX_FORT_LEVEL` whose next level its treasury
 * pays for, the one whose garrison half the garrison of a foreign neighbour outnumbers most, as far
 * as it knows, each side at its strength, the first on the map among equals; none when no such
 * region is outnumbered. A region with no soldiers falls to any attacker, fort or none, so it is
 * passed over.
 */
export function aiFortify(
  state: GameState,
  world: World,
  country: CountryId,
): RegionId | undefined {
  const treasury = state.countries[country]?.treasury ?? 0;
  let weakest: RegionId | undefined;
  // How many times over the neighbour outnumbers the weakest region's defence: above 1 to count.
  let odds = 1;
  for (const region of regionsOf(state, world, country)) {
    const garrison = state.army[region] ?? 0;
    const level = fortLevel(state, region);
    if (garrison === 0 || level >= MAX_FORT_LEVEL || fortPrice(level + 1) > treasury) continue;
    const defence = defenderStrength(state, region).total;
    for (const neighbour of neighboursOf(world, region)) {
      const holder = state.ownership[neighbour];
      if (holder === undefined || holder === country) continue;
      const attack = Math.ceil(assumedGarrison(state, country, neighbour) / 2);
      const outnumbered =
        attack / soldiersWorth(garrison, defence, attackerStrength(state, holder));
      if (outnumbered > odds) {
        weakest = region;
        odds = outnumbered;
      }
    }
  }
  return weakest;
}

/**
 * The coins `country` sets aside for its spies on each of its borders, planned from the state as
 * the turn began. The borders it needs to see are those of its enemies next to it, or of every
 * neighbour when no enemy is next to it. Blind to one of them, it raises its sum by
 * `AI_ESPIONAGE_STEP`, from 0 to `AI_ESPIONAGE_START` of its income spread over its borders.
 * Seeing them all while its treasury does not pay for the recruits its front may take, it lowers
 * the sum by the step. Otherwise the sum stays. All its borders together get at most
 * `AI_ESPIONAGE_PEACE` of its income, or `AI_ESPIONAGE_WAR` with an enemy next to it.
 */
export function aiEspionage(state: GameState, world: World, country: CountryId): number {
  const borders = borderRegions(state, world, country);
  if (borders.length === 0) return 0;
  const neighbours = new Set(borders.flatMap((region) => state.ownership[region] ?? []));
  const foes = enemies(state, country).filter((enemy) => neighbours.has(enemy));
  const atWar = foes.length > 0;
  const income = Math.max(0, budget(state, country).income);
  const share = (part: number) => Math.floor((income * part) / borders.length);
  const sum = state.countries[country]?.espionage ?? 0;
  const blind = (atWar ? foes : [...neighbours]).some((other) => !outspies(state, country, other));
  let planned = sum;
  if (blind) {
    planned = sum > 0 ? Math.ceil(sum * (1 + AI_ESPIONAGE_STEP)) : share(AI_ESPIONAGE_START);
  } else if (atWar && affordableRecruits(state, country) < frontLimit(state, world, country)) {
    planned = Math.floor(sum * (1 - AI_ESPIONAGE_STEP));
  }
  return Math.min(planned, share(atWar ? AI_ESPIONAGE_WAR : AI_ESPIONAGE_PEACE));
}

/**
 * The whole percent of its income `country` spends on culture as the turn ends, planned from the
 * state as the turn began: `AI_CULTURE_SHARE` while it is at war with no one, and nothing at war.
 */
export function aiCulture(state: Pick<GameState, 'wars'>, country: CountryId): number {
  return enemies(state, country).length === 0 ? AI_CULTURE_SHARE : 0;
}

/** A declaration of war by `country` on `enemy`. */
export interface Declaration {
  readonly country: CountryId;
  readonly enemy: CountryId;
}

/** The number a country rolled to decide whether to declare war on a neighbour at peace with it. */
export interface WarRoll extends Declaration {
  readonly roll: number;
  /**
   * The chance the number was rolled against, which the relations of the two and the reputation of
   * the country gave.
   */
  readonly chance: number;
}

/**
 * The declarations of war the AI makes as `state` stands, and the rolls that decided. Each country
 * other than the player's rolls for each neighbour at peace with it on which its attacks find a
 * target, a region whose garrison what one of its own may send `outnumbers` as far as it knows, and
 * declares war when the roll falls below the chance `declarationChance` gives their relations,
 * `restrained` by its own reputation, the same against the player as against any other country; a
 * friendly country rolls and never declares.
 * Pairs roll in the order of the declaring country's id, then the target's, and a war declared
 * counts at once.
 */
export function aiDeclarations(
  state: GameState,
  world: World,
  dice: Dice,
): { declarations: Declaration[]; rolls: WarRoll[] } {
  const declarations: Declaration[] = [];
  const rolls: WarRoll[] = [];
  const atWar = (country: CountryId, enemy: CountryId) =>
    warBetween(state, country, enemy) !== undefined ||
    declarations.some((declared) => declared.country === enemy && declared.enemy === country);
  for (const country of [...world.countries.keys()].sort()) {
    if (country === state.country) continue;
    const reputation = state.countries[country]?.reputation ?? 0;
    for (const enemy of targets(state, world, country)) {
      if (atWar(country, enemy)) continue;
      const roll = dice.roll();
      const chance = restrained(
        declarationChance(relationsBetween(state, country, enemy)),
        reputation,
      );
      rolls.push({ country, enemy, roll, chance });
      if (roll < chance) declarations.push({ country, enemy });
    }
  }
  return { declarations, rolls };
}

/**
 * What `reputation` leaves of a country's chance to declare war: the square of what it is short of
 * the worst, and never less than `AI_RESTRAINT_FLOOR`.
 */
function restrained(chance: number, reputation: number): number {
  const left = 1 - Math.abs(reputation) / REPUTATION_LIMIT;
  return chance * Math.max(AI_RESTRAINT_FLOOR, left * left);
}

/** The number a war between two countries rolled to decide whether to end in peace. */
export interface PeaceRoll {
  readonly sides: War['sides'];
  readonly roll: number;
}

/**
 * The wars between two countries other than the player's that end in peace as `state` stands, and
 * the rolls that decided: each war calm for `PEACE_CALM_TURNS` rolls, in the order of its pair, and
 * ends when the roll falls below `AI_PEACE_CHANCE`.
 */
export function aiPeace(
  state: GameState,
  dice: Dice,
): { peace: War['sides'][]; rolls: PeaceRoll[] } {
  const calm = state.wars
    .filter((war) => !war.sides.includes(state.country) && calmTurnsLeft(war, state.turn) === 0)
    .map(({ sides }) => sides)
    .sort((one, other) => (one.join() < other.join() ? -1 : 1));
  const rolls = calm.map((sides) => ({ sides, roll: dice.roll() }));
  const peace = rolls.filter(({ roll }) => roll < AI_PEACE_CHANCE).map(({ sides }) => sides);
  return { peace, rolls };
}

/**
 * The countries on which the attacks of `country` find a target: a neighbouring region of theirs
 * whose garrison what one of its own may send `outnumbers` as far as it knows, in the order of
 * their ids.
 */
function targets(state: GameState, world: World, country: CountryId): CountryId[] {
  const found = new Set<CountryId>();
  for (const region of regionsOf(state, world, country)) {
    for (const neighbour of neighboursOf(world, region)) {
      const holder = state.ownership[neighbour];
      if (
        holder !== undefined &&
        holder !== country &&
        outnumbers(state, country, region, neighbour)
      ) {
        found.add(holder);
      }
    }
  }
  return [...found].sort();
}

/** Whether a region is held by a country at war with `country`. */
function enemyRegion(state: GameState, country: CountryId): (region: RegionId) => boolean {
  const foes = new Set(enemies(state, country));
  return (region) => {
    const holder = state.ownership[region];
    return holder !== undefined && foes.has(holder);
  };
}

/** The regions of `country` next to one of a country at war with it, in the order of the map. */
function frontOf(state: GameState, world: World, country: CountryId): RegionId[] {
  const isFoe = enemyRegion(state, country);
  return regionsOf(state, world, country).filter((region) =>
    [...neighboursOf(world, region)].some(isFoe),
  );
}

/** The most the front of `country` recruits in a turn. */
function frontLimit(state: GameState, world: World, country: CountryId): number {
  return frontOf(state, world, country).reduce(
    (sum, region) => sum + recruitLimit(state, region),
    0,
  );
}

/** The recruits the treasury of `country` pays for. */
function affordableRecruits(state: GameState, country: CountryId): number {
  return Math.floor((state.countries[country]?.treasury ?? 0) / RECRUIT_PRICE);
}

/** The regions `country` holds, in the order of the map. */
function regionsOf(state: GameState, world: World, country: CountryId): RegionId[] {
  return [...world.regions.keys()].filter((region) => state.ownership[region] === country);
}

function neighboursOf(world: World, region: RegionId): ReadonlySet<RegionId> {
  return world.neighbours.get(region) ?? new Set();
}

/**
 * What the AI sends out of `region`: half its garrison, rounded up, held to what is above its
 * `guard`.
 */
function sendable(state: GameState, region: RegionId): number {
  const garrison = state.army[region] ?? 0;
  return Math.max(0, Math.min(Math.ceil(garrison / 2), garrison - guard(state, region)));
}

/**
 * The soldiers the garrison of `region` needs to hold against the partisans `uprising` raises
 * there this turn: what they are worth at its `defenderStrength`, rounded up; 0 where none rise.
 */
function guard(state: GameState, region: RegionId): number {
  const rising = uprising(state, region);
  if (!rising) return 0;
  const defence = defenderStrength(state, region).total;
  return Math.ceil(soldiersWorth(rising.partisans, PARTISAN_STRENGTH, defence));
}

/**
 * What is `sendable` from `from`, a region of `country`, against what the garrison the country takes
 * `to` to hold is worth, its soldiers at `defenderStrength` against the country's
 * `attackerStrength`: 1 at equal forces, 0 with nobody to send and no end to it against nobody.
 */
function attackOdds(state: GameState, country: CountryId, from: RegionId, to: RegionId): number {
  const size = sendable(state, from);
  if (size === 0) return 0;
  const garrison = assumedGarrison(state, country, to);
  const defence = defenderStrength(state, to).total;
  return size / soldiersWorth(garrison, defence, attackerStrength(state, country));
}

/** Whether an attack from `from`, a region of `country`, on `to` has the `attackOdds` on its side. */
function outnumbers(state: GameState, country: CountryId, from: RegionId, to: RegionId): boolean {
  return attackOdds(state, country, from, to) > 1;
}
