# 0003 — Military groundwork

## Goal

Lay the first stone of the military side: every region starts with an army of its owner, and the region panel shows its size.

## Scope

**In:** region armies in the scenario data, their checks in the core, the army line in the region panel.

**Out:** orders and control of armies, army markers on the map, combat, recruitment and losses, armies in the game state and the save, per-country militarisation, unit properties (health, morale), equipment.

## Design decisions

- **An army is one universal unit in a region, with a size.** A region holds at most one army of a country; armies of one country meeting in a region merge. At the start every region holds one army, of the region's owner. Later, health and morale become properties of an army, and equipment a property of a country's whole military. Rejected for the start: one army per country in its capital (needs capitals, some lie beyond the map frame, and every other region stands empty), armies on the borders only (needs a region adjacency graph, and a peaceful start has no threatened border), a hand-written placement (hundreds of rows, against "generated, not drawn").
- **Size: one share of the population for every country, 0.4 %.** `shortcut: every country equally militarised; replace the share with a per-country table in tools/map-pipeline/maps/europe/ once combat makes the numbers matter.` Rejected for now: the World Bank's armed forces personnel (`MS.MIL.TOTL.P1`, CC BY attribution, Yugoslavia assembled from its members, clipped countries scaled, gaps), a per-country table (realism buys nothing before combat).
- **Armies are scenario data, like the population.** The pipeline writes `army: Record<RegionId, number>` into `scenario.json`, a whole number of soldiers per region, rounded from the population and the share in `tools/map-pipeline/maps/europe/army.ts`. `loadWorld` checks it as it checks the population: an army for every region on the map and no other, each a safe whole number from 0. A scenario thus owns its starting armies, and a per-country table later changes only the pipeline. Rejected: computing the armies in the core at `newGame` (a scenario could not set its own).
- **Armies stay in `World` for now.** Nothing changes an army in this step, so `GameState` and the save format are unchanged; armies join the game state with the first mechanic that changes them, as the population did with the turn loop.
- **The region panel shows the army** below the population, with the same digit grouping: `Army: 13,600` / `Гарнизон: 13 600`. The English name is "army" everywhere (data, code, interface); the Russian interface says «Гарнизон». Markers on the map wait for control, when they will be clicked and dragged.

## Implementation steps

One step, one pull request: checks green, self-review, `/ali-review-pr-duo`, then the owner merges. This plan is committed in it.

### Step 3.1 — Region armies

- Pipeline: `ARMY_SHARE` in `maps/europe/army.ts`; `army` in `scenario.json`.
- Core: `Scenario` and `World` gain the army; `loadWorld` checks it.
- Client: the army line in the region panel, in both languages.
- Done when: the tests below pass, CI is green on every platform, and the owner has seen the armies of a few regions on the web.

## Testing plan

- **Pipeline (contract, on the committed output):** every region's army is `ARMY_SHARE` of its population, rounded.
- **Core (unit):** `loadWorld` keeps the armies; it rejects a region without an army, an army of a region not on the map, and one that is negative, fractional or not a number.
- **Client (component):** the panel shows the selected region's army in both languages.
- **Smoke, web (Playwright):** select Bohemia and expect an army line in the panel.
