import type { MarkerSide } from './theme.ts';

/**
 * The armies in a region of several as they stand in a column: those above the mark of their battle
 * and those below it. The player's enemies stand below and all others above, whoever holds the
 * region; where none of the armies is an enemy, or all are, those who attack `holder` stand below.
 */
export function battleColumn<T extends { readonly side: MarkerSide }>(
  holder: T | undefined,
  others: readonly T[],
): { readonly above: readonly T[]; readonly below: readonly T[] } {
  const all = holder ? [holder, ...others] : others;
  const below = all.filter(({ side }) => side === 'enemy');
  return below.length > 0 && below.length < all.length
    ? { above: all.filter(({ side }) => side !== 'enemy'), below }
    : { above: holder ? [holder] : [], below: others };
}
