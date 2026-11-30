import type { GameState, Order } from './game.ts';
import type { CountryId, RegionId, World } from './model.ts';

/**
 * The orders of `country`, at war with the player, planned from the garrisons as they stand: each
 * of its regions next to the player sends half its garrison, rounded up, at the weakest neighbouring
 * region of the player's that half outnumbers, the first of its neighbours among equals, and
 * otherwise stays.
 */
export function aiOrders(state: GameState, world: World, country: CountryId): Order[] {
  const orders: Order[] = [];
  for (const region of world.regions.keys()) {
    if (state.ownership[region] !== country) continue;
    const size = Math.ceil((state.army[region] ?? 0) / 2);
    let target: RegionId | undefined;
    let weakest = size;
    for (const neighbour of world.neighbours.get(region) ?? []) {
      const defenders = state.army[neighbour] ?? 0;
      if (state.ownership[neighbour] === state.country && defenders < weakest) {
        target = neighbour;
        weakest = defenders;
      }
    }
    if (target !== undefined) orders.push({ from: region, to: target, size });
  }
  return orders;
}
