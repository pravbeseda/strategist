# 0029 — Partisans and uprisings

## Goal

Make a fresh conquest cost soldiers to hold: for 4 turns after a region is taken from the country that held it as the game began, a share of its people attacks the garrison each turn, and a garrison they beat hands the region back to that country, the partisans its new garrison. Liberation, dropped from plan 0028, returns here as the people's own doing.

This is the fourth of five balance steps for small countries (plans 0026 to 0028 came first); experience follows.

## Scope

**In:** who rises, how many and when; the region handed back; the AI keeping what it took; what the player sees; the sanctions at the worst reputation, which a country without soldiers can overdraw (below).

**Out:** a destroyed country coming back (Q3), a mark of partisans on the map (Q4), the integration of conquered land beyond the 4 turns, partisans helped or armed by their country, experience, war weariness and every other factor.

## Design decisions

- **Occupied land is land its holder did not hold as the game began,** as `world.ownership` gives it, the same test as a defender's own land (plan 0028) and a conquest's reputation (plan 0025). Its partisans fight for the country that held it then, and only while that country holds a region (Q3).
- **Partisans rise for 4 turns from a capture (Q1),** as the battles of each turn end and before the budgets, so they face the garrison the orders left: at the end of the turn the region is taken and of the three after it. The risings of a turn are as one: each reads the map as the battles left it, so a country that loses its last region to one rising still raises its partisans in another, whatever the order of the map. A region taken again, by its holder's enemy, starts its 4 turns anew; a region taken back by its first owner, by its army or its partisans, has none. `GameState` keeps the turn each occupied region was taken while its 4 turns last, the only new stored value; the save's version rises and older saves are dropped, as the project does.
- **Partisans are the people, not an army.** Each turn 0.1 % of the region's people rise (Q2), rounded down, as the recruits of the turn left them. They leave the people, fight at a strength of 1, and the garrison at its `defenderStrength`: its fort and its holder's reputation, never its own land. The battle's rule is that of `endTurn`: partisans above what the garrison is worth take the region with what is left of them, rounded up, as its garrison; fewer fall, taking the defenders they are worth, rounded down. A region taken from its garrison loses its fort, one taken empty keeps it.
- **A rising is a battle for its region and for no one else.** `Turn` lists the risings apart from the battles, each a `Battle` of the region's first owner, its partisans the attackers, against its holder. It starts no war, costs no reputation, spoils no relations and leaves every war's calm as it was: the people rise, not their country. Its sightings are a battle's: both sides see the garrison it left, and a region the partisans take loses every other country's sighting. A country that loses its last region to its partisans is destroyed, the player's too.
- **The AI keeps what it takes, as the player must:** in each of its regions in their 4 turns it keeps the soldiers its partisans of the turn are worth at the garrison's strength, rounded up, sending only what is above that; and every country the AI plays, at war or at peace, first recruits there the soldiers that guard lacks, as its treasury pays, in map order, then spends the rest on its front as now. Without that, the AI moves its garrisons to the front and an occupied region behind it falls to the first partisans.
- **A bug fixed on the way:** `budget` takes the sanctions as `taxes × |reputation| / 100`, which at −100 can come out above the taxes by a float's last digit; a country with no soldiers then ends the turn below 0, `desert` divides by its 0 soldiers, and its every region gets `NaN` soldiers and people, a garrison no attacker can take (seed 1000 with an idle Iceland: Spain at turn 96, 51 regions). The sanctions become `taxes × (|reputation| / 100)`, never above the taxes.

## Simulation

Eight small countries — Kazakhstan, Estonia, Latvia, Lithuania, Georgia, Armenia, Bulgaria, Albania — each played two sets of 16 seeds (bases 1000 and 5000, step 7919) of 120 turns, by the scripted and the passive player of plan 0028; the world columns come from the same seeds with an idle Iceland, played to turn 120. Every row, the first included, has the sanctions fixed. "Every turn" partisans rise each turn whether they win or not; an "uprising" happens only on a turn they win. "Guard" is the AI rule above. The first table weighs the shape of Q1, the second the share of Q2 and the revival of Q3 in the shape chosen. The script is not in the repository.

