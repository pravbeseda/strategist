# 0042 — Regions leave by influence

## Goal

Step 2 of plan 0040. A region that likes another country better than its holder may rebel, and one battle decides whether it goes over. The country it joins keeps it, which the former holder resents, or gives it back, which improves their relations. This replaces the rebellions of plan 0033, which on the core of today win 0.1 regions of 5.2 rebellions in 100 turns of a peaceful Romania.

## Scope

**In:** the chance of a rebellion, its battle, the choice to keep or give back, the AI's part in all three, the panel and the turn report.

**Out:** the partisans after a conquest, which rise for `PARTISAN_TURNS` turns as before; giving back a region taken by war (step 14); a rebellion a third country stirs up or helps; the attitudes moved by war.

## Design decisions

- **The chance grows with the gap (Q1).** `mayRebel` keeps the conditions of plan 0039: the favourite is not the holder, holds a region next to it, and its welfare and reputation add up to more than the holder's. Such a region rebels with a chance of `REBELLION_RATE × gap / 100` a turn, `REBELLION_RATE` = 0.2 and `gap` the attitude to the favourite less the one to the holder: 2 % at 10 points, 10 % at 50. It replaces the flat `REBELLION_CHANCE`. The holder lowers it by culture. Rejected: a flat chance, a garrison that alone holds the region, a countdown.
- **One battle decides (Q2).** A region rebels as a turn ends, its holder has the next turn to answer, and the battle comes as that turn ends, after the turn's own battles:
  - the rebels are a militia of `MILITIA_RATE` = 1 % of the people times the favourite's `attitudeShare`, which leaves the people, and a part of the garrison, rolled evenly from 0 to 100 %, that goes over to them; they fight at `PARTISAN_STRENGTH`;
  - the rest of the garrison fights at its usual `defenderStrength`;
  - by the rule of every battle, the rebels take the region with whoever is left of them as its garrison, or fall, and the rebellion is over. The region may rebel again.

  The size of the garrison against the people counts by itself. For a militia `M`, a garrison `G` and its strength `d` the rebels win with a chance of `1 − (d × G − M) / (G × (1 + d))`, held to 1, and exact to the soldier in the panel. It stays above 0 however large the garrison is. With 2 million people, half of the attitudes for the favourite and a strength of 1.5, that is 90 % against 8,000 soldiers, 65 % against 16,000 and 47 % against 60,000. Rejected: a garrison that only lowers the chance to rebel, where its soldiers never resist.

- **When a rebellion ends without its battle:** the region is captured during the turn, its favourite changes, or the favourite's country is destroyed. A change of welfare or reputation does not stop it.
- **It starts no war and costs no reputation,** as before.
- **Keep it or give it back (Q3).**
  - Keeping adds `JOINING_GRIEVANCE` = 20 to the grievance of the two countries: at once for a country the AI plays, and for the player as the turn they may give the region back in ends. It heals a point a turn like any other.
  - Giving back adds `RETURN_GRATITUDE` = 20 to a new reason of their relations, `gratitude`, up to `GRATITUDE_LIMIT` = 50. It fades by a point a year and a war takes it all, as with a shared enemy. The region's attitude to the giver is halved, so that it does not rise again at once, a rebellion it has already begun to rejoin that country is over, and the rebels left there become the former holder's garrison.
  - The player chooses during the turn after the win, by a button that acts at once after a confirmation, as making peace does. Doing nothing keeps the region. The button is there only while the former holder still holds a region, the two are at peace, and it is not the player's last region.

  Rejected: a choice before the battle, a dialog that blocks the turn.

- **The AI gives back by relations (Q4),** with a chance of `0.6 × between(relations, 0, FRIENDLY_RELATIONS)` and no less than 5 %, rolled as the region is won; to a country it is at war with, never. The region then never changes hands on the map. Rejected: by fear of a stronger army, a flat 30 %, never.
- **The AI answers a rebellion by recruits:** its `guard` counts the militia, as it counts partisans, so it recruits there first and marches no soldiers out below that.
- **The screen (Q5).**
  - The panel of a region that may rebel shows its chance now, by the line of today. Once it rebels: the militia and the chance that it wins, the player's recruits, marches and fort ordered there counted. In a foreign region that chance shows only while the player's spies see the garrison; otherwise the militia alone.
  - The report tells every rebellion for the player or in a region of the player's as it begins and as it ends, lost ones too, with the soldiers that went over, and those a capture or the end of the favourite's country broke off. Under a win for the player stands the button to give the region back, and the panel of the region has it too. A region of the player's that the AI gave back has its own row.
  - `War grievances` becomes `Grievances`, since a region that left counts among them, and the relations get a line for the gratitude.
