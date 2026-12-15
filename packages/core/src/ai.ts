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
  warBetween,
} from './game.ts';
import type { GameState, Order, War } from './game.ts';
import type { CountryId, RegionId, World } from './model.ts';
import { PARTISAN_STRENGTH, uprising } from './partisans.ts';
import { draw } from './random.ts';
import type { Seed } from './random.ts';
import { declarationChance, relationsBetween } from './relations.ts';
import { attackerStrength, defenderStrength, soldiersWorth } from './strength.ts';

/**
 * The orders of `country` against every country at war with it, planned from its own garrisons as
 * they stand and the enemy's as `assumedGarrison` gives them: what it has seen, or an estimate.
 * Each of its regions next to an enemy sends what is `sendable`, half its garrison but never the
 * guard its partisans call for, at the weakest neighbouring region of any enemy whose garrison that
 * `outnumbers`, the first of its neighbours among equals, and otherwise stays. Then each of its
 * regions away from the enemy sends what is sendable one step towards the nearest region next to
 * one, counted over the country's own regions, the first on the map among equally near ones; a
 * region with no way there stays.
 */
export function aiOrders(state: GameState, world: World, country: CountryId): Order[] {
  const isFoe = enemyRegion(state, country);
  const regions = regionsOf(state, world, country);

  const attacks: Order[] = [];
  const steps = new Map<RegionId, number>();
  for (const region of regions) {
    if (![...neighboursOf(world, region)].some(isFoe)) continue;
    steps.set(region, 0);
    let target: RegionId | undefined;
    for (const neighbour of neighboursOf(world, region)) {
      if (!isFoe(neighbour) || !outnumbers(state, world, country, region, neighbour)) continue;
      if (
        target === undefined ||
        assumedGarrison(state, country, neighbour) < assumedGarrison(state, country, target)
      ) {
        target = neighbour;
      }
    }
    if (target !== undefined) {
      attacks.push({ from: region, to: target, size: sendable(state, world, region) });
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
    const size = sendable(state, world, region);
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
 * a country at war with it, in proportion to their people, each rounded down; each region held to
 * its limit, the coins left over kept.
 */
export function aiRecruits(
  state: GameState,
  world: World,
  country: CountryId,
): Record<RegionId, number> {
  const recruits: Record<RegionId, number> = {};
  let affordable = affordableRecruits(state, country);
  for (const region of regionsOf(state, world, country)) {
    const lacking = guard(state, world, region) - (state.army[region] ?? 0);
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
    const defence = defenderStrength(state, world, region).total;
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

/** The number a country drew to decide whether to declare war on a neighbour at peace with it. */
export interface WarRoll extends Declaration {
  readonly roll: number;
  /** The chance the number was drawn against, which the relations of the two gave. */
  readonly chance: number;
}

/**
 * The declarations of war the AI makes as `state` stands, the rolls that decided, and the seed after
 * the rolls. Each country other than the player's draws a number from the seed for each neighbour at
 * peace with it on which its attacks find a target, a region whose garrison what one of its own
 * may send `outnumbers` as far as it knows, and declares war when the number falls below the
 * chance `declarationChance` gives their relations, the same against the player as against any
 * other country; a friendly country draws and never declares.
 * Pairs draw in the order of the declaring country's id, then the target's, and a war declared
 * counts at once.
 */
export function aiDeclarations(
  state: GameState,
  world: World,
): { declarations: Declaration[]; rolls: WarRoll[]; seed: Seed } {
  const declarations: Declaration[] = [];
  const rolls: WarRoll[] = [];
  const atWar = (country: CountryId, enemy: CountryId) =>
    warBetween(state, country, enemy) !== undefined ||
    declarations.some((declared) => declared.country === enemy && declared.enemy === country);
  let seed = state.seed;
  for (const country of [...world.countries.keys()].sort()) {
    if (country === state.country) continue;
    for (const enemy of targets(state, world, country)) {
      if (atWar(country, enemy)) continue;
      const drawn = draw(seed);
      seed = drawn.seed;
      const chance = declarationChance(relationsBetween(state, country, enemy));
      rolls.push({ country, enemy, roll: drawn.value, chance });
      if (drawn.value < chance) declarations.push({ country, enemy });
    }
  }
  return { declarations, rolls, seed };
}

/** The number a war between two countries drew to decide whether to end in peace. */
export interface PeaceRoll {
  readonly sides: War['sides'];
  readonly roll: number;
}

/**
 * The wars between two countries other than the player's that end in peace as `state` stands, the
 * rolls that decided, and the seed after the rolls: each war calm for `PEACE_CALM_TURNS` draws a
 * number from the seed, in the order of its pair, and ends when it falls below `AI_PEACE_CHANCE`.
 */
export function aiPeace(state: GameState): {
  peace: War['sides'][];
  rolls: PeaceRoll[];
  seed: Seed;
} {
  const calm = state.wars
    .filter((war) => !war.sides.includes(state.country) && calmTurnsLeft(war, state.turn) === 0)
    .map(({ sides }) => sides)
    .sort((one, other) => (one.join() < other.join() ? -1 : 1));
  const rolls: PeaceRoll[] = [];
  let seed = state.seed;
  for (const sides of calm) {
    const drawn = draw(seed);
    seed = drawn.seed;
    rolls.push({ sides, roll: drawn.value });
  }
  const peace = rolls.filter(({ roll }) => roll < AI_PEACE_CHANCE).map(({ sides }) => sides);
  return { peace, rolls, seed };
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
        outnumbers(state, world, country, region, neighbour)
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
function sendable(state: GameState, world: World, region: RegionId): number {
  const garrison = state.army[region] ?? 0;
  return Math.max(0, Math.min(Math.ceil(garrison / 2), garrison - guard(state, world, region)));
}

/**
 * The soldiers the garrison of `region` needs to hold against the partisans `uprising` raises
 * there this turn: what they are worth at its `defenderStrength`, rounded up; 0 where none rise.
 */
function guard(state: GameState, world: World, region: RegionId): number {
  const rising = uprising(state, region);
  if (!rising) return 0;
  const defence = defenderStrength(state, world, region).total;
  return Math.ceil(soldiersWorth(rising.partisans, PARTISAN_STRENGTH, defence));
}

/**
 * Whether what is `sendable` from `from`, a region of `country`, is more than the garrison the
 * country takes `to` to hold is worth, its soldiers at `defenderStrength` against the country's
 * `attackerStrength`.
 */
function outnumbers(
  state: GameState,
  world: World,
  country: CountryId,
  from: RegionId,
  to: RegionId,
): boolean {
  const garrison = assumedGarrison(state, country, to);
  const defence = defenderStrength(state, world, to).total;
  return (
    sendable(state, world, from) >
    soldiersWorth(garrison, defence, attackerStrength(state, country))
  );
}
