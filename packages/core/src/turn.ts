import { aiDeclarations, aiOrders, aiRecruits } from './ai.ts';
import type { WarRoll } from './ai.ts';
import { budget, DEFENCE_FACTOR, enemies, sidesOf, SOLDIER_UPKEEP, withRecruits } from './game.ts';
import type { CountryState, GameState, Order, Sighting, War } from './game.ts';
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
  /** The soldiers of each side after the battle: the winner's only, or none after a tie. */
  readonly attackersLeft: number;
  readonly defendersLeft: number;
  /** Whether the attacker took the region. */
  readonly captured: boolean;
}

/** A turn played: the state it ended in and the battles fought, in the order they were fought. */
export interface Turn {
  readonly state: GameState;
  readonly battles: readonly Battle[];
  /** The countries that declared war on the player at the end of the turn, in the order of ids. */
  readonly declarations: readonly CountryId[];
  /** The roll of each country that weighed a declaration, in the order of ids. */
  readonly warRolls: readonly WarRoll[];
  /** The countries other than the player's that lost their last region, in the order of ids. */
  readonly destroyed: readonly CountryId[];
  /** The player's soldiers who deserted unpaid at the end of the turn. */
  readonly deserters: number;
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
 * it joins the garrison; into another it fights, each defender worth `DEFENCE_FACTOR` attackers: a
 * detachment above that many times the garrison captures the region with what is left over, and a
 * smaller one falls, taking a defender for every `DEFENCE_FACTOR` attackers. A battle with the
 * player starts a war; countries at war fight only the player. A war's calm begins with the next
 * turn, and begins anew whenever its country takes a region of the player's; a country that loses
 * its last region is destroyed, and a war with a country holding none ends. Each battle gives the
 * player a sighting of its region's garrison as the battle left it, the last battle for a region
 * deciding, and the regions the player holds lose theirs. The recruits of the player and of every
 * country at war, which the AI plans from the state as the turn began, join their garrisons before
 * the queues run, so they defend but march from the next turn. Once the
 * battles are over, every country adds to its treasury the income `budget` gives for the regions it
 * holds. A treasury this leaves below 0 is cleared by the soldiers it cannot pay, who desert to the
 * people of their regions before the people grow. Last, the countries at peace that
 * `aiDeclarations` picks from the state the turn ended in declare war, calm from the next turn.
 */
export function endTurn(state: GameState, world: World): Turn {
  const atWar = enemies(state, state.country);
  const queues = [
    state.orders.map((order) => ({ ...order, country: state.country })),
    ...atWar.map((country) =>
      aiOrders(state, world, country).map((order) => ({ ...order, country })),
    ),
  ];
  const recruits = atWar.reduce(
    (all, country) => ({ ...all, ...aiRecruits(state, world, country) }),
    state.recruits,
  );
  const recruited = withRecruits(state, recruits);
  const army = { ...recruited.army };
  const ownership = { ...state.ownership };
  const wars = new Map<string, War>(state.wars.map((war) => [war.sides.join(), war]));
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
    const captured = size > garrison * DEFENCE_FACTOR;
    const attackersLeft = captured ? size - garrison * DEFENCE_FACTOR : 0;
    const defendersLeft = captured ? 0 : garrison - Math.floor(size / DEFENCE_FACTOR);
    army[to] = attackersLeft + defendersLeft;
    if (captured) {
      ownership[to] = country;
      changedHands.add(to);
    }
    battles.push({
      region: to,
      attacker: country,
      defender: holder,
      attackers: size,
      defenders: garrison,
      attackersLeft,
      defendersLeft,
      captured,
    });
    const sides = sidesOf(country, holder);
    if (!wars.has(sides.join()) || (captured && country !== state.country)) {
      wars.set(sides.join(), { sides, calmSince: state.turn + 1 });
    }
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

  const sightings = battles.map(
    ({ region, attackersLeft, defendersLeft }): [RegionId, Sighting] => [
      region,
      { turn: state.turn, soldiers: attackersLeft + defendersLeft },
    ],
  );
  // Later entries win, so the last battle for a region decides.
  const intel = Object.fromEntries(
    [...Object.entries(state.intel), ...sightings].filter(
      ([region]) => ownership[region] !== state.country,
    ),
  );

  const holders = new Set(Object.values(ownership));
  const destroyed = [...new Set(Object.values(state.ownership))]
    .filter((country) => country !== state.country && !holders.has(country))
    .sort();

  const afterBattles = { ownership, population: recruited.population, army };
  const countries: Record<CountryId, CountryState> = {};
  const unpaid: [CountryId, number][] = [];
  for (const [country, values] of Object.entries(recruited.countries)) {
    const treasury = values.treasury + budget(afterBattles, country).income;
    countries[country] = { ...values, treasury: Math.max(0, treasury) };
    if (treasury < 0) unpaid.push([country, Math.ceil(-treasury / SOLDIER_UPKEEP)]);
  }
  const population = { ...recruited.population };
  for (const [country, deserters] of unpaid) {
    const regions = [...world.regions.keys()].filter((region) => ownership[region] === country);
    desert(regions, deserters, army, population);
  }

  const ended: GameState = {
    ...state,
    turn: state.turn + 1,
    // Not only the countries destroyed this turn: an older save may hold a war with an earlier one.
    // The player's wars outlast their fall, so that the last turn still shows who took them.
    wars: [...wars.values()].filter(({ sides }) =>
      sides.every((side) => side === state.country || holders.has(side)),
    ),
    seed,
    countries,
    ownership,
    population: Object.fromEntries(
      Object.entries(population).map(([region, people]) => [region, people * TURN_GROWTH]),
    ),
    army,
    orders: [],
    recruits: {},
    intel,
  };
  const declared = aiDeclarations(ended, world);
  return {
    state: {
      ...ended,
      wars: [
        ...ended.wars,
        ...declared.countries.map((country) => ({
          sides: sidesOf(country, state.country),
          calmSince: ended.turn,
        })),
      ],
      seed: declared.seed,
    },
    battles,
    declarations: declared.countries,
    warRolls: declared.rolls,
    destroyed,
    deserters: unpaid.find(([country]) => country === state.country)?.[1] ?? 0,
  };
}

/**
 * Sends `deserters` soldiers of `regions`, listed in map order, home to the people of their
 * regions: from each garrison in proportion to its size, rounded down, and the rest one from each
 * of the largest garrisons, the first on the map among equals.
 */
function desert(
  regions: readonly RegionId[],
  deserters: number,
  army: Record<RegionId, number>,
  population: Record<RegionId, number>,
): void {
  const soldiers = regions.reduce((sum, region) => sum + (army[region] ?? 0), 0);
  const shares = regions.map((region) => {
    const garrison = army[region] ?? 0;
    return { region, garrison, lost: Math.floor((garrison * deserters) / soldiers) };
  });
  let rest = deserters - shares.reduce((sum, { lost }) => sum + lost, 0);
  // The sort is stable, so equal garrisons keep their order on the map.
  for (const share of [...shares].sort((a, b) => b.garrison - a.garrison)) {
    if (rest === 0) break;
    share.lost += 1;
    rest -= 1;
  }
  for (const { region, lost } of shares) {
    army[region] = (army[region] ?? 0) - lost;
    population[region] = (population[region] ?? 0) + lost;
  }
}
