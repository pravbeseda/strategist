import type { CountryId, RegionId, World } from './model.ts';

/** A turn stands for a quarter, so that rates can be stated per year, as real statistics are. */
export const TURNS_PER_YEAR = 4;

// shortcut: one rate for all; once the growth formula exists, rates are computed per country from
// the first turn.
export const ANNUAL_GROWTH = 0.005;

/** A detachment on the march: it left `from` when ordered and joins `to` at the end of the turn. */
export interface Order {
  readonly from: RegionId;
  readonly to: RegionId;
  readonly size: number;
}

/** The game in progress: plain data, so that it can be saved and sent as it is. */
export interface GameState {
  readonly turn: number;
  /** The country the player governs. */
  readonly country: CountryId;
  /** People in each region, unrounded. */
  readonly population: Readonly<Record<RegionId, number>>;
  /** Soldiers standing in each region; detachments on the march are in `orders`. */
  readonly army: Readonly<Record<RegionId, number>>;
  /** At most one order from a region to each target. */
  readonly orders: readonly Order[];
}

export function newGame(world: World, country: CountryId): GameState {
  return {
    turn: 1,
    country,
    population: Object.fromEntries(world.population),
    army: Object.fromEntries(world.army),
    orders: [],
  };
}

export function endTurn(state: GameState): GameState {
  const growth = (1 + ANNUAL_GROWTH) ** (1 / TURNS_PER_YEAR);
  const army = { ...state.army };
  for (const { to, size } of state.orders) army[to] = (army[to] ?? 0) + size;
  return {
    ...state,
    turn: state.turn + 1,
    population: Object.fromEntries(
      Object.entries(state.population).map(([region, people]) => [region, people * growth]),
    ),
    army,
    orders: [],
  };
}

/** Whether a detachment of `country` may march from `from` to `to`: its own neighbouring regions. */
export function isOrderRoute(
  world: World,
  country: CountryId,
  from: RegionId,
  to: RegionId,
): boolean {
  return (
    world.ownership.get(from) === country &&
    world.ownership.get(to) === country &&
    world.neighbours.get(from)?.has(to) === true
  );
}

/** The regions a detachment of the player's can march to from `from` this turn. */
export function orderTargets(state: GameState, world: World, from: RegionId): RegionId[] {
  if ((state.army[from] ?? 0) < 1) return [];
  return [...(world.neighbours.get(from) ?? [])].filter((to) =>
    isOrderRoute(world, state.country, from, to),
  );
}

/**
 * Sends a detachment of the player's on the march: it leaves its garrison at once and merges into
 * an order already going the same way. Throws `RangeError` for a route or a size the rules forbid.
 */
export function giveOrder(state: GameState, world: World, order: Order): GameState {
  const { from, to, size } = order;
  const garrison = state.army[from] ?? 0;
  if (!isOrderRoute(world, state.country, from, to)) {
    throw new RangeError(`No march from "${from}" to "${to}" for ${state.country}`);
  }
  if (!Number.isSafeInteger(size) || size < 1 || size > garrison) {
    throw new RangeError(
      `A detachment of ${String(size)} cannot leave a garrison of ${String(garrison)}`,
    );
  }
  const marching = state.orders.find((other) => other.from === from && other.to === to);
  return {
    ...state,
    army: { ...state.army, [from]: garrison - size },
    orders: marching
      ? state.orders.map((other) =>
          other === marching ? { ...other, size: other.size + size } : other,
        )
      : [...state.orders, order],
  };
}

/** Calls a detachment back to its garrison; a route without an order leaves the state as it is. */
export function cancelOrder(state: GameState, from: RegionId, to: RegionId): GameState {
  const order = state.orders.find((other) => other.from === from && other.to === to);
  if (!order) return state;
  return {
    ...state,
    army: { ...state.army, [from]: (state.army[from] ?? 0) + order.size },
    orders: state.orders.filter((other) => other !== order),
  };
}
