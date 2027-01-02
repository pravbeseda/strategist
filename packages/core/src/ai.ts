import { knownArmiesAbroad, wayOut } from './abroad.ts';
import { ALLIANCE } from './alliance-rules.ts';
import { ARMY, cheapestTraining, soldiersFor } from './army.ts';
import { BATTLE_ODDS } from './battles.ts';
import { budget, shareFor, tradeShares } from './budget.ts';
import { attitudeShare, isOwnLand } from './culture.ts';
import {
  AI_ESPIONAGE_PEACE,
  AI_ESPIONAGE_START,
  AI_ESPIONAGE_STEP,
  AI_ESPIONAGE_WAR,
  assumedGarrison,
  estimatedGarrison,
  outspied,
} from './espionage.ts';
import {
  AI_PEACE_CHANCE,
  alliesOf,
  areAllied,
  armiesAbroad,
  calmTurnsLeft,
  countryTotals,
  enemies,
  fortLevel,
  fortPrice,
  isContested,
  isFighting,
  isGuarding,
  isBeset,
  MAX_FORT_LEVEL,
  opponentsIn,
  recruitLimit,
  refusesPeace,
  REPUTATION_LIMIT,
  warBetween,
} from './game.ts';
import type { Declaration, GameState, Order, Shares, War } from './game.ts';
import type { CountryId, RegionId, World } from './model.ts';
import { PARTISAN_STRENGTH, uprising } from './partisans.ts';
import { between } from './random.ts';
import type { Dice } from './random.ts';
import { rebelsOf } from './rebellions.ts';
import {
  declarationChance,
  FRIENDLY_RELATIONS,
  relationsBetween,
  truceTurnsLeft,
} from './relations.ts';
import { REPUTATION_WAR_COST, warCost } from './reputation.ts';
import { SHARES_LIMIT } from './shares.ts';
import { attackerStrength, defenderStrength, guardStrength, soldiersWorth } from './strength.ts';
import { neighbourCountries, tradePartners } from './trade.ts';
import { assumedTraining } from './training.ts';
import { HOLDING_PART_MOST, holdingPart, WELFARE_LIMIT, welfareOf } from './welfare.ts';

/**
 * The chance a turn that a region of a country the AI plays sends soldiers into that of an ally next
 * to an enemy of both.
 */
export const AI_GUARD_CHANCE = 0.3;

/** The odds of an attack up to which a country the AI plays never makes it. */
export const AI_ODDS_NEVER = 0.8;

/** The odds of an attack from which a country the AI plays always makes it. */
export const AI_ODDS_CERTAIN = 1.25;

/**
 * The odds of a defence, up from `AI_ODDS_CERTAIN`, from which a battle for a region of a country
 * the AI plays needs no reinforcement.
 */
export const AI_ODDS_SAFE = 2.5;

/** The share of a border region's people a country the AI plays keeps there at least. */
export const AI_GARRISON_SHARE = 0.004;

/**
 * How many times the soldiers that match the militia of a rebellion a country the AI plays guards
 * the region with, since a part of them, any from none to all, goes over before they fight.
 */
export const AI_REBEL_MARGIN = 3;

/**
 * The percent of what its welfare and its spies leave of its budget a country the AI plays aims to
 * spend on culture at most.
 */
export const AI_CULTURE_MOST = 50;

/** The part of `AI_CULTURE_MOST` it aims at with no reason for culture. */
export const AI_CULTURE_CALM = 0.2;

/** What living 100 points of welfare better than its neighbours adds to its reasons for culture. */
export const AI_CULTURE_LEAD = 2;

/**
 * The power to which the share of its budget left from culture gives a country's will to conquer.
 */
export const AI_CULTURE_RESTRAINT = 2;

/** The part a war leaves of its aim for culture, and of what it spends on the growth of welfare. */
export const AI_WAR_SPARES = 0.6;

/** The part of the way to its aim its share for culture or for welfare goes in a turn. */
export const AI_SHARE_STEP = 0.2;

/** The most percent its share of culture strays by chance in a turn, either way. */
export const AI_CULTURE_STRAY = 10;

/** The most percent it spends on the growth of its welfare, beside what holds it. */
export const AI_WELFARE_GROWTH = 5;

/** The most percent its share for welfare strays by chance in a turn, either way. */
export const AI_WELFARE_STRAY = 3;

/** The most percent its share for training strays by chance in a turn, either way. */
export const AI_TRAINING_STRAY = 3;

/** The turns of its budget that count, beside its treasury, as its means to man its borders. */
export const AI_MEANS_TURNS = 10;

/** The treasury, in turns of its budget, from which a country has a surplus to spend. */
export const AI_SURPLUS_FROM = 5;

/** The treasury, in turns of its budget, from which its surplus counts in full. */
export const AI_SURPLUS_FULL = 30;

/** The least a bad reputation leaves of the chance to declare war of a country the AI plays. */
export const AI_RESTRAINT_FLOOR = 0.05;

/** What the share of its earnings a partner brings takes off that chance against it, in times it. */
export const AI_TRADE_CAUTION = 3;

/** The least its trade with a country leaves of that chance. */
export const AI_TRADE_FLOOR = 0.05;

/** The treasury, in turns of its earnings, from which a hoard adds to that chance. */
export const AI_HOARD_FROM = 20;

/** The treasury, in turns of its earnings, from which a hoard adds the most to it. */
export const AI_HOARD_FULL = 60;

/** The most times a hoard multiplies that chance. */
export const AI_HOARD_BOLDNESS = 10;

/** The most that chance comes to, so that no hoard makes a war certain. */
export const AI_WAR_CHANCE_MOST = 0.5;

/** The least chance that a country the AI plays gives back a region that left another for it. */
export const AI_GIVE_BACK_LEAST = 0.05;

/** The chance that it does when the two countries are friendly. */
export const AI_GIVE_BACK_MOST = 0.6;

/** The chance a turn gives a country the AI plays, without a mission, to send one. */
export const AI_MISSION_SEND = 1 / 120;

/**
 * The chance a turn gives a country the AI plays to recall its mission: it keeps one for 40 turns
 * on average, and, by the chance above, a quarter of the time, or less where wars cut missions
 * short.
 */
export const AI_MISSION_RECALL = 1 / 40;

