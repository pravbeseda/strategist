import { trainingAfter } from './army.ts';
import { countryTotals } from './game.ts';
import type { CountryState, GameState, TrainingSighting } from './game.ts';
import type { CountryId, RegionId } from './model.ts';

/** The level the army of `country` is trained to, none for one `state` does not have. */
export function trainingOf(state: Pick<GameState, 'countries'>, country: CountryId): number {
  return state.countries[country]?.training ?? 0;
}

/** What `viewer` saw of the level of the army of `country`. */
type TrainingLook = TrainingSighting & { readonly viewer: CountryId; readonly country: CountryId };

/** What knowing the level of an army takes. */
type Known = Pick<GameState, 'turn' | 'country' | 'countries' | 'seenTraining'>;

/**
 * What `viewer`, the player's country unless given, knows of the level of the army of `country`:
 * its own, one its spies see this turn, the sighting of another, dated by its turn, or nothing.
 */
export function knownTraining(
  state: Known,
  country: CountryId,
  viewer: CountryId = state.country,
): { readonly level: number; readonly turn?: number } | undefined {
  if (country === viewer) return { level: trainingOf(state, country) };
  const sighting = state.seenTraining[viewer]?.[country];
  // Levels move only as a turn ends, so a sighting of this turn is the level.
  return sighting?.turn === state.turn ? { level: sighting.level } : sighting;
}

/**
 * The level `viewer` takes the army of `country` to have: what it knows of it this turn, and
 * otherwise no less than its own and than it last saw, since levels rise and an army taken for a
 * weaker one than it is invites a hopeless attack.
 */
export function assumedTraining(state: Known, viewer: CountryId, country: CountryId): number {
  const known = knownTraining(state, country, viewer);
  if (known && known.turn === undefined) return known.level;
  return Math.max(trainingOf(state, viewer), known?.level ?? 0);
}

/**
 * `countries` with the level a turn leaves each of their armies, `trainingAfter` a turn of the coins
 * it `spent`, by the soldiers `after` gives it.
 */
export function withTraining(
  countries: Readonly<Record<CountryId, CountryState>>,
  after: Pick<GameState, 'ownership' | 'population' | 'army' | 'abroad'>,
  spent: ReadonlyMap<CountryId, number>,
): Record<CountryId, CountryState> {
  return Object.fromEntries(
    Object.entries(countries).map(([country, state]) => {
      const { army } = countryTotals(after, country);
      const training = trainingAfter(state.training, spent.get(country) ?? 0, army);
      return [country, { ...state, training }];
    }),
  );
}

/** The looks that the regions `spied` of each country give at the levels of their holders, on `turn`. */
export function levelsSpied(
  state: Pick<GameState, 'countries' | 'ownership'>,
  spied: ReadonlyMap<CountryId, readonly RegionId[]>,
  turn: number,
): TrainingLook[] {
  return [...spied].flatMap(([viewer, regions]) =>
    [...new Set(regions.flatMap((region) => state.ownership[region] ?? []))].map((country) => ({
      viewer,
      country,
      turn,
      level: trainingOf(state, country),
    })),
  );
}

/** The sightings of `GameState.seenTraining` with those of a turn added, each over an older one. */
export function withTrainingSeen(
  seen: GameState['seenTraining'],
  looks: Iterable<TrainingLook>,
): Record<CountryId, Record<CountryId, TrainingSighting>> {
  const all = Object.fromEntries(
    Object.entries(seen).map(([viewer, sightings]) => [viewer, { ...sightings }]),
  );
  for (const { viewer, country, turn, level } of looks) {
    (all[viewer] ??= {})[country] = { turn, level };
  }
  return all;
}
