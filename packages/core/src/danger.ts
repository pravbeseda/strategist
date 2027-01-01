import { alliesOf, countryTotals, enemies, warBetween } from './game.ts';
import type { GameState } from './game.ts';
import type { CountryId, World } from './model.ts';
import { attackerStrength } from './strength.ts';
import { neighbourCountries } from './trade.ts';

/** What the countries in danger ask of the map again and again, each found once. */
export interface Survey {
  readonly near: (country: CountryId) => ReadonlySet<CountryId>;
  /** What the army of a country is worth at its `attackerStrength`, wherever it stands. */
  readonly worth: (country: CountryId) => number;
  readonly holds: (country: CountryId) => boolean;
}

/** The `Survey` of `state`, which its wars and its relations do not change. */
export function survey(state: GameState, world: World): Survey {
  const holders = new Set(Object.values(state.ownership));
  const once = <T>(find: (country: CountryId) => T) => {
    const found = new Map<CountryId, T>();
    return (country: CountryId): T => {
      const known = found.get(country) ?? find(country);
      found.set(country, known);
      return known;
    };
  };
  return {
    near: once((country) => neighbourCountries(state, world, country)),
    worth: once((country) => countryTotals(state, country).army * attackerStrength(state, country)),
    holds: (country) => holders.has(country),
  };
}

/** What tells how two countries stand. */
export type Stands = Pick<GameState, 'wars' | 'relations'>;

/**
 * How many times what `caller` and its allies at war with them are worth its enemies next to it are,
 * `enemy` among them wherever it stands, and `helper` beside the caller, if given; 0 without an enemy.
 * Who calls for help tells how things stand, so this goes by the armies as they are.
 */
export function pressure(
  state: Stands,
  { near, worth }: Survey,
  caller: CountryId,
  { enemy, helper }: { readonly enemy?: CountryId; readonly helper?: CountryId } = {},
): number {
  const foes = enemies(state, caller).filter((foe) => near(caller).has(foe) || foe === enemy);
  const friends = alliesOf(state, caller).filter((ally) =>
    foes.some((foe) => warBetween(state, ally, foe)),
  );
  const side = new Set([caller, ...friends, ...(helper === undefined ? [] : [helper])]);
  const all = (countries: Iterable<CountryId>) =>
    [...countries].reduce((sum, country) => sum + worth(country), 0);
  const against = all(foes);
  return against === 0 ? 0 : against / all(side);
}