- **The state** gets `rebelling`, the regions whose battle comes as this turn ends with the country each rebels for, `joined`, the regions that came over to the player as the last turn ended with their former holders, and `givenBack`, those the player gave back this turn. `taken` goes back to captures alone. `Relation` gets `gratitude`. `SAVE_VERSION` 24.
- **The record** gets the regions the player gave back in a turn, in their order, since a mission may hang on it, replayed before the other orders. `RECORD_VERSION` 7.

## Simulation

Scripts on a copy of the core of 8e5bd73, not in the repository. A peaceful Romania over 100 turns, 32 games a row: with 25 % of its income on culture and 20 % of its budget on welfare, and with nothing on either. The world over 400 turns, 24 games a row, errors about 0.6 of a country and 2 of a region.

| Rule                                            | Joined Romania, of its rebellions | Left Romania without culture, of the rebellions | Countries left | Largest country | Wars   | Regions that left | Given back |
| ----------------------------------------------- | --------------------------------- | ----------------------------------------------- | -------------- | --------------- | ------ | ----------------- | ---------- |
| Today                                           | 0.1 of 5.2                        | 0                                               | 31.3           | 52              | 70     | 0                 | 0          |
| Q1: 3 % a turn, no battle                       | 1.5                               | 2.8                                             | 20.3           | 47              | 94     | 267               | 0          |
| Q1: by the gap, no battle                       | 2.0                               | 2.5                                             | 23.0           | 38              | 90     | 196               | 0          |
| Q2: the garrison lowers the chance              | 1.0                               | 0.9                                             | 25.0           | 44              | 87     | 133               | 0          |
| Q2: one battle                                  | 1.0 of 1.9                        | 1.2 of 3.5                                      | 26.8           | 40              | 82     | 102               | 0          |
| Q4: one battle, a grievance of 20, never back   |                                   |                                                 | 24.8           | 49              | 90     | 116               | 0          |
| Q4: the same, the AI gives back 30 %            | 1.2 of 2.2                        |                                                 | 27.2           | 44              | 84     | 79                | 32         |
| Q4: the same, by fear                           |                                   |                                                 | 25.8           | 48              | 82     | 73                | 33         |
| Q4: the same, by relations                      |                                   |                                                 | 27.5           | 46              | 81     | 62                | 31         |
| **All of this plan, the AI's recruits as well** | **1.0 of 1.9**                    | **0.5 of 2.5**                                  | **28.8**       | **48**          | **80** | **69**            | **38**     |
| The same, built                                 | 0.8 of 1.7                        | 0.6 of 2.7                                      | 27.2           | 47              | 85     | 81                | 43         |

Two rules of this plan are not in the scripts: a country at war with the former holder never gives back, and a capture ends a rebellion. The world of the last row is 48 games on two sets of seeds, on the second of which the scripts gave 28.1 countries and 84 wars. What Romania gains by several tenths is noise. Giving back every region in place of keeping it brings its mean relations with its neighbours from 24 to 28 at turn 100, and its friendly neighbours from 0.1 to 0.6.

## Implementation steps

One pull request: checks green, self-review, `/ali-review-pr-duo`, then the owner merges.

### Step 42.1 — The core

- `rebellions.ts`: `mayRebel` with the chance, the militia, the odds of the rebels, the rolls, and `giveBack`, the player's action; `partisans.ts` for captures alone.
- `turn.ts`: the battle of each rebellion, the AI's choice, the outcome in `Turn` with the soldiers that went over and whether the region was given back.
- `relations.ts`: the grievance of a region that left and the gratitude for one given back.
- `ai.ts`: `guard`. `new-game.ts`, `save.ts`, `record.ts`: the fields and their checks.
- `tools/replay`: the battles of rebellions and the regions given back.
- Done when the tests pass and the built core gives the last row of the table within the noise.

### Step 42.2 — The client

- The lines and the button of the panel, the rows and the button of the report, the reasons of the relations, in both languages.
- Done when the tests pass and the screens are checked on the web at a desktop size and at 320 px.

## Testing plan

- **Core:** the chance at hand-made gaps and none without each condition; the odds against the battle over every roll; a win, a loss, a rebellion that ends without its battle in each of the three ways; the part that goes over; the grievance, the gratitude, its fading and its loss by war; giving back and each refusal of it; the AI's chance at relations below 0, between and above 40, and at war; the guard; a save and a record round trip and the refusal of broken ones.
- **Client:** each line of the panel, with and without a sighting and with recruits planned; each row of the report; the button in both places, gone once used and on the next turn.
- **Smoke:** the existing tests with the numbers the new rolls leave.

## Risks

- **A country that neglects its people loses little,** 0.5 regions of 2.5 rebellions in 100 turns. If a played game shows no pressure at all, `REBELLION_RATE` is the first knob.
- **The largest country stays about as large as today,** 48 regions against 52: this step is no brake on empires.
- **The simulation has no player who conquers,** so it does not tell how rebellions weigh on one.
