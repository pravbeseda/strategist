import type { CountryId, RegionId, World } from './model.ts';

/** A turn stands for a quarter, so that rates can be stated per year, as real statistics are. */
export const TURNS_PER_YEAR = 4;

// shortcut: one rate for all; once the growth formula exists, rates are computed per country from
// the first turn.
export const ANNUAL_GROWTH = 0.005;

/**
 * A detachment of `size` soldiers to march from `from` to `to` when its place in the queue comes at
 * the end of the turn: it joins the garrison there if the player holds `to` by then, and fights it
 * otherwise.
 */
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
  /** The owner of each region, changed by battles. */
  readonly ownership: Readonly<Record<RegionId, CountryId>>;
  /** People in each region, unrounded. */
  readonly population: Readonly<Record<RegionId, number>>;
  /** Soldiers in each region, those ordered out included until their orders run. */
  readonly army: Readonly<Record<RegionId, number>>;
  /** The queue, run in this order; at most one order from a region to each target. */
  readonly orders: readonly Order[];
}

export function newGame(world: World, country: CountryId): GameState {
  return {
    turn: 1,
    country,
    ownership: Object.fromEntries(world.ownership),
    population: Object.fromEntries(world.population),
    army: Object.fromEntries(world.army),
    orders: [],
  };
}

/**
 * Runs the queue and moves the game one turn on. Each order in turn takes its soldiers out of their
 * garrison and goes to its target as it stands by then: into a region of the player's it joins the
 * garrison; into a foreign one it fights, each side losing as many soldiers as the smaller one has,
 * and captures the region if any of the detachment are left.
 */
export function endTurn(state: GameState): GameState {
  const growth = (1 + ANNUAL_GROWTH) ** (1 / TURNS_PER_YEAR);
  const army = { ...state.army };
  const ownership = { ...state.ownership };
  for (const { from, to, size } of state.orders) {
    army[from] = (army[from] ?? 0) - size;
    const garrison = army[to] ?? 0;
    if (ownership[to] === state.country) {
      army[to] = garrison + size;
    } else {
      army[to] = Math.abs(size - garrison);
      if (size > garrison) ownership[to] = state.country;
    }
  }
  return {
    ...state,
    turn: state.turn + 1,
    ownership,
    population: Object.fromEntries(
      Object.entries(state.population).map(([region, people]) => [region, people * growth]),
    ),
    army,
    orders: [],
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
