# 0041 — Influence

## Goal

Step 1 of plan 0040. The people of a region hold an attitude towards every country, from 0 to 100, in place of the nations culture made of them. Culture and a better life raise it, in the next region and further, less with distance. The country a region likes best is the one its partisans fight for, whose own land it is, and the one it rebels to join.

## Scope

**In:** the attitudes and how they move; partisans, own land, rebellions and the AI's aim for culture by them; the people's tab of the region panel and the turn report.

**Out:** regions leaving by influence (step 2); nations, which come back with migration (step 5); a mode of the map for influence (step 3); what a war or a capture does to the attitudes (step 14).

## Design decisions

- **An attitude of each region towards each country (Q1),** from 0 to 100, independent of the others: `GameState.attitudes`, in place of `nations`. A region starts at `ATTITUDE_START` = 50 towards its first owner and with no other.
- **Everything goes by the favourite (Q2),** the country a region likes best, the first by id among equals: its partisans rise for it, it is its own land (+25 % defence, no reputation lost taking it), it may rebel to join it. Partisans are `PARTISAN_RATE` of the people times the favourite's share of all the attitudes of the region, as the largest nation's share was. The AI's aim for culture counts as foreign what its own share of the attitudes lacks of the whole, as it counted the people of other nations, and a region that holds no attitude at all wholly; counting whole regions that like another country best brought 90 wars in place of 71 in 400 turns. Rejected: partisans and own land by the first owner's nation, two concepts for one thing.
- **Culture and the better life raise it (Q3),** with less effect the higher it is already:
  - culture: `CULTURE_GAIN × reach × coins / people × (1 − attitude / 100)`, `CULTURE_GAIN` = 6.25, the coins a country spent on culture over its people;
  - the better life: `BETTER_LIFE_GAIN × reach × gap / 100 × (1 − attitude / 100)`, `BETTER_LIFE_GAIN` = 3.5, in a region whose holder lives worse than the country by `gap` points of welfare; the simulation's 2.5 was for the next region, which the reach here fades to 3.5 × 0.7;
  - then every attitude wears `ATTITUDE_WEAR` = 0.25 a turn, down to 0, where it is dropped.

  Welfare and reputation stay the condition for a rebellion as plan 0039 made it. Rejected: culture alone, which leaves welfare almost useless; the attitude at home drifting to the holder's welfare, which doubled the regions that leave and let the rich swallow the poor.

- **War leaves the attitudes alone (Q4).** Resentment comes with step 14, where giving a region back or plundering it is a choice.
- **The reach (Q5):** 1 in a country's own regions, `INFLUENCE_FADE` = 0.7 in the regions next to them, and 0.7 of the ring before in each further ring, `INFLUENCE_RINGS` = 4 in all. Rejected: 0.5, where influence stops at the neighbours again; 0.85, where almost half the map likes another country best.
- **The screen (Q6).** The people's tab lists the three countries the region likes best and the player's when it is not among them, at 0 where its people hold none, each with its flag, a bar from 0 to 100 and the number, under a line that says what the numbers are. The report's line on a region near the player says which country it likes best now, when it moves from one favourite to another; a region may come to like no country at all, by wear or, later, by a feud with every neighbour, and neither losing its favourite nor gaining one from none is reported, as noise. The rebellion texts name the country, no longer a nation.
- **The save changes shape:** `SAVE_VERSION` 23, older saves are dropped as before. An attitude is above 0 and up to 100; a region may have none.

## Simulation

Scripts on the core of 4ed9cd8 and on the core this plan built, not in the repository. A peaceful Romania spends 25 % of its income on culture and 20 % of its budget on welfare; the world runs 400 turns, 24 games; regions leave without a fight at 1 % a turn, as step 2 might, unless said otherwise.

| Rule                                 | Countries left | Largest country | Wars | Regions liking another country best, of 277 |
| ------------------------------------ | -------------- | --------------- | ---- | ------------------------------------------- |
| Today, no leaving                    | 29.5           | 53              | 73   |                                             |
| Culture alone                        | 26.4           | 39              | 94   | 63                                          |
| This plan                            | 25.7           | 38              | 88   | 64                                          |
| This plan, rebellions as today       | 30.2           | 51              | 71   | 91                                          |
| The same, built                      | 31.3           | 52              | 70   | 79                                          |
| Also the attitude at home by welfare | 21.6           | 48              | 99   | 150                                         |

At turn 100 Romania is liked best in 2.6 foreign regions under this plan, 0.7 under culture alone. A faster pace saturates every attitude near 100 and makes it fewer: twice the gains, 2.1; four times, 1.8. With rebellions as today, Romania's home attitude at turn 100 is 25, 50 and 73 at 0, 10 and 25 % for culture, and none of its regions rebels, since none of its neighbours offers a better life. The built core gives 73 at home and 62, 44, 28 and 13 in the four rings around it.

## Implementation steps

### Step 41.1 — The core

- `culture.ts`: `attitudeOf`, `attitudeShare`, `attitudesIn`, `favourite`, `isOwnLand` by it, `favouriteShifts` in place of `nationShifts`, `spreadCulture` by the rules above with the welfare of each country as the turn began. `nationShares` and `largestNation` go.
- `game.ts`, `new-game.ts`, `save.ts`: the field, its start and its check.
- `partisans.ts`, `ai.ts`, `turn.ts`: the favourite and its share of the attitudes in place of the largest nation and its share.
- `tools/replay`: the shifts line.

### Step 41.2 — The client

- The people's tab and the report's line, the texts in both languages.

## Testing plan

- Core: the gains and the wear at hand-made values, the reach by rings, the saturation at 100, dropping an attitude at 0, the favourite among equals, partisans and rebellions by the favourite, a save round trip and the rejection of attitudes out of bounds.
- Client: the tab lists the three best and the player's; the report names the new favourite.
- A simulation of the built core against the table above.

## Risks

- **The rebellions stay hopeless until step 2.** On the built core Romania gets 5 a game in 100 turns, today 21, and wins none.
- **A player who spends nothing on culture loses the people's love,** 25 at turn 100, though only a neighbour that lives better can make them rebel.
