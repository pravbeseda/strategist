import { warRisks } from './ai.ts';
import { outspied } from './espionage.ts';
import { warBetween } from './game.ts';
import type { GameState } from './game.ts';
import type { CountryId, World } from './model.ts';

/** The chance a turn of a war on the player from which they are warned of it. */
export const WARNING_CHANCE = 0.03;

/** The turns from one warning of a country to the next at the earliest. */
export const WARNING_PAUSE = 20;

/** A country that the player's spies tell may declare war, and the chance a turn that it does. */
export interface Warning {
  readonly country: CountryId;
  readonly chance: number;
}

/**
 * The chance a turn that `country` declares war on the player, by what it weighs as `state` stands;
 * nothing for a country their spies do not see or at war with them already.
 */
export function knownWarChance(
  state: GameState,
  world: World,
  country: CountryId,
): number | undefined {
  const player = state.country;
  if (warBetween(state, country, player)) return undefined;
  if (!outspied(state, world, player).has(country)) return undefined;
  return warRisks(state, world, country).find(({ enemy }) => enemy === player)?.chance ?? 0;
}

/**
 * The countries a turn from `before` to `after` warns the player of, in the order of their ids:
 * those whose `knownWarChance` has reached `WARNING_CHANCE` in it, but for one they were warned of
 * less than `WARNING_PAUSE` turns ago.
 */
export function warWarnings(before: GameState, after: GameState, world: World): Warning[] {
  const known = (state: GameState, country: CountryId) =>
    knownWarChance(state, world, country) ?? 0;
  return [...outspied(after, world, after.country)].sort().flatMap((country) => {
    if (after.turn - (before.warned[country] ?? -Infinity) < WARNING_PAUSE) return [];
    const chance = known(after, country);
    return chance >= WARNING_CHANCE && known(before, country) < WARNING_CHANCE
      ? [{ country, chance }]
      : [];
  });
}

/** `GameState.warned` of `before` as the `warnings` of the turn that begins `turn` leave it. */
export function withWarnings(
  { warned }: Pick<GameState, 'warned'>,
  warnings: readonly Warning[],
  turn: number,
): GameState['warned'] {
  return Object.fromEntries([
    ...Object.entries(warned).filter(([, told]) => turn - told < WARNING_PAUSE),
    ...warnings.map(({ country }) => [country, turn] as const),
  ]);
}
