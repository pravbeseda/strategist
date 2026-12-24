import type { RegionId } from '@strategist/core';

/** Two regions across a strait, which detachments cross as they cross a land border. */
export type Crossing = readonly [RegionId, RegionId];

/** The kilometres of border a crossing counts as, whatever the width of the strait. */
export const CROSSING_LENGTH = 100;

/**
 * The land neighbours with each crossing added both ways, `CROSSING_LENGTH` long, and an issue for a
 * crossing of a region not on the map or of two regions already neighbours, by land or by an earlier
 * crossing.
 */
export function addCrossings(
  borders: ReadonlyMap<RegionId, ReadonlyMap<RegionId, number>>,
  crossings: readonly Crossing[],
): { neighbours: Map<RegionId, Map<RegionId, number>>; issues: string[] } {
  const neighbours = new Map([...borders].map(([region, adjacent]) => [region, new Map(adjacent)]));
  const issues: string[] = [];
  for (const [a, b] of crossings) {
    const fromA = neighbours.get(a);
    const fromB = neighbours.get(b);
    if (!fromA || !fromB) {
      issues.push(`crossing ${a}–${b}: a region not on the map`);
    } else if (fromA.has(b)) {
      issues.push(`crossing ${a}–${b}: the regions are already neighbours`);
    } else {
      fromA.set(b, CROSSING_LENGTH);
      fromB.set(a, CROSSING_LENGTH);
    }
  }
  return { neighbours, issues };
}
