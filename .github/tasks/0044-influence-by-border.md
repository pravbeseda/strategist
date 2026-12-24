# 0044 — Influence by the common border

## Goal

The regions that join a country by a rebellion should round off its land. Today they come from anywhere along its border and make a long tail: the influence on a region next to a country is the same however short their border is, and one common neighbour is enough for a rebellion. From now on the longer a region's border with a country, the more it feels its influence and the sooner it rebels to join it, most of all when the country surrounds it.

## Scope

**In:** the lengths of the borders in the map's data; the reach of influence; the chance of a rebellion; a line of the region panel. The rules are the same for the player and the AI.

**Out:** the battle of a rebellion, keeping a region or giving it back; partisans; what the AI aims for with its culture; the influence mode of the map, which shows the attitudes as before.

## Design decisions

- **The share of the border.** `borderShare(region, country)` is the part of the region's border with other regions that lies with the regions of `country`, from 0 to 1. The coast and the land that is not playable do not count, so a region by the sea can be surrounded too. A sea crossing counts as `CROSSING_LENGTH` = 100 km: at 25 and 250 km the simulation gives the same within the noise.
- **Both the influence and the chance go by it (the owner's choice, 2026-12-24).**
  - **The reach,** in place of Q5 of plan 0041: 1 in a country's own regions, and in any other within `INFLUENCE_RINGS` = 4 of them the larger of two: the square root of the share, and `INFLUENCE_FADE` = 0.7 of the largest reach among its foreign neighbours. That is 0.32 at a tenth of the border, 0.71 at a half, which is about what every neighbour has today, and 1 when surrounded. The second part came with the review of the pull request (the owner's choice, 2026-12-24): with the root alone next to a country, a region that barely touches it felt less than one that does not touch it at all, in 112 of the 356 pairs of a country and a region next to it on the start map, and passed that on to the regions behind it.
  - **The chance,** in place of Q1 of plan 0042: `REBELLION_RATE × share × gap / 100` a turn, `REBELLION_RATE` = 0.6 in place of 0.2. It is today's chance at a third of the border, three times as much when surrounded and less than a third of it at a tenth. The other conditions of `mayRebel` stay; a share above 0 takes the place of the common neighbour.

  Rejected: the reach alone, where a region that already likes the country best rebels as soon over a narrow border as over a wide one; the chance alone, where a surrounded region likes the country no more than one it barely touches; no rebellion below a quarter of the border, and the reach equal to the share itself, with either of which fewer than 2 regions join the player in 200 turns.

- **The data.** `map.json` gives each region its neighbours with the length of the common border, `"neighbours": { "bohemia": { "moravia": 171 } }`, in whole kilometres and at least 1, in place of the list of ids. The pipeline measures the arcs two regions share in the simplified topology. The loader checks that a length is a positive number and the same from both sides. `World.neighbours` stays as it is, and `World.borderShares` holds the part each neighbour has in a region's border, worked out once as the world loads.
- **The screen.** The people's tab of a foreign region next to the player gets the line `Border with us: 38 %`, so that the player can tell which region to surround. The line on the chance of a rebellion shows the new chance by itself.
- **No version changes.** The state and the record keep their shape, so a saved game goes on under the new rules. A record is replayed at the commit it was played on, as before.

## Simulation

Scripts on a copy of the core of a9b6984, not in the repository. 48 worlds of 400 turns a row. A peaceful player, Romania, Hungary, Czechoslovakia or Austria in turn, spends 40 % of its income on culture and 20 % of its budget on welfare. (Corrected with plan 0046: the script named Czechoslovakia by an id the scenario does not have, so every fourth world had no player. The figures of the player are means that count those worlds as nothing joined; those of the world stand.) A narrow border is a share below 25 % as the region joins.

