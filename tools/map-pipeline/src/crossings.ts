import type { RegionId } from '@strategist/core';

/** Two regions across a strait, which detachments cross as they cross a land border. */
export type Crossing = readonly [RegionId, RegionId];

/**
 * The land neighbours with each crossing added both ways, and an issue for a crossing of a region
 * not on the map or of two regions already neighbours, by land or by an earlier crossing.
 */
export function addCrossings(
  borders: ReadonlyMap<RegionId, ReadonlySet<RegionId>>,
  crossings: readonly Crossing[],
): { neighbours: Map<RegionId, Set<RegionId>>; issues: string[] } {
  const neighbours = new Map([...borders].map(([region, adjacent]) => [region, new Set(adjacent)]));
  const issues: string[] = [];
  for (const [a, b] of crossings) {
    const fromA = neighbours.get(a);
    const fromB = neighbours.get(b);
    if (!fromA || !fromB) {
      issues.push(`crossing ${a}–${b}: a region not on the map`);
    } else if (fromA.has(b)) {
      issues.push(`crossing ${a}–${b}: the regions are already neighbours`);
    } else {
      fromA.add(b);
      fromB.add(a);
    }
  }
  return { neighbours, issues };
}
