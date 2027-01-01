import {
  armiesAbroad,
  enemies,
  isContested,
  isFighting,
  isGuarding,
  knownGarrison,
  opponentsIn,
  warBetween,
} from './game.ts';
import type { Fought, GameState } from './game.ts';
import type { CountryId, RegionId, World } from './model.ts';

/**
 * The `armiesAbroad` in `region` as `country`, the player's unless given, knows them: whoever sees
 * its garrison sees them too; `undefined` for armies it does not see.
 */
export function knownArmiesAbroad(
  state: Pick<GameState, 'turn' | 'country' | 'ownership' | 'army' | 'abroad' | 'intel'>,
  region: RegionId,
  country: CountryId = state.country,
): Readonly<Record<CountryId, number>> | undefined {
  if (state.abroad[region] === undefined) return {};
  const known = knownGarrison(state, region, country);
  return known && known.turn === undefined ? armiesAbroad(state, region) : undefined;
}

/** What tells where an army goes home to. */
type Homes = Fought & Pick<GameState, 'army'>;

/**
 * The best of `regions` for an army of `country` to go home to: one that is not fought for, then
 * the one with the most soldiers, the first among equals; none where it holds none of them.
 */
function bestHome(
  state: Homes,
  regions: readonly RegionId[],
  country: CountryId,
): RegionId | undefined {
  const homes = regions.filter((region) => state.ownership[region] === country);
  const calm = homes.filter((home) => !isContested(state, home));
  const [first, ...others] = calm.length > 0 ? calm : homes;
  const soldiers = (home: RegionId) => state.army[home] ?? 0;
  return (
    first && others.reduce((best, home) => (soldiers(home) > soldiers(best) ? home : best), first)
  );
}

/** The region an army of `country` that leaves a battle for `region` goes to, next to it if any. */
export function wayOut(
  state: Homes,
  world: World,
  region: RegionId,
  country: CountryId,
): RegionId | undefined {
  return bestHome(state, [...(world.neighbours.get(region) ?? [])], country);
}

/**
 * The region of `country` nearest to `region`, counted over the borders of the map, and of equally
 * near ones the `bestHome`. One no way leads to is the first of the country's on the map;
 * `undefined` for a country without a region.
 */
export function nearestHome(
  state: Homes,
  world: World,
  region: RegionId,
  country: CountryId,
): RegionId | undefined {
  const reached = new Set([region]);
  let ring = [region];
  while (ring.length > 0) {
    ring = ring.flatMap((from) =>
      [...(world.neighbours.get(from) ?? [])].filter((next) => {
        if (reached.has(next)) return false;
        reached.add(next);
        return true;
      }),
    );
    const home = bestHome(state, ring, country);
    if (home !== undefined) return home;
  }
  return [...world.regions.keys()].find((other) => state.ownership[other] === country);
}

/** Leaves `soldiers` of `country` in `region` of another, and no trace of an army of none. */
export function setArmyAbroad(
  abroad: Armies['abroad'],
  region: RegionId,
  country: CountryId,
  soldiers: number,
): void {
  const armies = Object.fromEntries(
    Object.entries({ ...abroad[region], [country]: soldiers }).filter(([, size]) => size > 0),
  );
  if (Object.keys(armies).length > 0) abroad[region] = armies;
  else Reflect.deleteProperty(abroad, region);
}

/** The armies of a turn or a move under way, to be changed in place. */
export interface Armies {
  readonly army: Record<RegionId, number>;
  readonly abroad: Record<RegionId, Record<CountryId, number>>;
}

/** The armies once the garrison of `region` stays there as that of `country` abroad. */
export function leftOnGuard(
  state: Pick<GameState, 'army' | 'abroad'>,
  region: RegionId,
  country: CountryId,
): Armies {
  const abroad = { ...state.abroad };
  setArmyAbroad(abroad, region, country, state.army[region] ?? 0);
  return { army: { ...state.army, [region]: 0 }, abroad };
}

/** What tells whether an army abroad stays where it stands. */
type Posts = Homes & Pick<GameState, 'country' | 'relations'>;

/**
 * Whether the army of `country` in `region` stays there: it fights for it, or it guards it and is at
 * war with all who do; a guard of a country the AI plays only while it shares an enemy with the
 * holder.
 */
function staysIn(state: Posts, region: RegionId, country: CountryId): boolean {
  if (isFighting(state, region, country)) return true;
  const holder = state.ownership[region];
  if (holder === undefined || !isGuarding(state, region, country)) return false;
  const faced = opponentsIn(state, region, country);
  if (!faced.every((enemy) => warBetween(state, country, enemy))) return false;
  return (
    country === state.country ||
    enemies(state, holder).some((enemy) => warBetween(state, country, enemy))
  );
}

/**
 * The armies once each one abroad that no longer `staysIn` its region has left: it joins the
 * garrison of a region its own country holds by now, goes to its `nearestHome` from any other, and
 * is disbanded where its country holds no region.
 */
export function homeward(state: Posts, world: World): Armies {
  const army = { ...state.army };
  const abroad: Armies['abroad'] = {};
  for (const [region, armies] of Object.entries(state.abroad)) {
    for (const [country, soldiers] of Object.entries(armies)) {
      if (staysIn(state, region, country)) {
        (abroad[region] ??= {})[country] = soldiers;
        continue;
      }
      const home =
        state.ownership[region] === country
          ? region
          : nearestHome({ ...state, army }, world, region, country);
      if (home !== undefined) army[home] = (army[home] ?? 0) + soldiers;
    }
  }
  return { army, abroad };
}
