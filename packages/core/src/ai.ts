import type { GameState, Order } from './game.ts';
import type { CountryId, RegionId, World } from './model.ts';

/**
 * The orders of `country`, at war with the player, planned from the garrisons as they stand. Each
 * of its regions next to the player sends half its garrison, rounded up, at the weakest neighbouring
 * region of the player's that half outnumbers, the first of its neighbours among equals, and
 * otherwise stays. Then each of its regions away from the player sends half its garrison one step
 * towards the nearest region next to the player, counted over the country's own regions, the first
 * on the map among equally near ones; a region with no way there stays.
 */
export function aiOrders(state: GameState, world: World, country: CountryId): Order[] {
  const regions = [...world.regions.keys()].filter((region) => state.ownership[region] === country);
  const neighbours = (region: RegionId) => world.neighbours.get(region) ?? new Set<RegionId>();
  const half = (region: RegionId) => Math.ceil((state.army[region] ?? 0) / 2);

  const attacks: Order[] = [];
  const steps = new Map<RegionId, number>();
  for (const region of regions) {
    const front = [...neighbours(region)].some((other) => state.ownership[other] === state.country);
    if (!front) continue;
    steps.set(region, 0);
    const size = half(region);
    let target: RegionId | undefined;
    let weakest = size;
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