/**
 * The orders of `country` against every country at war with it, planned from its own garrisons as
 * they stand and the enemy's as `assumedGarrison` gives them: what it has seen, or an estimate.
 * First come the `withdrawals` of its armies abroad, then the `reinforcements` of its regions next
 * to a battle for one of its own and the `helpings` of its allies, which march nowhere else; the
 * garrison of a region that is fought for stays. The others next to a region that is the goal of a
 * war attack it together, each with what is `sendable`, half its garrison but never its `guard`,
 * with the `attackChance` of all they send. Then each other region next to an enemy rolls for each
 * neighbouring region it `mayAttack`, with the `attackChance`, and sends what is sendable at the
 * weakest of those whose roll came up, the first of its neighbours among equals; with none it stays.
 * Its army that fights there already counts in the odds. Last, each of its regions away from the
 * enemy sends what is sendable one step towards the nearest region next to a goal, or without one
 * next to an enemy or to an ally's that `needsHelp`, counted over the country's own regions, the
 * first on the map among equally near ones; so does one next to an enemy but to no goal, of what is
 * above its `garrisonNeeded`. A region with no way there stays.
 */
export function aiOrders(state: GameState, world: World, country: CountryId, dice: Dice): Order[] {
  const isFoe = enemyRegion(state, country);
  const regions = regionsOf(state, world, country);

  const relief = reinforcements(state, world, country, dice);
  relief.push(...helpings(state, world, country, dice, new Set(relief.map(({ from }) => from))));
  const relieving = new Set(relief.map(({ from }) => from));
  const attacks: Order[] = [];
  const goals = goalsOf(state, country).filter((goal) =>
    regions.some((region) => neighboursOf(world, region).has(goal)),
  );
  const sent = new Set(relieving);
  for (const goal of goals) {
    const from = regions.filter(
      (region) => !sent.has(region) && neighboursOf(world, region).has(goal),
    );
    const odds = jointOdds(state, country, from, goal);
    if (dice.roll() >= attackChance(state, country, goal, odds)) continue;
    for (const region of from) {
      const size = sendable(state, region);
      if (size < 1) continue;
      attacks.push({ from: region, to: goal, size });
      sent.add(region);
    }
  }
  const steps = new Map<RegionId, number>();
  const fronts = new Set<RegionId>();
  for (const region of regions) {
    const front =
      isContested(state, region) ||
      [...neighboursOf(world, region)].some(
        (other) => isFoe(other) || needsHelp(state, world, other, country) !== undefined,
      );
    if (!front) continue;
    fronts.add(region);
    const near = goals.some((goal) => neighboursOf(world, region).has(goal));
    if (goals.length === 0 || near || isContested(state, region)) steps.set(region, 0);
    if (sent.has(region)) continue;
    let target: RegionId | undefined;
    for (const neighbour of neighboursOf(world, region)) {
      if (!isFoe(neighbour) || !mayAttack(state, country, neighbour)) continue;
      // All next to a goal have decided on it together.
      if (goals.includes(neighbour)) continue;
      const odds = attackOdds(state, country, region, neighbour);
      if (dice.roll() >= attackChance(state, country, neighbour, odds)) continue;
      if (
        target === undefined ||
        defendersIn(state, country, neighbour) < defendersIn(state, country, target)
      ) {
        target = neighbour;
      }
    }
    if (target !== undefined) {
      attacks.push({ from: region, to: target, size: sendable(state, region) });
      sent.add(region);
    }
  }

  // Steps to the goals or the front over the country's own regions, outwards from there.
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
    // A front away from the goals keeps what its border needs.
    const spare = fronts.has(region)
      ? (state.army[region] ?? 0) - garrisonNeeded(state, world, country, region)
      : Infinity;
    const size = Math.min(sendable(state, region), spare);
    if (!step || size < 1 || sent.has(region)) continue;
    const nearer = regions.find(
      (other) => steps.get(other) === step - 1 && neighboursOf(world, region).has(other),
    );
    if (nearer !== undefined) moves.push({ from: region, to: nearer, size });
  }
  const marches = [...relief, ...attacks];
  return [...withdrawals(state, world, country, marches, dice), ...marches, ...moves];
}

/** The regions `country` has set out for that are still the enemy's, in the order of its wars. */
function goalsOf(state: GameState, country: CountryId): RegionId[] {
  const isFoe = enemyRegion(state, country);
  return state.wars.flatMap(({ goals }) => {
    const goal = goals?.[country];
    return goal && 'region' in goal && isFoe(goal.region) ? [goal.region] : [];
  });
}

/**
 * Whether `country` attacks `region` of an enemy at all: not once its goal in their war is over, or
 * the war of the ally it helps, but for a battle its army already fights there.
 */
function mayAttack(state: GameState, country: CountryId, region: RegionId): boolean {
  const holder = state.ownership[region];
  const goal = holder && warBetween(state, country, holder)?.goals?.[country];
  if (!goal || armiesAbroad(state, region)[country] !== undefined) return true;
  return 'ally' in goal ? warBetween(state, goal.ally, holder) !== undefined : !('over' in goal);
}

/**
 * The orders by which the regions of `country` reinforce a battle for one of its own next to them:
 * each rolls for each such battle, with a chance that rises with the odds of the defence once what
 * is `sendable` has joined it, as those of an attack do, and falls with the odds without it, from
 * `AI_ODDS_CERTAIN` to nothing at `AI_ODDS_SAFE`; of the battles whose roll came up it goes to the
 * one the defence is worst off in, the first of its neighbours among equals.
 */
function reinforcements(state: GameState, world: World, country: CountryId, dice: Dice): Order[] {
  return regionsOf(state, world, country).flatMap((region) => {
    const size = sendable(state, region);
    if (size < 1) return [];
    let worst: { to: RegionId; odds: number } | undefined;
    for (const to of neighboursOf(world, region)) {
      if (state.ownership[to] !== country || !isContested(state, to)) continue;
      const besiegers = besiegersOf(state, country, to);
      const each = defenderStrength(state, to).total;
      const guarding = guardsWorth(state, country, to);
      const oddsOf = (soldiers: number) => (soldiers * each + guarding) / besiegers;
      const odds = oddsOf(state.army[to] ?? 0);
      const joined = oddsOf((state.army[to] ?? 0) + size);
      const chance =
        between(joined, AI_ODDS_NEVER, AI_ODDS_CERTAIN) *
        (1 - between(odds, AI_ODDS_CERTAIN, AI_ODDS_SAFE));
      if (chance === 0 || dice.roll() >= chance) continue;
      if (!worst || odds < worst.odds) worst = { to, odds };
    }
    return worst ? [{ from: region, to: worst.to, size }] : [];
  });
}

