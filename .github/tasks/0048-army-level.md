# 0048 — The level of the army

## Goal

A small trained army beats a large untrained one, because it is cheaper to keep: one man is easier to feed than five. Today a soldier is a soldier, the only way to be stronger is to have more of them, and every one costs 10 coins a turn however many there are. From now on a country trains its army as it builds its welfare and its culture, and a large army costs more for each soldier.

The owner asked for the balance to be easy to change without touching the logic, so every number of the army sits in one table, and the battle, the budget, the panel and the AI only call the curves made of it.

This is step 15 of plan 0040, taken before the investments (step 4) by the owner's decision of 2026-12-25.

## Scope

**In:** the table and its curves; the surcharge for a large army; the level, its growth, its dilution by recruits; the strength in battle; what countries know of each other's level; the AI; the treasury card, the army card, the country's and the defence tab, the recruit dialog, the battle report; the save and the record.

**Out:** sending soldiers home; a tab in the statistics; training that differs by region; tuning the rest of the core's constants through a table.

## Design decisions

- **One table, `ARMY`, and pure curves (the owner's requirement).** `army.ts` imports nothing. Whoever needs a price, an upkeep, a strength or an army that some coins keep calls a curve there. Changing a number changes no other line, and no number of the AI has to follow. Measured on a clone: raising the upkeep from 10 to 11 breaks 61 tests today and none with the table and tests that pin their own. Rejected: numbers in the scenario's data, which puts the balance into generated files and the world into the signature of every price; a table for the whole core, which this mechanic does not need.

  | Number             | Value | What it tunes                                             |
  | ------------------ | ----- | --------------------------------------------------------- |
  | `upkeep`           | 10    | coins a turn for a soldier of a tiny army                 |
  | `crowding`         | 25    | how fast a larger army grows dearer; 0 for no surcharge   |
  | `recruitPrice`     | 1,000 | coins for a recruit                                       |
  | `mobilisation`     | 0.01  | the part of a region's people it recruits in a turn       |
  | `trainingStrength` | 4     | what a level of 100 adds to a soldier; 0 for no training  |
  | `trainingCost`     | 10    | coins a turn for each soldier that hold a level of 50     |
  | `trainingPace`     | 0.05  | the part of the way to the level held an army goes a turn |

- **A large army costs more for each soldier (the owner chose the soft form).** The upkeep of `n` soldiers is `n × 10 × (1 + 25 × n / people)`: 12.5, 15 and 17.5 coins for each with 1, 2 and 3 % of the people under arms. It is a price and no wall, it counts the whole country and no single region, and nobody has to move soldiers about to please it. Rejected: twice that, which leaves fewer countries; none, with which the small trained army shows no gain in regions; a flat upkeep of 20, which is as good for the world and harder on poor countries.
- **A level that follows the spending on a soldier.** `CountryState.training` goes a twentieth of the way each turn to `100 × coins / (coins + 10 × soldiers)`. Training is paid for each soldier (the owner's principle), so a small army is cheap to train, in a poor country too. Rejected: paying for each person of the country, as culture does. There a poor country never trains, and for the starting countries one share, 10 %, is always the best: a number to learn once. A level that fades more slowly than it grows was rejected as well, since it rewards training in bursts.
- **A soldier of level 100 is worth five recruits.** The strength is `1 + 4 × level / 100`, one more factor of `attackerStrength` and `defenderStrength`. It counts against rebels and partisans too, so an army has one strength.
- **Recruits come with no training.** They thin the level by their share of the army before the battles of the turn. The force of those already there stays as it was. Soldiers who change country with rebels take the level of the army they join: 1.3 % of the recruits of a game, with no effect on the simulated world.
- **The level is hidden (the owner's choice).** A country knows another's level this turn if its spies see any garrison of it, and learns it from any battle with it. It remembers the last look with its turn, as it does a garrison. In a rebellion the defender's level shows, and the level of the country the rebels want to join does not, since none of its soldiers are there. Rejected: a level for everyone to see, which I had recommended.
- **The AI is careful with an army it does not see.** It takes it for at least as trained as its own, and at least as trained as when it last looked. Its own level alone is not enough: levels rise, old looks flatter, and the attacks on underrated armies cost the world two more countries. Rejected: also the mean of all it has seen, no better; a floor of 40, which stops half the early wars.
- **The AI trains to the cheapest force.** It aims at the share of its budget at which its army gives the most strength for each coin of upkeep and training, and drifts there by chance as it does for welfare. It asks the curves, so it follows any change of the table.
- **The AI hires only whom it can feed.** At war it spends its whole treasury on recruits at the front today, by plan 0008, even if its budget cannot keep them: 83 times in 670,000 turns of countries, once with 3.0 of 8.6 million soldiers deserting the same turn. From now on the front too is held to what the budget and a tenth of the treasury keep. In peace it leaves alone the coins that hold its welfare.
- **Every country starts with none,** and the share for it at 0, as with culture.
- **No tab in the statistics.** The level is hidden, and even a ranking without values would tell who is ahead.
- **A save survives tuning.** Today one with recruits ordered to the full is refused whole once a recruit costs more or a region gives fewer. It then loads with those orders cut to what fits. The army is never checked against the surcharge.
- **Versions.** `SAVE_VERSION` is 28 and `RECORD_VERSION` 10: a game begun before does not load.

## The screen

- **Treasury card:** a slider for training under the one for culture, with the level its share holds. The upkeep says what a soldier costs now.
- **Army card:** the level, what a turn does to it, and what the next soldier costs.
- **Garrison's tab of a region:** the level of the player's army with its change; of another country the level seen now, the last one seen with its turn, or "unknown". On the country's tab, where it stood first, the line made the panel cover the next region on a phone.
- **Defence tab:** training among the factors. Where the level is unknown, the strength reads "from ×1.3": the other factors alone, the least it can be.
- **Recruit dialog:** the level after the recruits have joined.
- **Battle report:** the level of each side beside its soldiers.
- **Both languages.** In Russian the level is "Выучка" and the slider "Обучение".

## Simulation

Scripts on copies of the core, not in the repository. Differences are paired by seed, ± one standard error.

**The same force** as an untrained army that takes 30 % of the taxes and trade, by the curves:

| Country | Coins | Soldiers | Level |
| ------- | ----- | -------- | ----- |
| Poor    | 55 %  | 38 %     | 40    |
| Middle  | 46 %  | 36 %     | 44    |
| Rich    | 41 %  | 35 %     | 46    |

The best share is no constant. With a war 5 to 10 turns away, a middle or rich country does best with 30 to 45 % of what the upkeep leaves of its army's money in training; in a long peace, with 70 to 75 %. A poor one nearly always trains.

**A player on the built rules,** scripted, at turn 200. The peaceful one is Romania, Hungary, Czechoslovakia and Austria in turn, 48 games:

|                                    | Large, untrained | Small, trained | Recruits once attacked | Today, large |
| ---------------------------------- | ---------------- | -------------- | ---------------------- | ------------ |
| Army's part of the taxes and trade | 30 %             | 15 %           | 0, at war 50 %         | 30 %         |
| Soldiers, % of the people          | 3.6              | 1.7            | 2.6                    | 5.1          |
| Force, % of the people             | 3.6              | 4.7            | 2.6                    | 5.1          |
| Regions held                       | 15.4 ± 1.5       | 20.8 ± 2.2     | 21.1 ± 2.0             | 18.6 ± 1.7   |
| Regions lost in the game           | 2.4 ± 0.7        | 2.1 ± 0.6      | 4.5 ± 0.7              | 0.7 ± 0.2    |

Small and trained against large and untrained: 5.3 ± 2.5 regions more. In 24 games of small rich and large poor countries the regions are even (+0.5 ± 1.9), for half the money. Conquerors, 96 games over 16 countries with the same money: 5.9 ± 1.4 regions more when they train.

**The world,** 96 games of 400 turns, as differences from today:

|                               | Today | Twice the surcharge | Level public | Unseen as own alone | **Built**       | Floor of 40 |
| ----------------------------- | ----- | ------------------- | ------------ | ------------------- | --------------- | ----------- |
| Countries left at turn 100    | 36.2  | −1.2 ± 0.4          | −0.6 ± 0.4   | −2.1 ± 0.3          | **−1.0 ± 0.4**  | +5.7 ± 0.4  |
| Countries left at turn 400    | 31.2  | −3.4 ± 0.4          | −2.1 ± 0.5   | −4.1 ± 0.5          | **−1.9 ± 0.5**  | +5.3 ± 0.5  |
| Largest country, regions      | 41.4  | +4.3 ± 1.6          | +2.3 ± 1.5   | +5.4 ± 1.7          | **+0.9 ± 1.5**  | −5.2 ± 1.3  |
| Small rich left, turn 100, %  | 78.4  | −3.2 ± 1.5          | −1.9 ± 1.5   | −6.6 ± 1.6          | **−4.0 ± 1.6**  | +11.5 ± 1.4 |
| Wars, turns 1 to 50           | 34.8  | +1.7 ± 1.0          | −0.1 ± 1.1   | +5.4 ± 0.9          | **+1.3 ± 0.9**  | −17.7 ± 1.1 |
| Wars, turns 201 to 400        | 12.9  | +1.9 ± 1.0          | +1.1 ± 1.0   | +2.3 ± 0.9          | **+1.0 ± 0.9**  | +1.1 ± 0.8  |
| Largest tenth's armies, %     | 4.8   | −1.8 ± 0.2          | −1.5 ± 0.2   | −1.5 ± 0.2          | **−1.4 ± 0.2**  | −0.9 ± 0.2  |
| Median hoard, turns of budget | 75.9  | −21.3 ± 1.4         | −19.1 ± 1.4  | −21.4 ± 1.3         | **−18.2 ± 1.2** | −6.5 ± 1.2  |

The column "Built" was played on the finished core, the others on prototypes. The first two variants are with a public level. The largest tenth's armies are the 90th percentile of the soldiers in % of the people at turn 400. The median level is 39 at turn 200, and a country sees the present level of half its neighbours; at turn 100 it has never seen that of 14 % of them.

## Implementation steps

Two pull requests, each with checks green, self-review and `/ali-review-pr-duo`, then the owner merges.

1. **The table, with no change in the game.** `army.ts` with `upkeep`, `recruitPrice` and `mobilisation` and the curves `armyUpkeep` and `soldiersFor`. `SOLDIER_UPKEEP`, `RECRUIT_PRICE` and `MOBILISATION_RATE` go, and with them the two divisions by the upkeep (`ai.ts`, `turn.ts`). The tests pin their own table: a setup file for the core, a line in `testing.ts` for the client. The save cuts orders that no longer fit.
   - Verify: eight games of 400 turns end as before, state for state; each number of the table changed by a tenth breaks no test.
2. **The surcharge and the level.**
   - Core: the rest of the table and the curves; `shares.ts`, `game.ts`, `new-game.ts`, `budget.ts`, `strength.ts`, `turn.ts`; `training.ts`: the level in the state and the looks at others', beside `intel`; `ai.ts`; `save.ts`, `record.ts`.
   - Client: `country-bar.ts`, `region-panel.ts`, `recruit-dialog.ts`, `turn-report.ts`, both languages. `tools/replay`: the level in the standing.
   - Verify: `crowding` and `trainingStrength` at 0 give the game of step 1, but for the new bound on recruits at the front; 48 games of 400 turns on the finished core repeat the column "Built" within two errors.

Plan 0040 gets its new order in the second one.

## Testing plan

- **Core:** the curves rise, a 0 turns each part off, `soldiersFor` undoes `armyUpkeep`; the pace, the level a spending holds, no army; recruits thin the level before the battle; the strength on both sides and against rebels; the deserters under the surcharge; a level seen by spies, in a battle, remembered, never seen; the AI's guess, its aim, its bound at the front; the save's bounds.
- **Client:** the slider and the level held, the three states of a foreign level, "from ×" in the defence tab, the recruit dialog, the report, both languages.
- **Smoke:** the slider for training moved, the turn ended, the level changed.

## Risks

- **A player who never trains falls behind.** The AI's armies are worth 2.5 times their numbers by turn 200. The slider starts at 0, so the first report of a battle against a trained army has to make the reason plain.
- **Two fewer countries at turn 400** than today, more of them small and rich or large and poor.
- **Recruiting only once attacked holds as many regions as a small trained army,** though it loses twice as many on the way. Watch it in the next played game.
- **Scripts are no players.** The scripted conqueror is a modest one. The table is there so that the sizes can follow the games the owner plays.