| Rule                               | Joined the player by turn 200 | Over a narrow border | The same in the world | Countries left | Largest country | Wars, turns 1–200 and 201–400 |
| ---------------------------------- | ----------------------------- | -------------------- | --------------------- | -------------- | --------------- | ----------------------------- |
| Today                              | 6.5                           | 40 %                 | 42 %                  | 33.6           | 35              | 61 + 11                       |
| The reach by the root of the share | 5.7                           | 27 %                 | 27 %                  | 32.6           | 38              | 63 + 9                        |
| The same, a crossing as 25 km      | 3.8                           | 35 %                 | 27 %                  | 32.5           | 39              | 62 + 11                       |
| The same, a crossing as 250 km     | 4.8                           | 31 %                 | 26 %                  | 33.1           | 40              | 62 + 10                       |
| The chance by 3 × the share        | 4.7                           | 24 %                 | 27 %                  | 32.6           | 39              | 60 + 11                       |
| Both                               | 4.7                           | 22 %                 | 18 %                  | 32.3           | 37              | 65 + 10                       |
| Both, the chance by 2 × the share  | 4.4                           | 19 %                 | 17 %                  | 32.2           | 40              | 62 + 11                       |
| No rebellion over a narrow border  | 1.8                           | 0 %                  | 1 %                   | 32.8           | 39              | 58 + 11                       |
| The reach equal to the share       | 1.9                           | 29 %                 | 23 %                  | 32.6           | 43              | 72 + 10                       |

The player's figures move by about a region between equal rules, as the three rows of the root show, so the world's column decides.

The rule as built, the influence through the neighbours included, against `main`, 96 worlds a row on two sets of seeds:

| Rule                 | Joined the player by turn 200 | Over a narrow border | The same in the world | Countries left | Largest country | Wars, turns 1–200 and 201–400 |
| -------------------- | ----------------------------- | -------------------- | --------------------- | -------------- | --------------- | ----------------------------- |
| `main`               | 6.9                           | 40 %                 | 42 %                  | 32.9 ± 0.4     | 35.5 ± 0.8      | 61 + 11                       |
| **This plan, built** | **4.8**                       | **20 %**             | **19 %**              | **32.2 ± 0.3** | **39.5 ± 1.2**  | **63 + 11**                   |

Of the player's regions at turn 200 those with no more than one neighbour of their own country fall from 0.9 to 0.4. The largest country grows by about 4 regions, which is more than the noise.

## Implementation steps

One pull request: checks green, self-review, `/ali-review-pr-duo`, then the owner merges.

### Step 44.1 — The data and the core

- `tools/map-pipeline`: the lengths beside `regionNeighbours`, `CROSSING_LENGTH` in `addCrossings`, `map.json` built again. Nothing else in `data/` changes.
- `model.ts`, `load-world.ts`: the new shape, its checks, `World.borderShares`. The worlds of the tests in the core, the client and `tools/replay` take the new shape.
- `culture.ts`: `borderShare` and `reachOf`. `rebellions.ts`: `mayRebel`.
- Done when the tests pass, the built core joins regions over a narrow border about as rarely as the row of both rules, and a turn takes no longer than on `main` by more than a tenth.

### Step 44.2 — The client

- The line of the people's tab, in both languages.
- Done when the tests pass and the panel is checked on the web at a desktop size and at 320 px.

## Testing plan

- **Pipeline:** the length of a border of one arc and of several; a crossing; the least of 1 km; on the built map, lengths equal from both sides and the same neighbours as before.
- **Core:** the share with one, several and all neighbours, and with none; the reach at a hand-made share, when surrounded, in the second ring from the better reached of two neighbours, and over a border too short to tell; the chance at two shares with the same gap, and none without a common border; the loader's refusal of a length of 0, of one that is not a number, and of two that differ.
- **Client:** the line for a foreign neighbour, and none for the player's own region or a far one.
- **Smoke:** the existing tests with the numbers the new rolls leave.

## Risks

- **The tail gets rarer, it does not go.** A region may still join over a narrow border. If a played game shows it too often, the next knob is a power of the share in the chance.
- **Fewer regions join,** 4.8 in place of 6.9 by turn 200. `REBELLION_RATE` is the first knob.
- **The largest country gets larger,** 39.5 regions in place of 35.5: this step is no brake on empires either.
- **The simulated player never conquers,** so it does not tell how a surrounded region of an enemy behaves in a war.