/**
 * Whether a region of an ally of `country` needs its help against an enemy of both: it is fought
 * for by enemies of both alone, or next to one; `undefined` for any other region.
 */
function needsHelp(
  state: GameState,
  world: World,
  region: RegionId,
  country: CountryId,
): 'battle' | 'guard' | undefined {
  const holder = state.ownership[region];
  if (holder === undefined || !areAllied(state, holder, country)) return undefined;
  const isFoeOfBoth = (other: CountryId | undefined) =>
    other !== undefined &&
    warBetween(state, holder, other) !== undefined &&
    warBetween(state, country, other) !== undefined;
  const fighting = opponentsIn(state, region, country);
  if (fighting.length > 0) return fighting.every(isFoeOfBoth) ? 'battle' : undefined;
  const near = [...neighboursOf(world, region)].some((other) =>
    isFoeOfBoth(state.ownership[other]),
  );
  return near ? 'guard' : undefined;
}

/**
 * The orders by which `country` helps its allies against the enemies they share. Each of its regions
 * but the `busy` ones rolls for each region of an ally next to it: for one that is fought for as its
 * `reinforcements` do for its own, and, next to no enemy itself, for one next to an enemy with
 * `AI_GUARD_CHANCE`; it sends what is `sendable` to the battle the defence is worst off in, or else
 * to guard. Its armies on guard go on from there into a region of an enemy next to it whose roll for
 * the `attackChance` comes up first.
 */
function helpings(
  state: GameState,
  world: World,
  country: CountryId,
  dice: Dice,
  busy: ReadonlySet<RegionId>,
): Order[] {
  const isFoe = enemyRegion(state, country);
  const marches = regionsOf(state, world, country).flatMap((region): Order[] => {
    const size = sendable(state, region);
    if (size < 1 || busy.has(region)) return [];
    const calm = ![...neighboursOf(world, region)].some(isFoe);
    let worst: { to: RegionId; odds: number } | undefined;
    for (const to of neighboursOf(world, region)) {
      const need = needsHelp(state, world, to, country);
      const holder = state.ownership[to];
      if (need === undefined || holder === undefined) continue;
      if (need === 'guard') {
        if (calm && dice.roll() < AI_GUARD_CHANCE) worst ??= { to, odds: Infinity };
        continue;
      }
      const besiegers = besiegersOf(state, holder, to);
      const defence =
        (state.army[to] ?? 0) * defenderStrength(state, to).total + guardsWorth(state, country, to);
      const odds = defence / besiegers;
      const joined = (defence + size * guardStrength(state, to, country)) / besiegers;
      const chance =
        between(joined, AI_ODDS_NEVER, AI_ODDS_CERTAIN) *
        (1 - between(odds, AI_ODDS_CERTAIN, AI_ODDS_SAFE));
      if (chance === 0 || dice.roll() >= chance) continue;
      if (!worst || odds < worst.odds) worst = { to, odds };
    }
    return worst ? [{ from: region, to: worst.to, size }] : [];
  });
  const advances = Object.entries(state.abroad).flatMap(
    ([region, { [country]: size }]): Order[] => {
      if (size === undefined || !isGuarding(state, region, country)) return [];
      if (isContested(state, region)) return [];
      const to = [...neighboursOf(world, region)].find((other) => {
        if (!isFoe(other) || !mayAttack(state, country, other)) return false;
        const sent = size + (armiesAbroad(state, other)[country] ?? 0);
        const odds = oddsAgainst(state, country, other, sent);
        return dice.roll() < attackChance(state, country, other, odds);
      });
      return to === undefined ? [] : [{ from: region, to, size }];
    },
  );
  return [...marches, ...advances];
}

/**
 * The chance that `country` attacks `region` of an enemy at `odds`: from nothing at `AI_ODDS_NEVER`
 * to a certainty at `AI_ODDS_CERTAIN`, of which an attack on land other than its own keeps what is
 * `uncultured`, and one that begins a war with those who guard the region the part of the strength
 * of its defence that is not theirs.
 */
function attackChance(
  state: GameState,
  country: CountryId,
  region: RegionId,
  odds: number,
): number {
  const eager = isOwnLand(state, region, country) ? 1 : uncultured(state, country);
  const chance = between(odds, AI_ODDS_NEVER, AI_ODDS_CERTAIN) * eager;
  const all = garrisonWorth(state, country, region) + guardsWorth(state, country, region);
  const peaceful = guardsWorth(
    state,
    country,
    region,
    (guard) => warBetween(state, country, guard) === undefined,
  );
  return all > 0 ? chance * (1 - peaceful / all) : chance;
}

/** The allies of its holder that guard `region`, each with the soldiers `country` takes it to have. */
function assumedGuards(
  state: GameState,
  country: CountryId,
  region: RegionId,
): { readonly country: CountryId; readonly soldiers: number }[] {
  const seen = knownArmiesAbroad(state, region, country);
  return Object.keys(armiesAbroad(state, region))
    .filter((guard) => isGuarding(state, region, guard))
    .map((guard) => ({
      country: guard,
      soldiers: seen ? (seen[guard] ?? 0) : estimatedGarrison(state, region),
    }));
}

/** The soldiers `country` takes to defend `region`, its garrison and the allies that guard it. */
function defendersIn(state: GameState, country: CountryId, region: RegionId): number {
  return assumedGuards(state, country, region).reduce(
    (sum, { soldiers }) => sum + soldiers,
    assumedGarrison(state, country, region),
  );
}

/** What the garrison of `region` is worth, as far as `country` knows. */
function garrisonWorth(state: GameState, country: CountryId, region: RegionId): number {
  const holder = state.ownership[region];
  const training = holder === undefined ? 0 : assumedTraining(state, country, holder);
  return (
    assumedGarrison(state, country, region) *
    defenderStrength(state, region, undefined, training).total
  );
}

