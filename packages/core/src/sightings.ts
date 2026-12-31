import { homeward } from './abroad.ts';
import { spiedRegions } from './espionage.ts';
import type { GameState, Sighting } from './game.ts';
import type { CountryId, RegionId, World } from './model.ts';
import { levelsSpied, withTrainingSeen } from './training.ts';

/**
 * What the countries know once the borders or the garrisons of `state` have moved since its turn
 * began: the garrisons and the levels their spies see now, and what they saw this turn and see no
 * more dated by the last one; nothing of a region a country holds.
 */
export function standingSightings(
  state: Pick<GameState, 'turn' | 'countries' | 'ownership' | 'army' | 'intel' | 'seenTraining'>,
  world: World,
): Pick<GameState, 'intel' | 'seenTraining'> {
  const spied = spiedRegions(state, world);
  const intel = [...new Set([...Object.keys(state.intel), ...spied.keys()])].map(
    (country): [CountryId, Record<RegionId, Sighting>] => {
      const before = Object.entries(state.intel[country] ?? {})
        .filter(([region]) => state.ownership[region] !== country)
        .map(([region, { turn, soldiers }]): [RegionId, Sighting] => [
          region,
          { turn: Math.min(turn, state.turn - 1), soldiers },
        ]);
      const now = (spied.get(country) ?? []).map((region): [RegionId, Sighting] => [
        region,
        { turn: state.turn, soldiers: state.army[region] ?? 0 },
      ]);
      return [country, Object.fromEntries([...before, ...now])];
    },
  );
  return {
    intel: Object.fromEntries(intel.filter(([, seen]) => Object.keys(seen).length > 0)),
    seenTraining: withTrainingSeen(state.seenTraining, levelsSpied(state, spied, state.turn)),
  };
}

/** The state once the armies abroad that no war keeps there have gone `homeward`, for all to see. */
export function withArmiesHome(state: GameState, world: World): GameState {
  if (Object.keys(state.abroad).length === 0) return state;
  const settled = { ...state, ...homeward(state, world) };
  return { ...settled, ...standingSightings(settled, world) };
}
