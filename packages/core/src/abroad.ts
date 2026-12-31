import { knownGarrison, warBetween } from './game.ts';
import type { GameState } from './game.ts';
import type { CountryId, RegionId, World } from './model.ts';

/** The armies of other countries that fight for `region`, by country; empty where nobody does. */
export function armiesAbroad(
  state: Pick<GameState, 'abroad'>,
  region: RegionId,
): Readonly<Record<CountryId, number>> {
  return state.abroad[region] ?? {};
}

/** Whether `region` is fought for: an army of another country than its holder's stands there. */
export function isContested(state: Pick<GameState, 'abroad'>, region: RegionId): boolean {
  return state.abroad[region] !== undefined;
}

/**
 * The `armiesAbroad` in `region` as the player knows them: whoever sees its garrison sees them too;
 * `undefined` where it is fought for by armies they do not see.
 */
export function knownArmiesAbroad(
  state: Pick<GameState, 'turn' | 'country' | 'ownership' | 'army' | 'abroad' | 'intel'>,
  region: RegionId,
): Readonly<Record<CountryId, number>> | undefined {
  if (!isContested(state, region)) return {};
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
  state: Pick<GameState, 'ownership' | 'army' | 'abroad'>,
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
 * The armies once each one abroad that no war keeps there has left: it joins the garrison of a
 * region its own country holds by now, goes to its `nearestHome` from one whose holder it is at
 * peace with, and is disbanded where its country holds no region.
 */
export function homeward(
  state: Pick<GameState, 'ownership' | 'army' | 'abroad' | 'wars'>,
  world: World,
): Armies {
  const army = { ...state.army };
  const abroad: Armies['abroad'] = {};
  const leaving: { region: RegionId; country: CountryId; soldiers: number }[] = [];
  for (const [region, armies] of Object.entries(state.abroad)) {
    const holder = state.ownership[region];
    for (const [country, soldiers] of Object.entries(armies)) {
      const stays =
        holder !== undefined &&
        holder !== country &&
        warBetween(state, holder, country) !== undefined &&
        Object.values(state.ownership).includes(country);
      if (stays) (abroad[region] ??= {})[country] = soldiers;
      else leaving.push({ region, country, soldiers });
    }
  }
  // Only once all who stay are known is it clear which regions are still fought for.
  for (const { region, country, soldiers } of leaving) {
    const home =
      state.ownership[region] === country
        ? region
        : nearestHome({ ownership: state.ownership, army, abroad }, world, region, country);
    if (home !== undefined) army[home] = (army[home] ?? 0) + soldiers;
  }
  return { army, abroad };
}