/** What those of the allies that guard `region` that `counts` are worth, as far as `country` knows. */
function guardsWorth(
  state: GameState,
  country: CountryId,
  region: RegionId,
  counts: (guard: CountryId) => boolean = () => true,
): number {
  return assumedGuards(state, country, region)
    .filter((guard) => counts(guard.country))
    .reduce(
      (sum, { country: guard, soldiers }) =>
        sum +
        soldiers * guardStrength(state, region, guard, assumedTraining(state, country, guard)),
      0,
    );
}

/**
 * The orders by which the armies of `country` abroad leave the battles they are losing by their
 * `wayOut`: each with a chance that rises from nothing at even odds to a certainty where the
 * garrison is worth `BATTLE_ODDS` times as much. One its `marches` reinforce stays, since they
 * reckoned with it.
 */
function withdrawals(
  state: GameState,
  world: World,
  country: CountryId,
  marches: readonly Order[],
  dice: Dice,
): Order[] {
  return Object.entries(state.abroad).flatMap(([region, { [country]: size }]) => {
    if (size === undefined || !isFighting(state, region, country)) return [];
    const to = wayOut(state, world, region, country);
    if (to === undefined || marches.some((march) => march.to === region)) return [];
    const odds = oddsAgainst(state, country, region, size);
    return dice.roll() < between(odds, 1 / BATTLE_ODDS, 1) ? [] : [{ from: region, to, size }];
  });
}

/** What the armies that fight for `region` of `country` are worth, as far as the country knows. */
function besiegersOf(state: GameState, country: CountryId, region: RegionId): number {
  return Object.entries(armiesAbroad(state, region))
    .filter(([other]) => isFighting(state, region, other))
    .reduce(
      (sum, [other, soldiers]) =>
        sum + soldiers * attackerStrength(state, other, assumedTraining(state, country, other)),
      0,
    );
}

/**
 * The recruitment of `country`, planned from `state`, which `endTurn` gives once the forts of the
 * turn are paid for: first, in the order of the map, the soldiers each of its regions lacks of its
 * `guard`, as far as its treasury pays, but nobody for the whole turn in a region in rebellion that
 * would fall all the same; then, in its regions next to a country at war with it, in
 * proportion to their people, each rounded down, all the rest of its treasury pays, as far as its
 * budget feeds them, or the treasury makes up for it for `AI_MEANS_TURNS`; then, in the order of
 * the map, the soldiers each of its regions next to another country, at war with it or not, lacks
 * of its `garrisonNeeded`, up to twice that with its `surplus`, with a chance of the share of them
 * it lacks, as far as the treasury pays and what its army leaves of the budget feeds its recruits,
 * beside what holds its welfare; each region held to its limit, the coins left over kept.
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
  const own = budget(state, world, country);
  const { population, army } = countryTotals(state, country);
  const fed = (coins: number) =>
    soldiersFor(own.upkeep + own.disposable + coins, population) - army;
  const lost = new Set<RegionId>();
  for (const region of regions) {
    const garrison = state.army[region] ?? 0;
    const { match, kept } = guard(state, region);
    const size = Math.min(kept - garrison, recruitLimit(state, region), affordable);
    // shortcut: at the training the recruits have not thinned yet; count them in once an army much
    // smaller than its recruits is common.
    if (kept > match && garrison + size <= match) {
      lost.add(region);
    } else if (size > 0) {
      recruits[region] = size;
      affordable -= size;
    }
  }
  const guards = sum(recruits);
  const means = (state.countries[country]?.treasury ?? 0) / AI_MEANS_TURNS;
  const paid = Math.max(0, Math.min(affordable, fed(means) - guards));
  const front = frontOf(state, world, country).filter((region) => !lost.has(region));
  const people = front.reduce((sum, region) => sum + (state.population[region] ?? 0), 0);
  for (const region of front) {
    const share = Math.floor((paid * (state.population[region] ?? 0)) / people);
    const size = Math.min(recruitLimit(state, region) - (recruits[region] ?? 0), share);
    if (size > 0) recruits[region] = (recruits[region] ?? 0) + size;
  }
  const holding = (own.collected * holdingPart(welfareOf(state, country))) / 100;
  const spare = Math.max(0, fed(-holding));
  let left = Math.min(affordableRecruits(state, country), spare) - sum(recruits);
  const strength = 1 + surplus(state, world, country);
  for (const region of bordersOf(state, world, country)) {
    if (lost.has(region)) continue;
    const planned = recruits[region] ?? 0;
    const garrison = Math.floor(garrisonNeeded(state, world, country, region) * strength);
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
 * passed over, and so is one with an army in it that is no ally's guard, whose fort may not rise.
 */
export function aiFortify(
  state: GameState,
  world: World,
  country: CountryId,
): RegionId | undefined {
  const treasury = state.countries[country]?.treasury ?? 0;
  let weakest: RegionId | undefined;
  // How many times over a neighbour outnumbers the weakest region's garrison: above 1 to count.
  let odds = 1;
  for (const region of regionsOf(state, world, country)) {
    const garrison = state.army[region] ?? 0;
    const level = fortLevel(state, region);
    if (garrison === 0 || level >= MAX_FORT_LEVEL || fortPrice(level + 1) > treasury) continue;
    if (isBeset(state, region)) continue;
    const outnumbered = threatTo(state, world, country, region) / garrison;
    if (outnumbered > odds) {
      weakest = region;
      odds = outnumbered;
    }
  }
  return weakest;
}

/**
 * What `country` spends of its budget as the turn ends, planned from the state as the turn began:
 * the share for welfare it began the turn with, then `aiEspionage`, then `aiCulture` and then
 * `aiTraining`, each as far as those before it leave room.
 */
export function aiShares(state: GameState, world: World, country: CountryId, dice: Dice): Shares {
  const welfare = state.countries[country]?.shares.welfare ?? 0;
  const espionage = Math.min(SHARES_LIMIT - welfare, aiEspionage(state, world, country));
  const culture = aiCulture(state, world, country, SHARES_LIMIT - welfare - espionage, dice);
  const training = aiTraining(
    state,
    world,
    country,
    SHARES_LIMIT - welfare - espionage - culture,
    dice,
  );
  return { welfare, espionage, culture, training };
}

/**
 * The whole percent of its budget `country` spends on training as the turn ends, `room` at most,
 * planned from the state as the turn began: its share of the last turn `drifted` to the
 * `cheapestTraining` of its army, strayed by up to `AI_TRAINING_STRAY`; nothing, without a roll,
 * for a country without a soldier.
 */
