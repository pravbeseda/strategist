import { nearestHome, setArmyAbroad } from './abroad.ts';
import type { Armies } from './abroad.ts';
import { ALLIANCE } from './alliance-rules.ts';
import { isDoneWith, refusalPause } from './calls.ts';
import { attitudeOf, cultureOf } from './culture.ts';
import { pressure, survey } from './danger.ts';
import type { Survey } from './danger.ts';
import {
  areAllied,
  countriesAtWar,
  countryTotals,
  enemies,
  isGuarding,
  sidesOf,
  warBetween,
} from './game.ts';
import type { GameState, Petition } from './game.ts';
import { mixed } from './mixing.ts';
import type { CountryId, RegionId, World } from './model.ts';
import { mayTakeIn } from './petitions.ts';
import { between } from './random.ts';
import type { Dice } from './random.ts';
import { standingSightings } from './sightings.ts';
import { welfareOf } from './welfare.ts';

/** What a country brings the one it joins. */
export interface Dowry {
  readonly regions: readonly RegionId[];
  readonly people: number;
  /** The soldiers of its garrisons and of its armies abroad. */
  readonly soldiers: number;
  readonly coins: number;
  /** Its enemies the other is at peace with, and is at war with from then on. */
  readonly enemies: readonly CountryId[];
}

/** A country that has joined another, `to`, with all it had. */
export interface Joining extends Dowry {
  readonly country: CountryId;
  readonly to: CountryId;
}

/** What `country` would bring `to`. */
export function dowryOf(
  state: Pick<GameState, 'countries' | 'ownership' | 'population' | 'army' | 'abroad' | 'wars'>,
  country: CountryId,
  to: CountryId,
): Dowry {
  const totals = countryTotals(state, country);
  return {
    regions: Object.keys(state.ownership).filter((region) => state.ownership[region] === country),
    people: totals.population,
    soldiers: totals.army,
    coins: state.countries[country]?.treasury ?? 0,
    enemies: enemies(state, country).filter((enemy) => !warBetween(state, to, enemy)),
  };
}

/** How the people of `country` like `other`, the mean of its regions by their people. */
export function likingOf(
  state: Pick<GameState, 'ownership' | 'population' | 'attitudes'>,
  country: CountryId,
  other: CountryId,
): number {
  let people = 0;
  let liking = 0;
  for (const [region, holder] of Object.entries(state.ownership)) {
    if (holder !== country) continue;
    const count = state.population[region] ?? 0;
    people += count;
    liking += count * attitudeOf(state, region, other);
  }
  return people > 0 ? liking / people : 0;
}

/**
 * The chance a turn that `country`, which its enemies outweigh `ALLIANCE.joining.outweighed` times,
 * asks `to` to take it in: none but for a larger neighbour `ALLIANCE.joining.stronger` times as strong
 * that `mayTakeIn` it, and else by the reputation of that one, by how the people like it, and by the
 * odds of both against those enemies.
 */
function joiningChance(state: GameState, found: Survey, country: CountryId, to: CountryId): number {
  const { stronger, reputation, liking, odds } = ALLIANCE.joining;
  const regions = (holder: CountryId) =>
    Object.values(state.ownership).filter((other) => other === holder).length;
  const large =
    regions(to) > regions(country) && found.worth(to) >= stronger * found.worth(country);
  if (!large || !mayTakeIn(state, country, to)) return 0;
  const liked = between(likingOf(state, country, to), liking.from, liking.full);
  const together = 1 / pressure(state, found, country, { helper: to });
  return (
    between(state.countries[to]?.reputation ?? 0, reputation.from, reputation.full) *
    Math.max(liking.least, liked) *
    Math.max(odds.least, between(together, odds.from, odds.full))
  );
}

/**
 * The state once `country` has joined `to` with its `dowryOf`: its regions with their garrisons, its
 * coins, its armies abroad and its wars, calm from this turn where `to` was at peace. The levels of
 * `to` are then the means by the people of both, its spies none the more. An army on guard whose
 * country and the holder of its region are allies no more by it goes to its `nearestHome`.
 */
function withJoined(state: GameState, world: World, country: CountryId, to: CountryId): GameState {
  const ownership = Object.fromEntries(
    Object.entries(state.ownership).map(([region, holder]) => [
      region,
      holder === country ? to : holder,
    ]),
  );
  const army = { ...state.army };
  const abroad: Armies['abroad'] = {};
  const leaving: { region: RegionId; owner: CountryId; soldiers: number }[] = [];
  for (const [region, armies] of Object.entries(state.abroad)) {
    for (const [owner, soldiers] of Object.entries(armies)) {
      const now = owner === country ? to : owner;
      const holder = ownership[region] ?? now;
      if (holder === now) army[region] = (army[region] ?? 0) + soldiers;
      else if (isGuarding(state, region, owner) && !areAllied(state, now, holder)) {
        leaving.push({ region, owner: now, soldiers });
      } else setArmyAbroad(abroad, region, now, (abroad[region]?.[now] ?? 0) + soldiers);
    }
  }
  const large = state.countries[to];
  const small = state.countries[country];
  if (!large || !small) throw new RangeError(`${country} may not join ${to}`);
  const after = { ownership, population: state.population };
  /** `own` with what the regions bring, never beyond the two it is the mean of. */
  const mean = (own: number, level: (id: CountryId) => number, brings: number) => {
    const moved = mixed(state, after, level, (id) => (id === country ? brings : level(id)));
    const value = own + (moved.get(to) ?? 0);
    return Math.max(Math.min(own, brings), Math.min(Math.max(own, brings), value));
  };
  const spies = (id: CountryId) => state.countries[id]?.espionage ?? 0;
  const joined: GameState = {
    ...state,
    ownership,
    army,
    abroad,
    wars: [
      ...state.wars.filter(({ sides }) => !sides.includes(country)),
      ...dowryOf(state, country, to).enemies.map((enemy) => ({
        sides: sidesOf(to, enemy),
        calmSince: state.turn,
        // It takes the war over with the land, and wants nothing of the enemy.
        goals: Object.fromEntries(
          [to, enemy]
            .filter((side) => side !== state.country)
            .map((side) => [side, { over: state.turn }]),
        ),
      })),
    ],
    relations: state.relations.filter(({ sides }) => !sides.includes(country)),
    countries: {
      ...state.countries,
      [country]: { ...small, treasury: 0 },
      [to]: {
        ...large,
        treasury: large.treasury + small.treasury,
        welfare: mean(large.welfare, (id) => welfareOf(state, id), small.welfare),
        culture: mean(large.culture, (id) => cultureOf(state, id), small.culture),
        espionage: mean(large.espionage, spies, 0),
      },
    },
    intel: Object.fromEntries(Object.entries(state.intel).filter(([viewer]) => viewer !== country)),
  };
  for (const { region, owner, soldiers } of leaving) {
    const home = nearestHome(joined, world, region, owner);
    if (home !== undefined) army[home] = (army[home] ?? 0) + soldiers;
  }
  return joined;
}

