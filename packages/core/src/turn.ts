import { aiOrders } from './ai.ts';
import { budget, withRecruits } from './game.ts';
import type { GameState, Order } from './game.ts';
import type { CountryId, RegionId, World } from './model.ts';
import { shuffle } from './random.ts';

/** A turn stands for a quarter, so that rates can be stated per year, as real statistics are. */
export const TURNS_PER_YEAR = 4;

// shortcut: one rate for all; once the growth formula exists, rates are computed per country from
// the first turn.
export const ANNUAL_GROWTH = 0.005;

const TURN_GROWTH = (1 + ANNUAL_GROWTH) ** (1 / TURNS_PER_YEAR);

/** The people a turn adds to a population. */
export function growthPerTurn(population: number): number {
  return population * (TURN_GROWTH - 1);
}

/** A fight for `region` between the detachment of `attacker` and the garrison of `defender`. */
export interface Battle {
  readonly region: RegionId;
  readonly attacker: CountryId;
  readonly defender: CountryId;
  /** The soldiers of each side as the battle began. */
  readonly attackers: number;
  readonly defenders: number;
  /** Whether the attacker took the region. */
  readonly captured: boolean;
}

/** A turn played: the state it ended in and the battles fought, in the order they were fought. */
export interface Turn {
  readonly state: GameState;
  readonly battles: readonly Battle[];
}

interface CountryOrder extends Order {
  readonly country: CountryId;
}

/**
 * Plays the turn and moves the game one turn on. The player's queue and those the AI plans for
 * every country at war run slice by slice: the first order of each, in an order the seed decides,
 * then the second, and so on. An order is skipped once its region has changed hands during the
 * turn, even when won back, and takes what is left of the garrison when fewer soldiers stand there
 * than it was given. It goes to its target as it stands by then: into a region of its own country
 * it joins the garrison; into another it fights, each side losing as many soldiers as the smaller
 * one has, and captures the region if any of the detachment are left. A battle with the player
 * starts a war; countries at war fight only the player. The player's recruits join their garrisons
 * before the queues run, so they defend but march from the next turn. Once the battles are over,
 * every country adds to its treasury the income `budget` gives for the regions it holds, before the
 * people grow.
 */
export function endTurn(state: GameState, world: World): Turn {
  const queues = [
    state.orders.map((order) => ({ ...order, country: state.country })),
    ...[...state.wars]
      .sort()
      .map((country) => aiOrders(state, world, country).map((order) => ({ ...order, country }))),
  ];
  const recruited = withRecruits(state, state.recruits);
  const army = { ...recruited.army };
  const ownership = { ...state.ownership };
  const wars = [...state.wars];
  const battles: Battle[] = [];
  // Whoever took or retook a region this turn did not start it there, so it sends no more orders.
  const changedHands = new Set<RegionId>();

  const run = ({ country, from, to, size: ordered }: CountryOrder) => {
    const holder = ownership[to];
    if (changedHands.has(from) || holder === undefined) return;
    if (holder !== country && country !== state.country && holder !== state.country) return;
    const size = Math.min(ordered, army[from] ?? 0);
    if (size < 1) return;
    army[from] = (army[from] ?? 0) - size;
    const garrison = army[to] ?? 0;
    if (holder === country) {
      army[to] = garrison + size;
      return;
    }
    army[to] = Math.abs(size - garrison);
    if (size > garrison) {
      ownership[to] = country;
      changedHands.add(to);
    }
    battles.push({
      region: to,
      attacker: country,
      defender: holder,
      attackers: size,
      defenders: garrison,
      captured: size > garrison,
    });
    const enemy = country === state.country ? holder : country;
    if (!wars.includes(enemy)) wars.push(enemy);
  };

  let seed = state.seed;
  const slices = Math.max(0, ...queues.map((queue) => queue.length));
  for (let place = 0; place < slices; place++) {
    const slice = shuffle(
      queues.flatMap((queue) => queue.slice(place, place + 1)),
      seed,
    );
    seed = slice.seed;
    slice.items.forEach(run);
  }

  const afterBattles = { ownership, population: recruited.population, army };
  return {
    state: {
      ...state,
      turn: state.turn + 1,
      wars,
      seed,
      countries: Object.fromEntries(
        Object.entries(recruited.countries).map(([country, values]) => [
          country,
          { ...values, treasury: values.treasury + budget(afterBattles, country).income },
        ]),
      ),
      ownership,
      population: Object.fromEntries(
        Object.entries(recruited.population).map(([region, people]) => [
          region,
          people * TURN_GROWTH,
        ]),
      ),
      army,
      orders: [],
      recruits: {},
    },
    battles,
  };
}