export function aiTraining(
  state: GameState,
  world: World,
  country: CountryId,
  room: number,
  dice: Dice,
): number {
  const { army } = countryTotals(state, country);
  if (army === 0 || ARMY.trainingStrength === 0) return 0;
  const last = state.countries[country]?.shares.training ?? 0;
  const aim = cheapestTraining(budget(state, world, country), army, room);
  return Math.min(room, drifted(last, aim, AI_TRAINING_STRAY, dice));
}

/**
 * The whole percent of its budget `country` spends on its spies, planned from the state as the turn
 * began. The borders it needs to see are those of its enemies next to it, or of every neighbour
 * when no enemy is next to it. Blind to one of them, it raises its share by `AI_ESPIONAGE_STEP`,
 * from 0 to `AI_ESPIONAGE_START`. Seeing them all while its treasury does not pay for the recruits
 * its front may take, it lowers the share by the step. Otherwise the share stays. It is at most
 * `AI_ESPIONAGE_PEACE`, or `AI_ESPIONAGE_WAR` with an enemy next to it.
 */
export function aiEspionage(state: GameState, world: World, country: CountryId): number {
  const neighbours = neighbourCountries(state, world, country);
  if (neighbours.size === 0) return 0;
  const foes = enemies(state, country).filter((enemy) => neighbours.has(enemy));
  const atWar = foes.length > 0;
  const share = state.countries[country]?.shares.espionage ?? 0;
  const seen = outspied(state, world, country);
  const blind = (atWar ? foes : [...neighbours]).some((other) => !seen.has(other));
  let planned = share;
  if (blind) {
    planned = share > 0 ? Math.ceil(share * (1 + AI_ESPIONAGE_STEP)) : AI_ESPIONAGE_START;
  } else if (atWar && affordableRecruits(state, country) < frontLimit(state, world, country)) {
    planned = Math.floor(share * (1 - AI_ESPIONAGE_STEP));
  }
  return Math.min(planned, atWar ? AI_ESPIONAGE_WAR : AI_ESPIONAGE_PEACE);
}

/**
 * The whole percent of its budget `country` spends on culture as the turn ends, `room` at most,
 * planned from the state as the turn began: its share of the last turn `drifted` to its
 * `cultureAim` of the room, strayed by up to `AI_CULTURE_STRAY`; nothing, without a roll, for a
 * country with no region.
 */
export function aiCulture(
  state: GameState,
  world: World,
  country: CountryId,
  room: number,
  dice: Dice,
): number {
  if (!Object.values(state.ownership).includes(country)) return 0;
  const last = state.countries[country]?.shares.culture ?? 0;
  const aim = (cultureAim(state, world, country) * room) / SHARES_LIMIT;
  return Math.min(room, drifted(last, aim, AI_CULTURE_STRAY, dice));
}

/**
 * The whole percent of its budget `country` spends on welfare in the turn that begins, planned from
 * `state` as the last one ended: its share of the last turn `drifted` to its `welfareAim`, strayed
 * by up to `AI_WELFARE_STRAY`; nothing, without a roll, for a country with no region.
 */
export function aiWelfare(state: GameState, world: World, country: CountryId, dice: Dice): number {
  if (!Object.values(state.ownership).includes(country)) return 0;
  const last = state.countries[country]?.shares.welfare ?? 0;
  const next = drifted(last, welfareAim(state, world, country), AI_WELFARE_STRAY, dice);
  return Math.min(SHARES_LIMIT, next);
}

/**
 * The whole percent a share of `last` percent moves to in a turn: `AI_SHARE_STEP` of the way to
 * `aim`, and by a roll up to `stray` either way, never below 0.
 */
function drifted(last: number, aim: number, stray: number, dice: Dice): number {
  const step = AI_SHARE_STEP * (aim - last);
  return Math.max(0, Math.round(last + step + (2 * dice.roll() - 1) * stray));
}

/**
 * The percent of its budget the situation of `country` calls to spend on welfare, `shareFor` the
 * part of all it collects that holds the welfare it has, and `AI_WELFARE_GROWTH` for more, of which
 * it is `spared` what its army leaves; at most `HOLDING_PART_MOST` of all it collects. What holds
 * the welfare is never cut: a poor country that saved on it would grow poorer still.
 */
export function welfareAim(state: GameState, world: World, country: CountryId): number {
  const growth = AI_WELFARE_GROWTH * spared(state, world, country);
  const part = Math.min(HOLDING_PART_MOST, holdingPart(welfareOf(state, country)) + growth);
  return shareFor(budget(state, world, country), part);
}

/**
 * The percent of what its welfare and its spies leave of its budget the situation of `country`
 * calls to spend on culture, the army it needs coming first. The part of `AI_CULTURE_MOST` it is
 * drawn to rises from `AI_CULTURE_CALM` to all of it with the share of its people it has not won,
 * by what its `attitudeShare` lacks of 1 in each of its regions, one that holds no attitude at all
 * counting whole, with how bad its reputation is, half as much with its `surplus`, and, times
 * `AI_CULTURE_LEAD`, with its `welfareLead`, since abroad culture is heard by the better life; its
 * army leaves what is `spared` of that.
 */
export function cultureAim(state: GameState, world: World, country: CountryId): number {
  let people = 0;
  let foreign = 0;
  for (const region of regionsOf(state, world, country)) {
    const own = attitudeShare(state, region, country);
    people += state.population[region] ?? 0;
    foreign += (state.population[region] ?? 0) * (1 - own);
  }
  const disrepute = Math.abs(state.countries[country]?.reputation ?? 0) / REPUTATION_LIMIT;
  const reasons =
    (people > 0 ? foreign / people : 0) +
    disrepute +
    surplus(state, world, country) / 2 +
    AI_CULTURE_LEAD * welfareLead(state, world, country);
  const drawn = AI_CULTURE_CALM + (1 - AI_CULTURE_CALM) * Math.min(1, reasons);
  return AI_CULTURE_MOST * drawn * spared(state, world, country);
}

/**
 * How much better `country` lives than its neighbours, over `WELFARE_LIMIT`: the mean of its leads
 * over each, 0 over one that lives no worse; 0 without a neighbour.
 */