/** What a turn did between the countries about to be lost and those they ask to take them in. */
export interface JoiningEvents {
  readonly joinings: readonly Joining[];
  /**
   * Those the player agreed to take in that wait for a new answer, with the enemies the turn has
   * brought them since, whom the player is at peace with.
   */
  readonly postponed: readonly {
    readonly country: CountryId;
    readonly enemies: readonly CountryId[];
  }[];
  /** Those whose danger has passed with their petition to the player unanswered. */
  readonly unanswered: readonly CountryId[];
}

/**
 * The joinings as a turn ends, from `state`, its turn the one that begins, and `played`, the one the
 * player ended the turn in. First the countries the player has agreed to take in join them, but for
 * one with a war the player could not know of, which asks again; any other petition waits while its
 * country is in danger.
 * Then each other country the AI plays of `ALLIANCE.joining.regions` at most that its enemies outweigh
 * `ALLIANCE.joining.outweighed` times asks the likeliest of its neighbours to take it in, by its
 * `joiningChance`. A country the AI plays takes it in at once; the player's answer waits in
 * `petitions`, one at most of each country, in place of a call that obliges the player to nothing, and
 * none beside one that does, a pledge, or a refusal of late. What the calls and the pledges of the
 * player ask for no more is dropped.
 */
export function joiningsAfter(
  played: Pick<GameState, 'wars'>,
  state: GameState,
  world: World,
  dice: Dice,
): JoiningEvents & { readonly state: GameState } {
  const player = state.country;
  let now = state;
  let found = survey(now, world);
  const joinings: Joining[] = [];
  const unanswered: CountryId[] = [];
  const postponed: JoiningEvents['postponed'][number][] = [];
  let petitions: Petition[] = [];

  const join = (country: CountryId, to: CountryId) => {
    joinings.push({ country, to, ...dowryOf(now, country, to) });
    now = withJoined(now, world, country, to);
    found = survey(now, world);
  };

  for (const petition of state.petitions) {
    const { country, agreed } = petition;
    if (!found.holds(country) || !found.holds(player) || !mayTakeIn(now, country, player)) continue;
    if (agreed) {
      const unforeseen = dowryOf(now, country, player).enemies.filter(
        (enemy) => !warBetween(played, country, enemy),
      );
      if (unforeseen.length === 0) join(country, player);
      else {
        postponed.push({ country, enemies: unforeseen });
        petitions.push({ ...petition, agreed: false });
      }
    } else if (pressure(now, found, country) < ALLIANCE.calls.from) unanswered.push(country);
    else petitions.push(petition);
  }

  const { regions, outweighed } = ALLIANCE.joining;
  for (const country of countriesAtWar(now)) {
    if (country === player || !found.holds(country)) continue;
    if (Object.values(now.ownership).filter((holder) => holder === country).length > regions)
      continue;
    if (pressure(now, found, country) < outweighed) continue;
    const waits =
      [...petitions, ...now.pledges, ...now.calls.filter(({ obliged }) => obliged)].some(
        (other) => other.country === country,
      ) ||
      unanswered.includes(country) ||
      refusalPause(now, player, country) > 0;
    let best: { to: CountryId; chance: number } | undefined;
    for (const to of [...found.near(country)].sort()) {
      if (to === player && waits) continue;
      const chance = joiningChance(now, found, country, to);
      if (chance > (best?.chance ?? 0)) best = { to, chance };
    }
    if (!best || dice.roll() >= best.chance) continue;
    if (best.to === player) petitions.push({ country, since: now.turn, agreed: false });
    else {
      join(country, best.to);
      petitions = petitions.filter((other) => other.country !== country);
    }
  }

  const asks = (country: CountryId) => petitions.some((other) => other.country === country);
  const settled = {
    ...now,
    calls: now.calls.filter((call) => !asks(call.country) && !isDoneWith(now, call)),
    pledges: now.pledges.filter((pledge) => !isDoneWith(now, pledge)),
    petitions: petitions.filter(({ country }) => mayTakeIn(now, country, player)),
  };
  return {
    state: joinings.length > 0 ? { ...settled, ...standingSightings(settled, world) } : settled,
    joinings,
    postponed: postponed.filter(({ country }) =>
      settled.petitions.some((petition) => petition.country === country),
    ),
    unanswered,
  };
}
