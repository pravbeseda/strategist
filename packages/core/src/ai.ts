import { DEFENCE_FACTOR, RECRUIT_PRICE, recruitLimit, WAR_CHANCE, warBetween } from './game.ts';
import type { GameState, Order } from './game.ts';
import type { CountryId, RegionId, World } from './model.ts';
import { draw } from './random.ts';
import type { Seed } from './random.ts';

/**
 * The orders of `country`, at war with the player, planned from the garrisons as they stand. Each
 * of its regions next to the player sends half its garrison, rounded up, at the weakest neighbouring
 * region of the player's that half outnumbers `DEFENCE_FACTOR` times over, the first of its
 * neighbours among equals, and otherwise stays. Then each of its regions away from the player sends
 * half its garrison one step towards the nearest region next to the player, counted over the
 * country's own regions, the first on the map among equally near ones; a region with no way there
 * stays.
 */
export function aiOrders(state: GameState, world: World, country: CountryId): Order[] {
  const regions = [...world.regions.keys()].filter((region) => state.ownership[region] === country);
  const neighbours = (region: RegionId) => world.neighbours.get(region) ?? new Set<RegionId>();
  const half = (region: RegionId) => Math.ceil((state.army[region] ?? 0) / 2);

  const attacks: Order[] = [];
  const steps = new Map<RegionId, number>();
  for (const region of regions) {
    if (!isFront(state, world, region)) continue;
    steps.set(region, 0);
    const size = half(region);
    let target: RegionId | undefined;
    let weakest = size / DEFENCE_FACTOR;
    for (const neighbour of neighbours(region)) {
      const defenders = state.army[neighbour] ?? 0;
      if (state.ownership[neighbour] === state.country && defenders < weakest) {
        target = neighbour;
        weakest = defenders;
      }
    }
    if (target !== undefined) attacks.push({ from: region, to: target, size });
  }

  // Steps to the front over the country's own regions, outwards from it.
  for (const [region, step] of steps) {
    for (const neighbour of neighbours(region)) {
      if (state.ownership[neighbour] === country && !steps.has(neighbour)) {
        steps.set(neighbour, step + 1);
      }
    }
  }

  const moves: Order[] = [];
  for (const region of regions) {
    const step = steps.get(region);
    const size = half(region);
    if (!step || size < 1) continue;
    const nearer = regions.find(
      (other) => steps.get(other) === step - 1 && neighbours(region).has(other),
    );
    if (nearer !== undefined) moves.push({ from: region, to: nearer, size });
  }
  return [...attacks, ...moves];
}

/**
 * The recruitment of `country`, at war with the player, planned from the state as the turn began:
 * its whole treasury spent on its regions next to the player, in proportion to their people, each
 * rounded down and held to its limit, the coins left over kept.
 */
export function aiRecruits(
  state: GameState,
  world: World,
  country: CountryId,
): Record<RegionId, number> {
  const front = [...world.regions.keys()].filter(
    (region) => state.ownership[region] === country && isFront(state, world, region),
  );
  const people = front.reduce((sum, region) => sum + (state.population[region] ?? 0), 0);
  const affordable = Math.floor((state.countries[country]?.treasury ?? 0) / RECRUIT_PRICE);
  const recruits: Record<RegionId, number> = {};
  for (const region of front) {
    const share = Math.floor((affordable * (state.population[region] ?? 0)) / people);
    const size = Math.min(recruitLimit(state, region), share);
    if (size > 0) recruits[region] = size;
  }
  return recruits;
}

/** The number a country at peace drew to decide whether to declare war on the player. */
export interface WarRoll {
  readonly country: CountryId;
  readonly roll: number;
}

/**
 * The countries at peace with the player that declare war on it as `state` stands, the rolls that
 * decided, both in the order of their ids, and the seed after the rolls: each whose `aiOrders`
 * would attack a region of the player's draws a number from the seed, and declares when it falls
 * below `WAR_CHANCE`.
 */
export function aiDeclarations(
  state: GameState,
  world: World,
): { countries: CountryId[]; rolls: WarRoll[]; seed: Seed } {
  const rolls: WarRoll[] = [];
  let seed = state.seed;
  for (const country of [...world.countries.keys()].sort()) {
    if (country === state.country || warBetween(state, country, state.country)) continue;
    const orders = aiOrders(state, world, country);
    if (!orders.some(({ to }) => state.ownership[to] === state.country)) continue;
    const drawn = draw(seed);
    seed = drawn.seed;
    rolls.push({ country, roll: drawn.value });
  }
  const countries = rolls.filter(({ roll }) => roll < WAR_CHANCE).map(({ country }) => country);
  return { countries, rolls, seed };
}

/** Whether `region` borders a region of the player's. */
function isFront(state: GameState, world: World, region: RegionId): boolean {
  return [...(world.neighbours.get(region) ?? [])].some(
    (other) => state.ownership[other] === state.country,
  );
}
