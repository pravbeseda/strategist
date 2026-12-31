import { knownGarrison, warBetween } from './game.ts';
import type { GameState } from './game.ts';
import type { CountryId, RegionId, World } from './model.ts';

/** The armies of other countries in `region`, by country; empty where none stands. */
export function armiesAbroad(
  state: Pick<GameState, 'abroad'>,
  region: RegionId,
): Readonly<Record<CountryId, number>> {
  return state.abroad[region] ?? {};
}

/** What tells whether an army abroad fights. */
type Fought = Pick<GameState, 'ownership' | 'abroad' | 'wars'>;

/** Whether the army of `country` in `region` fights for it: it is at war with the holder. */
export function isFighting(
  state: Pick<Fought, 'ownership' | 'wars'>,
  region: RegionId,
  country: CountryId,
): boolean {
  const holder = state.ownership[region];
  return (
    holder !== undefined &&
    holder !== country &&
    warBetween(state, holder, country) !== undefined &&
    Object.values(state.ownership).includes(country)
  );
}

/** Whether `region` is fought for: an army at war with its holder stands there. */
export function isContested(state: Fought, region: RegionId): boolean {
  return Object.keys(armiesAbroad(state, region)).some((country) =>
    isFighting(state, region, country),
  );
}

/**
 * The `armiesAbroad` in `region` as the player knows them: whoever sees its garrison sees them too;
 * `undefined` for armies they do not see.
 */
export function knownArmiesAbroad(
  state: Pick<GameState, 'turn' | 'country' | 'ownership' | 'army' | 'abroad' | 'intel'>,
  region: RegionId,
): Readonly<Record<CountryId, number>> | undefined {
  if (state.abroad[region] === undefined) return {};
  const known = knownGarrison(state, region);
  return known && known.turn === undefined ? armiesAbroad(state, region) : undefined;
}

/**
 * The region of `country` nearest to `region`, counted over the borders of the map: of equally near
 * ones one that is not fought for, then the one with the most soldiers, the first found among
 * equals. One no way leads to is the first of the country's on the map; `undefined` for a country
 * without a region.
 */
export function nearestHome(
  state: Fought & Pick<GameState, 'army'>,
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
    const homes = ring.filter((next) => state.ownership[next] === country);
    const calm = homes.filter((home) => !isContested(state, home));
    const [first, ...others] = calm.length > 0 ? calm : homes;
    if (first !== undefined) {
      const soldiers = (home: RegionId) => state.army[home] ?? 0;
      return others.reduce((best, home) => (soldiers(home) > soldiers(best) ? home : best), first);
    }
  }
  return [...world.regions.keys()].find((other) => state.ownership[other] === country);
}

/** The armies of a turn or a move under way, to be changed in place. */
export interface Armies {
  readonly army: Record<RegionId, number>;
  readonly abroad: Record<RegionId, Record<CountryId, number>>;
}

/**
 * The armies once each one abroad that no longer fights where it stands has left: it joins the
 * garrison of a region its own country holds by now, goes to its `nearestHome` from one whose holder
 * it is at peace with, and is disbanded where its country holds no region.
 */
export function homeward(state: Fought & Pick<GameState, 'army'>, world: World): Armies {
  const army = { ...state.army };
  const abroad: Armies['abroad'] = {};
  for (const [region, armies] of Object.entries(state.abroad)) {
    for (const [country, soldiers] of Object.entries(armies)) {
      if (isFighting(state, region, country)) {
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