function welfareLead(state: GameState, world: World, country: CountryId): number {
  const neighbours = [...neighbourCountries(state, world, country)];
  const welfare = welfareOf(state, country);
  const leads = neighbours.map((other) => Math.max(0, welfare - welfareOf(state, other)));
  return leads.length > 0
    ? leads.reduce((sum, lead) => sum + lead, 0) / leads.length / WELFARE_LIMIT
    : 0;
}

/**
 * The part of what `country` could spend on its people that its army leaves: what the price of the
 * soldiers its borders lack leaves of that price and its means together, its treasury and
 * `AI_MEANS_TURNS` of its budget, and `AI_WAR_SPARES` of that at war with anyone.
 */
function spared(state: GameState, world: World, country: CountryId): number {
  const price =
    ARMY.recruitPrice *
    bordersOf(state, world, country).reduce((sum, region) => {
      const lacking = garrisonNeeded(state, world, country, region) - (state.army[region] ?? 0);
      return sum + Math.max(0, lacking);
    }, 0);
  const disposable = Math.max(0, budget(state, world, country).disposable);
  const means = (state.countries[country]?.treasury ?? 0) + AI_MEANS_TURNS * disposable;
  const left = price > 0 ? means / (means + price) : 1;
  return left * (enemies(state, country).length > 0 ? AI_WAR_SPARES : 1);
}

/** What a country weighs before it may declare war on a neighbour at peace with it. */
export interface WarRisk extends Declaration {
  /**
   * The chance that it does in a turn, which the relations of the two, their trade, and the
   * reputation, the culture and the hoard of the country gave.
   */
  readonly chance: number;
  /** The percent of its budget the country spends on culture, if any. */
  readonly culture?: number;
  /** The `turnsSaved` of the country, where they make it bolder. */
  readonly hoard?: number;
  /** What the allies of the enemy leave of the chance, as `unaided` gives it, where it has any. */
  readonly allies?: number;
}

/** The number a country rolled to decide on a war, which it declares below the chance. */
export interface WarRoll extends WarRisk {
  readonly roll: number;
}

/**
 * The wars `country` weighs as `state` stands, to declare them in `turn`: on each neighbour at peace with it on which its
 * attacks find a target, a region whose garrison what one of its own may send `outnumbers` as far
 * as it knows, at the chance `declarationChance` gives their relations, `restrained` by its own
 * reputation, less what a betrayal would cost it above any other war, less what is not
 * `uncultured` of it and what its trade with the neighbour takes, as `unbound` gives it, times its
 * `boldness` and never more than `AI_WAR_CHANCE_MOST`, of which the allies of the neighbour leave
 * what is `unaided`, the same against the player as against any other country; none against a
 * friend, and no weighing of an ally or of one in a truce with it. In the order of the ids.
 */
export function warRisks(
  state: GameState,
  world: World,
  country: CountryId,
  turn: number,
): WarRisk[] {
  const declaring = { ...state, turn };
  const reputation = state.countries[country]?.reputation ?? 0;
  const shares = tradeShares(state, world, country);
  const culture = state.countries[country]?.shares.culture ?? 0;
  const saved = turnsSaved(state, world, country);
  return targets(state, world, country)
    .filter(
      (enemy) =>
        !warBetween(state, country, enemy) &&
        !areAllied(state, country, enemy) &&
        truceTurnsLeft(declaring, country, enemy) === 0,
    )
    .map((enemy) => {
      // No war is weighed by its own cost, a betrayal by what it costs above that.
      const betrayalCost = warCost(declaring, country, enemy) - REPUTATION_WAR_COST;
      const chance = Math.min(
        AI_WAR_CHANCE_MOST,
        restrained(
          declarationChance(relationsBetween(state, country, enemy)),
          Math.max(-REPUTATION_LIMIT, reputation - betrayalCost),
        ) *
          uncultured(state, country) *
          unbound(shares.get(enemy) ?? 0) *
          boldness(saved),
      );
      const alone = unaided(state, world, country, enemy);
      return {
        country,
        enemy,
        chance: chance * alone,
        ...(culture > 0 ? { culture } : {}),
        ...(saved > AI_HOARD_FROM ? { hoard: saved } : {}),
        ...(alone < 1 ? { allies: alone } : {}),
      };
    });
}

/**
 * The declarations of war the AI makes as `state` stands, and the rolls that decided. Each country
 * other than the player's rolls for each war `warRisks` gives it and declares it when the roll
 * falls below the chance; a friendly country rolls and never declares. Pairs roll in the order of
 * the declaring country's id, then the target's, and a war declared counts at once.
 */
