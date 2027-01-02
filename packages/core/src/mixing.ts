import type { GameState } from './game.ts';
import type { CountryId } from './model.ts';

/**
 * What the regions that changed hands from `before` to `after` do to a level of each country that
 * holds a region with people: the level is the mean of its regions by their people, those it held
 * in `before` at its own `levelOf`, and each other at what it `brings` from the country that held
 * it, that country's level unless given. Exactly 0 for a country that took none, and for one that
 * kept none of its own, which lives on at the level it fell with.
 */
export function mixed(
  before: Pick<GameState, 'ownership'>,
  after: Pick<GameState, 'ownership' | 'population'>,
  levelOf: (country: CountryId) => number,
  brings: (country: CountryId) => number = levelOf,
): ReadonlyMap<CountryId, number> {
  const kept = new Set(
    Object.entries(after.ownership).flatMap(([region, holder]) =>
      before.ownership[region] === holder ? [holder] : [],
    ),
  );
  const people = new Map<CountryId, number>();
  const brought = new Map<CountryId, number>();
  for (const [region, holder] of Object.entries(after.ownership)) {
    const count = after.population[region] ?? 0;
    const from = before.ownership[region] ?? holder;
    const apart = from === holder || !kept.has(holder) ? 0 : brings(from) - levelOf(holder);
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