| Variant                                 | Scripted player survived of 256 | Passive player survived of 256 | Declarations | Countries left of 51 | Largest country | Regions held by their first owner |
| --------------------------------------- | ------------------------------- | ------------------------------ | ------------ | -------------------- | --------------- | --------------------------------- |
| Now                                     | 229                             | 34                             | 157          | 19.1                 | 18 %            | 19 %                              |
| Every turn 0.1 % of the people          | 234                             | 32                             | 172          | 22.2                 | 15 %            | 40 %                              |
| Every turn 0.1 %, guard                 | 229                             | 26                             | 171          | 21.5                 | 15 %            | 33 %                              |
| Every turn 0.2 %                        | 228                             | 44                             | 176          | 24.9                 | 14 %            | 54 %                              |
| Uprising 0.1 %                          | 234                             | 29                             | 169          | 19.9                 | 15 %            | 32 %                              |
| Uprising 0.05 %, guard                  | 225                             | 21                             | 157          | 19.1                 | 17 %            | 26 %                              |
| Uprising 0.1 %, guard                   | 234                             | 28                             | 158          | 20.1                 | 16 %            | 28 %                              |
| Uprising 0.2 %, guard                   | 228                             | 27                             | 166          | 21.5                 | 16 %            | 32 %                              |
| Uprising 0.5 %                          | 229                             | 52                             | 191          | 27.1                 | 13 %            | 58 %                              |
| Uprising 0.1 %, guard, revival in 8     | 232                             | 31                             | 181          | 25.8                 | 14 %            | 40 %                              |
| Uprising 0.1 %, guard, revival in 20    | 238                             | 38                             | 199          | 30.6                 | 13 %            | 43 %                              |
| Uprising 0.1 %, guard, revival any time | 252                             | 103                            | 223          | 38.0                 | 12 %            | 50 %                              |
| Uprising 0.1 %, revival any time        | 256                             | 168                            | 281          | 45.8                 | 8 %             | 67 %                              |

With the 4 turns of Q1, every row with the AI's guard; the share is of a region's people each of the 4 turns:

| Variant                 | Scripted player survived of 256 | Passive player survived of 256 | Declarations | Countries left of 51 | Largest country | Regions held by their first owner | People at turn 120 |
| ----------------------- | ------------------------------- | ------------------------------ | ------------ | -------------------- | --------------- | --------------------------------- | ------------------ |
| Now                     | 229                             | 34                             | 157          | 19.1                 | 18 %            | 19 %                              | 1,173 million      |
| 0.1 %                   | 235                             | 25                             | 164          | 20.3                 | 16 %            | 28 %                              | 1,166 million      |
| 0.25 %                  | 237                             | 36                             | 180          | 24.7                 | 14 %            | 37 %                              | 1,154 million      |
| 0.5 %                   | 240                             | 35                             | 186          | 31.1                 | 12 %            | 57 %                              | 1,146 million      |
| 0.5 %, the AI unguarded | 234                             | 42                             | 187          | 31.4                 | 11 %            | 63 %                              | 1,147 million      |
| 1 %                     | 236                             | 63                             | 198          | 35.8                 | 9 %             | 73 %                              | 1,135 million      |
| 2 %                     | 231                             | 92                             | 219          | 40.0                 | 9 %             | 84 %                              | 1,123 million      |
| 0.1 %, revival          | 249                             | 119                            | 222          | 38.0                 | 13 %            | 45 %                              | 1,155 million      |
| 0.25 %, revival         | 256                             | 150                            | 230          | 41.1                 | 11 %            | 54 %                              | 1,144 million      |

A region of the median 2.8 million people raises 2,767 partisans a turn at 0.1 %; a garrison at a strength of 1.5, no fort and a clean reputation, loses 1,844 of them a turn, 7,400 over the 4 turns, two thirds of the median garrison of 11,069.

"Revival" lets a destroyed country's partisans rise and bring it back, within 8 or 20 turns of its fall or at any time; without it, only a country still holding a region gets land back. In a row with revival a player survives by holding a region at turn 120, back after a fall the game now ends at. In a game of the world, every turn at 0.1 % raises 11 million partisans, who take 8 million soldiers with them; an uprising at 0.2 % raises 5 million, who stay as garrisons, and 2 million soldiers fall; the 4 turns at 0.1 % raise 5 million and cost 4 million soldiers. The first count of these, sent to the owner with Q1, was about ten times too high: it added the games of the small countries to those of the world.

As built, the same seeds give 232 games of 256 survived by the scripted player and 30 by the passive one, 169 declarations, 21.4 countries left and the largest country at 15 % of the regions, 29 % of them held by their first owner: the row of the decision, within the noise.

## Open questions

### Q1: Every turn, or only an uprising that wins

Partisans of every occupied region attack its garrison each turn, bleeding it when they lose; or they rise only on a turn they outnumber it, and an occupier with enough soldiers there sees none.