export function aiDeclarations(
  state: GameState,
  world: World,
  dice: Dice,
): { declarations: Declaration[]; rolls: WarRoll[] } {
  const declarations: Declaration[] = [];
  const rolls: WarRoll[] = [];
  for (const country of [...world.countries.keys()].sort()) {
    if (country === state.country) continue;
    // The turn a war is declared in is the one that has just ended.
    for (const risk of warRisks(state, world, country, state.turn - 1)) {
      const { enemy, chance } = risk;
      if (declarations.some((war) => war.country === enemy && war.enemy === country)) continue;
      const roll = dice.roll();
      rolls.push({ ...risk, roll });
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

/**
 * What its share of culture leaves of a country's will to take the land of others, by
 * `AI_CULTURE_RESTRAINT`: 1 at no culture, 0 with all of its budget spent on it.
 */
function uncultured(state: Pick<GameState, 'countries'>, country: CountryId): number {
  const left = 1 - (state.countries[country]?.shares.culture ?? 0) / SHARES_LIMIT;
  return left ** AI_CULTURE_RESTRAINT;
}

/**
 * What its trade with a neighbour leaves of a country's chance to declare war on it: less by
 * `AI_TRADE_CAUTION` times the `share` of its taxes and trade it would lose, and never less than
 * `AI_TRADE_FLOOR`.
 */
function unbound(share: number): number {
  return Math.max(AI_TRADE_FLOOR, 1 - AI_TRADE_CAUTION * share);
}

/**
 * The part of the strength of its side that `enemy` has by itself, its allies but for those of
 * `country` making up the rest, as far as `country` knows their armies, those abroad where it sees
 * them, and never less than `ALLIANCE.undeterred`; 1 for one without such allies.
 */
function unaided(state: GameState, world: World, country: CountryId, enemy: CountryId): number {
  const allies = alliesOf(state, enemy).filter((ally) => !areAllied(state, ally, country));
  if (allies.length === 0) return 1;
  const worth = assumedWorth(state, world, country);
  const own = worth(enemy);
  const all = allies.reduce((sum, ally) => sum + worth(ally), own);
  return all > 0 ? Math.max(ALLIANCE.undeterred, own / all) : 1;
}

/**
 * What the army of a country is worth at its `attackerStrength`, as far as `country` knows it: the
 * garrisons it takes its regions to hold, and the armies abroad it sees.
 */
function assumedWorth(
  state: GameState,
  world: World,
  country: CountryId,
): (side: CountryId) => number {
  const seenAbroad = Object.keys(state.abroad).map(
    (region) => knownArmiesAbroad(state, region, country) ?? {},
  );
  return (side) => {
    const garrisons = regionsOf(state, world, side).reduce(
      (sum, region) => sum + assumedGarrison(state, country, region),
      0,
    );
    const abroad = seenAbroad.reduce((sum, armies) => sum + (armies[side] ?? 0), 0);
    return (
      (garrisons + abroad) * attackerStrength(state, side, assumedTraining(state, country, side))
    );
  };
}

/** How many times what `enemy` is worth `country` is, as far as it knows; no end to it against nobody. */
export function assumedRatio(
  state: GameState,
  world: World,
  country: CountryId,
  enemy: CountryId,
): number {
  const worth = assumedWorth(state, world, country);
  return worth(country) / worth(enemy);
}

/**
 * The treasury of `country` in turns of its taxes and trade: a large army or a bad reputation, which
 * leave it less of them, make no hoard of a few coins.
 */
function turnsSaved(state: GameState, world: World, country: CountryId): number {
  const { taxes, trade } = budget(state, world, country);
  const earned = taxes + trade;
  return earned > 0 ? (state.countries[country]?.treasury ?? 0) / earned : 0;
}

/**
 * What a country's `turnsSaved` multiply its chance to declare war by: from 1 at `AI_HOARD_FROM` to
 * `AI_HOARD_BOLDNESS` at `AI_HOARD_FULL`.
 */
function boldness(saved: number): number {
  return 1 + (AI_HOARD_BOLDNESS - 1) * between(saved, AI_HOARD_FROM, AI_HOARD_FULL);
}

/**
 * The missions of the turn that begins, from `state` as the last one ended: the player's as it is,
 * and those of every other country that holds a region, which rolls in the order of the map's
 * countries: one with a mission recalls it below `AI_MISSION_RECALL`, and one without sends it
 * below `AI_MISSION_SEND` to a neighbour it draws, the likelier the more their trade brings, so
 * never to a hostile one.
 */
export function aiMissions(state: GameState, world: World, dice: Dice): GameState['missions'] {
  const holders = new Set(Object.values(state.ownership));
  const missionOf = (country: CountryId): CountryId | undefined => {
    const kept = state.missions[country];
    if (country === state.country || !holders.has(country)) return kept;
    const roll = dice.roll();
    if (kept !== undefined) return roll < AI_MISSION_RECALL ? undefined : kept;
    if (roll >= AI_MISSION_SEND) return undefined;
    const near = neighbourCountries(state, world, country);
    const partners = tradePartners(state, world, country).filter((other) =>
      near.has(other.country),
    );
    let left = dice.roll() * partners.reduce((sum, { coins }) => sum + coins, 0);
    return partners.find(({ coins }) => (left -= coins) < 0)?.country;
  };
  return Object.fromEntries(
    [...world.countries.keys()].flatMap((country) => {
      const to = missionOf(country);
      return to === undefined ? [] : [[country, to]];
    }),
  );
}

/**
 * Whether `country` gives `holder` a region that has just left it for the country, or that it won and
 * whose people like `holder` best: with a chance that rises with their relations, from `AI_GIVE_BACK_LEAST` to `AI_GIVE_BACK_MOST` once they are
 * friendly, and never, without a roll, at war.
 */
export function aiGivesBack(
  state: Pick<GameState, 'turn' | 'wars' | 'relations'>,
  country: CountryId,
  holder: CountryId,
  dice: Dice,
): boolean {
  if (warBetween(state, country, holder)) return false;
  const trust = between(relationsBetween(state, country, holder), 0, FRIENDLY_RELATIONS);
  return dice.roll() < Math.max(AI_GIVE_BACK_LEAST, AI_GIVE_BACK_MOST * trust);
}

/** The chance that the AI brings a destroyed country back with its region it took from another. */
export const AI_REVIVE_CHANCE = 0.25;

/**
 * Whether `country` hands a region it took from another over to `first`, its first owner: by
 * `aiGivesBack` to one that holds a region, and to one destroyed by `AI_REVIVE_CHANCE`; never,
 * without a roll, at war, which one destroyed this very turn still is.
 */
export function aiHandsOver(
  state: Pick<GameState, 'turn' | 'wars' | 'relations' | 'ownership'>,
  country: CountryId,
  first: CountryId,
  dice: Dice,
): boolean {
  if (warBetween(state, country, first)) return false;
  return Object.values(state.ownership).includes(first)
    ? aiGivesBack(state, country, first, dice)
    : dice.roll() < AI_REVIVE_CHANCE;
}

/** The number a war between two countries rolled to decide whether to end in peace. */
export interface PeaceRoll {
  readonly sides: War['sides'];
  readonly roll: number;
}

/**
 * The wars between two countries other than the player's that end in peace as `state` stands, and
 * the rolls that decided: each war calm for `PEACE_CALM_TURNS` in which neither `refusesPeace` rolls,
 * in the order of its pair, and ends when the roll falls below `AI_PEACE_CHANCE`.
 */
export function aiPeace(
  state: GameState,
  dice: Dice,
): { peace: War['sides'][]; rolls: PeaceRoll[] } {
  const calm = state.wars
    .filter((war) => !war.sides.includes(state.country) && calmTurnsLeft(war, state.turn) === 0)
    .filter((war) => !war.sides.some((side) => refusesPeace(war, side)))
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

/** The regions of `country` next to one of any other country, in the order of the map. */
function bordersOf(state: GameState, world: World, country: CountryId): RegionId[] {
  return regionsOf(state, world, country).filter((region) =>
    [...neighboursOf(world, region)].some((other) => state.ownership[other] !== country),
  );
}

/**
 * The defenders of `region` of `country` that the armies fighting for it are worth, or, where that
 * is more, the strongest attack from a foreign neighbour: half its garrison, as far as the country
 * knows, each side at its strength, the attack's of its `assumedTraining`; 0 without one.
 */
function threatTo(state: GameState, world: World, country: CountryId, region: RegionId): number {
  const defence = defenderStrength(state, region).total;
  let threat = soldiersWorth(besiegersOf(state, country, region), 1, defence);
  for (const neighbour of neighboursOf(world, region)) {
    const holder = state.ownership[neighbour];
    if (holder === undefined || holder === country) continue;
    const attack = Math.ceil(assumedGarrison(state, country, neighbour) / 2);
    const attacking = attackerStrength(state, holder, assumedTraining(state, country, holder));
    threat = Math.max(threat, soldiersWorth(attack, attacking, defence));
  }
  return threat;
}

/**
 * The soldiers `region` of `country` needs to hold against the `threatTo` it, and no fewer than
 * `AI_GARRISON_SHARE` of its people.
 */
function garrisonNeeded(
  state: GameState,
  world: World,
  country: CountryId,
  region: RegionId,
): number {
  const least = Math.floor((state.population[region] ?? 0) * AI_GARRISON_SHARE);
  return Math.max(least, Math.ceil(threatTo(state, world, country, region)));
}

/**
 * How far the treasury of `country` outgrows its budget: from 0 at `AI_SURPLUS_FROM` turns of what
 * its army leaves to 1 at `AI_SURPLUS_FULL`; a treasury beside nothing left is all surplus.
 */
function surplus(state: GameState, world: World, country: CountryId): number {
  const treasury = state.countries[country]?.treasury ?? 0;
  const { disposable } = budget(state, world, country);
  if (disposable <= 0) return treasury > 0 ? 1 : 0;
  return between(treasury / disposable, AI_SURPLUS_FROM, AI_SURPLUS_FULL);
}

/** The most the front of `country` recruits in a turn. */
function frontLimit(state: GameState, world: World, country: CountryId): number {
  return frontOf(state, world, country).reduce(
    (sum, region) => sum + recruitLimit(state, region),
    0,
  );
}

function sum(recruits: Readonly<Record<RegionId, number>>): number {
  return Object.values(recruits).reduce((all, size) => all + size, 0);
}

/** The recruits the treasury of `country` pays for. */
function affordableRecruits(state: GameState, country: CountryId): number {
  return Math.floor((state.countries[country]?.treasury ?? 0) / ARMY.recruitPrice);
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
 * `guard`; nobody out of one that is fought for.
 */
function sendable(state: GameState, region: RegionId): number {
  if (isContested(state, region)) return 0;
  const garrison = state.army[region] ?? 0;
  return Math.max(0, Math.min(Math.ceil(garrison / 2), garrison - guard(state, region).kept));
}

/**
 * The soldiers that `match` the partisans `uprising` raises in `region` this turn, or the militia
 * of its rebellion, with no one of its garrison gone over: what they are worth at its
 * `defenderStrength`, rounded up; and those the AI has `kept` there for it, `AI_REBEL_MARGIN` times
 * as many against rebels. Both are 0 where none rise.
 */
function guard(
  state: GameState,
  region: RegionId,
): { readonly match: number; readonly kept: number } {
  const partisans = uprising(state, region)?.partisans;
  const risen = partisans ?? rebelsOf(state, region)?.militia;
  if (risen === undefined) return { match: 0, kept: 0 };
  const defence = defenderStrength(state, region).total;
  const match = Math.ceil(soldiersWorth(risen, PARTISAN_STRENGTH, defence));
  return { match, kept: partisans === undefined ? match * AI_REBEL_MARGIN : match };
}

/**
 * What is `sendable` from `from`, a region of `country`, and the army it has in `to` already
 * against what the garrison the country takes `to` to hold is worth, its soldiers at
 * `defenderStrength`, of its `assumedTraining`, against the country's `attackerStrength`: 1 at
 * equal forces, 0 with nobody to send or where an ally of the country guards `to`, and no end to it
 * against nobody.
 */
function attackOdds(state: GameState, country: CountryId, from: RegionId, to: RegionId): number {
  return jointOdds(state, country, [from], to);
}

/** The `attackOdds` of all that is `sendable` from the regions `from` together. */
function jointOdds(
  state: GameState,
  country: CountryId,
  from: readonly RegionId[],
  to: RegionId,
): number {
  const size = from.reduce((sum, region) => sum + sendable(state, region), 0);
  const shielded = Object.keys(armiesAbroad(state, to)).some(
    (guard) => isGuarding(state, to, guard) && areAllied(state, guard, country),
  );
  if (size === 0 || shielded) return 0;
  return oddsAgainst(state, country, to, size + (armiesAbroad(state, to)[country] ?? 0));
}

/** The odds of `soldiers` of `country` against those it takes to defend `region` of another. */
function oddsAgainst(
  state: GameState,
  country: CountryId,
  region: RegionId,
  soldiers: number,
): number {
  const defence = garrisonWorth(state, country, region) + guardsWorth(state, country, region);
  return soldiers / soldiersWorth(defence, 1, attackerStrength(state, country));
}

/** The regions of `enemy` that what one region of `country` may send outnumbers, with the best odds. */
export function openRegions(
  state: GameState,
  world: World,
  country: CountryId,
  enemy: CountryId,
): ReadonlyMap<RegionId, number> {
  const open = new Map<RegionId, number>();
  for (const from of regionsOf(state, world, country)) {
    for (const to of neighboursOf(world, from)) {
      if (state.ownership[to] !== enemy) continue;
      const odds = attackOdds(state, country, from, to);
      if (odds > Math.max(1, open.get(to) ?? 0)) open.set(to, odds);
    }
  }
  return open;
}

/** Whether all `country` may send to `region` together outnumbers those it takes to defend it. */
export function mayRetake(
  state: GameState,
  world: World,
  country: CountryId,
  region: RegionId,
): boolean {
  const from = regionsOf(state, world, country).filter((other) =>
    neighboursOf(world, other).has(region),
  );
  return jointOdds(state, country, from, region) > 1;
}

/** Whether an attack from `from`, a region of `country`, on `to` has the `attackOdds` on its side. */
function outnumbers(state: GameState, country: CountryId, from: RegionId, to: RegionId): boolean {
  return attackOdds(state, country, from, to) > 1;
}
