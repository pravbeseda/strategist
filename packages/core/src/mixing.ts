import type { GameState } from './game.ts';
import type { CountryId } from './model.ts';

/**
 * What the regions that changed hands from `before` to `after` do to a level of each country that
 * holds a region with people: the level is the mean of its regions by their people, each at what
 * `levelOf` gives the country that held it in `before`. Exactly 0 for a country that took none.
 */
export function mixed(
  before: Pick<GameState, 'ownership'>,
  after: Pick<GameState, 'ownership' | 'population'>,
  levelOf: (country: CountryId) => number,
): ReadonlyMap<CountryId, number> {
  const people = new Map<CountryId, number>();
  const brought = new Map<CountryId, number>();
  for (const [region, holder] of Object.entries(after.ownership)) {
    const count = after.population[region] ?? 0;
    const from = before.ownership[region] ?? holder;
    const apart = from === holder ? 0 : levelOf(from) - levelOf(holder);
    people.set(holder, (people.get(holder) ?? 0) + count);
    brought.set(holder, (brought.get(holder) ?? 0) + count * apart);
  }
  return new Map(
    [...people].map(([country, count]) => [
      country,
      count > 0 ? (brought.get(country) ?? 0) / count : 0,
    ]),
  );
}