**Decision:** (the owner's) every turn, but only for 4 turns after the region is taken: the turn it is taken and the three after it, each capture of occupied land starting the 4 turns anew. Holding a fresh conquest costs soldiers each turn, and an old one costs nothing. Rejected: an uprising only when it wins (a threshold the occupier meets once and forgets), every turn without an end (11 million partisans and 8 million soldiers lost in a game, 1 % of the people at turn 120).

### Q2: The share of the people that rises

0.1 %, 0.25 % or 0.5 % of an occupied region's people each of the 4 turns; the most a region recruits in a turn is 1 %.

**Decision:** (the owner's) 0.1 % of the people each of the 4 turns. A fresh conquest of a median region costs about two thirds of a median garrison to hold, the player's too, and the map stays where steps 2 and 3 left it: 20.3 countries left against 19.1, the largest country at 16 % against 18 %. Rejected: 0.25 % (24.7 countries, past the stiff map rejected in plans 0027 and 0028), 0.5 % (31.1 countries, conquest all but pointless). None of them changes a small country's survival: that is the work of Q3 and of step 5.

### Q3: May a destroyed country come back

Never, within some turns of its fall, or at any time.

**Decision:** (the owner's) never: partisans rise only for a country that still holds a region, and a country destroyed stays destroyed. Revival, even bounded by the 4 turns of Q1, leaves 38.0 countries against 20.3 and 222 declarations against 164, far past the stiff map rejected in plans 0027 and 0028, and a player who fell would play on through the partisans' turns, which the end of the game does not allow. Rejected: revival within the 4 turns. A small country's survival is left to step 5 and the ideas after it.

### Q4: What the player sees

The partisans of a region and the garrison that holds it in the panel, the uprisings in the turn report and in the battle bar.

**Decision:** (the owner's) the panel and the report. The region panel of any occupied region in its 4 turns, whoever holds it, since people are seen by all: `Partisans: 2,767 a turn · turns left: 3` / `Партизаны: 2 767 за ход · ходов осталось: 3`, the turns counting the risings still to come, this turn's among them, and written after a label, as `Turns to peace: 3` is, so that Russian needs no plural. The turn report shows each rising against the player's garrison as a battle in its region's group, the partisans' side with their country's flag and a partisans' icon, and the region held or lost; a region of the player's taken back by its partisans heads its group as returned: `Partisans returned Brittany` / `Партизаны вернули регион Бретань`. Risings between other countries stay out of the report, and so does one of the player's partisans that fails. The icon is game-icons.net's `torch` by Delapouite, which the owner chose from ten candidates: at the 12 px of a bar it keeps its shape beside the fort's tower and the army's shield. Rejected: a mark on the map's army marker (a renderer change, and little room on a 320 px screen, while conquests are few), the report only when a region changes hands (a garrison that melts with nothing on the screen to explain it, rejected in plan 0028).

## Implementation steps

One pull request: checks green, self-review, `/ali-review-pr-duo`, then the owner merges. This plan is committed in it.

### Step 29.1 — Sanctions never above the taxes

- Core: `budget` takes the sanctions as `taxes × (|reputation| / REPUTATION_LIMIT)`.
- Done when: a test at −100 over the taxes of the seed above gives an income of exactly 0, and a turn of a country with no soldiers at −100 leaves its soldiers and people whole numbers.

### Step 29.2 — Partisans

- Core: `PARTISAN_RATE = 0.001` and `PARTISAN_TURNS = 4`; `GameState` gains the turn each occupied region was taken, set by a capture of occupied land, dropped by a capture of own land and after the 4 turns, read and checked by the save, its version raised; `uprising(state, world, region)` gives the partisans a region raises this turn and the turns left; `endTurn` runs the risings after the battles, before the destroyed countries are counted, and returns them in `Turn.risings`; `aiOrders` keeps the guard, `aiRecruits` recruits it first for every country the AI plays.
- Client: the panel's partisans line; the risings in the report, their bar and the returned head; the icon and its author in `icons.ts`; both languages.
- Replay tool: each rising, after the battles.
- Smoke: the numbers of the war tests as the partisans of a captured region leave them.
- Done when: the tests below pass, CI is green on every platform, and the owner has seen the partisans line and a rising in the report on the web and on a 320 px screen.

## Testing plan

- **Core (unit):** the sanctions at −100; `partisans` in occupied land in its 4 turns, none in own land, none after them, none for a destroyed first owner; a rising won and lost, its counts whole, the fort kept when the region was empty and lost when it was not, the people less the partisans; a capture starting the 4 turns anew and a capture of own land ending them; no war, reputation or relations moved by a rising, sightings as a battle's; a country destroyed by its partisans; the AI's guard in its orders and its recruits; the save's new field and its checks.
- **Client (component):** the partisans line in both languages, and none on own land or after the 4 turns; a rising in the report held and lost, its bar with the partisans' side, the returned head.
- **Smoke, web (Playwright):** the existing war tests with the numbers this plan leaves, on desktop and phone.

## Risks

- **Conquest dearer for the player:** a fresh conquest of a median region costs about two thirds of a median garrison over 4 turns, more for a conqueror with a bad reputation.
- **A longer report:** a conqueror sees a rising for each fresh conquest each turn, four in a row for each.
- **The AI's treasury at peace:** every country now recruits its guard at peace too, spending coins it kept for war.
