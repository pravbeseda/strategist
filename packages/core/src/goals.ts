import { assumedRatio, mayRetake, openRegions } from './ai.ts';
import { isOwnLand } from './culture.ts';
import { armiesAbroad, warBetween } from './game.ts';
import type { Declaration, GameState, Goal, War } from './game.ts';
import type { CountryId, RegionId, World } from './model.ts';
import type { Dice } from './random.ts';

/** The turns a country tries for a region before it gives it up, unless its army fights there by then. */
export const GOAL_TURNS = 8;

/**
 * How many times as strong as the enemy a country is sure of its hope of victory; any other has as
 * much of that chance as of the strength.
 */
export const HOPE_RATIO = 2;

/** How many times as likely as another a region is chosen whose people like the country best. */
const OWN_LAND_WEIGHT = 3;

/** The odds beyond which a region is no likelier to be chosen. */
const ODDS_WEIGHT_MOST = 3;

/**
 * The wars of `state`, a turn after `before`, with what each side the AI plays fights for from now on.
 * One that began a war by one of the `attacks` of the turn sets out for a region of the enemy, and so
 * does one attacked that has a hope of victory, by `HOPE_RATIO`. One that holds its region by now
 * goes on to the next, as long as it finds one. One that has tried for `GOAL_TURNS` in vain gives
 * its region up, and tries for another if it still has a hope. Without a goal it sets out for the
 * most populous region the enemy took from it this turn, if it `mayRetake` it. A helper has no goal
 * but its ally's war.
 */
export function goalsAfter(
  before: Pick<GameState, 'ownership'>,
  state: GameState,
  world: World,
  dice: Dice,
  attacks: readonly Declaration[],
): War[] {
  return state.wars.map((war) => {
    const [one, other] = war.sides;
    const goals = { ...war.goals };
    for (const [country, enemy] of [
      [one, other],
      [other, one],
    ] as const) {
      if (country === state.country) continue;
      const sides = { country, enemy };
      const goal = goalAfter(war.goals?.[country], before, state, world, dice, attacks, sides);
      if (goal) goals[country] = goal;
    }
    return Object.keys(goals).length > 0 ? { ...war, goals } : war;
  });
}

function goalAfter(
  goal: Goal | undefined,
  before: Pick<GameState, 'ownership'>,
  state: GameState,
  world: World,
  dice: Dice,
  attacks: readonly Declaration[],
  { country, enemy }: Declaration,
): Goal | undefined {
  const { turn, ownership } = state;
  const over = { over: turn };
  const next = (but?: RegionId): Goal => {
    const region = chosenRegion(state, world, dice, { country, enemy }, but);
    return region === undefined ? over : { region, since: turn };
  };
  const hopes = () => dice.roll() < assumedRatio(state, world, country, enemy) / HOPE_RATIO;
  if (goal && 'ally' in goal) return warBetween(state, goal.ally, enemy) ? goal : over;
  if (goal && 'region' in goal) {
    if (ownership[goal.region] !== enemy) return next();
    const fights = armiesAbroad(state, goal.region)[country] !== undefined;
    if (fights || turn - goal.since < GOAL_TURNS) return goal;
    return hopes() ? next(goal.region) : over;
  }
  if (!goal) {
    const began = (by: CountryId, on: CountryId) =>
      attacks.some((attack) => attack.country === by && attack.enemy === on);
    if (began(country, enemy)) return next();
    if (began(enemy, country)) return hopes() ? next() : over;
    return undefined;
  }
  const people = (region: RegionId) => state.population[region] ?? 0;
  const [lost] = Object.keys(ownership)
    .filter((region) => before.ownership[region] === country && ownership[region] === enemy)
    .sort((a, b) => people(b) - people(a));
  return lost !== undefined && mayRetake(state, world, country, lost)
    ? { region: lost, since: turn }
    : goal;
}

/**
 * One of the `openRegions` of the enemy but `but`, by chance: the likelier the more people it has and
 * the better the odds, and likelier still on own land; `undefined` without any.
 */
function chosenRegion(
  state: GameState,
  world: World,
  dice: Dice,
  { country, enemy }: Declaration,
  but: RegionId | undefined,
): RegionId | undefined {
  const weighed = [...openRegions(state, world, country, enemy)]
    .filter(([region]) => region !== but)
    .map(([region, odds]) => ({
      region,
      weight:
        (state.population[region] ?? 0) *
        Math.min(ODDS_WEIGHT_MOST, odds) *
        (isOwnLand(state, region, country) ? OWN_LAND_WEIGHT : 1),
    }));
  if (weighed.length === 0) return undefined;
  let left = dice.roll() * weighed.reduce((sum, { weight }) => sum + weight, 0);
  return (weighed.find(({ weight }) => (left -= weight) < 0) ?? weighed.at(-1))?.region;
}
