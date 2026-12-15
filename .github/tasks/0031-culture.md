# 0031 — Culture

## Goal

Give a country a peaceful way to reach beyond its borders: a share of its income spent on culture each turn spreads its nation in its own regions and in its neighbours' border regions. A region's people are a mix of nations, and partisans rise from the largest of them, so a region whose largest nation is the conqueror's raises none.

This is the first of three steps (Q1), after the balance steps of plans 0026 to 0029: culture here; a region's largest nation as its "own land" for the defender's strength and the conquest's reputation next; a region that rebels to join a more successful neighbour later. The idea is the owner's, after Civilization IV's culture and city nationality.

## Scope

**In:** nations in every region and their culture points; the player's and the AI's spending on culture; the spread of culture each turn; partisans by the largest nation; the names of the nations; what the player sees in the treasury card, the region panel and the turn report.

**Out:** own land by nation for the defender's strength and the conquest's reputation (step 2, with its threshold, Q5), a region that rebels to join a neighbour (step 3), nations from census data (Q2), a map mode by nation (Q9), an AI that answers a neighbour's culture, AI characters (Q6), decay of culture (Q4).

## Design decisions

- **A nation per country, culture points per region.** Every country has a nation, named in the plural as a people: `Estonians` / `эстонцы`, one form per language (Q9). `GameState` keeps for each region the culture points of each nation present there; a nation's share of the region's people is its share of the points. A region begins with `NATION_START_POINTS = 4` points of its first owner's nation and no other (Q2, Q7). Points never decay (Q4).
- **Culture is a share of income.** Each country spends a whole percent of its income on culture as a turn ends, taken after the spies from an income above 0, as the spies are: `income × share / 100`, the taxes less the sanctions, the upkeep and the spies (Q8). The player sets the share with a slider on the treasury card, from 0 to 100 %; the AI spends `AI_CULTURE_SHARE = 10` % while it is at war with no one, and nothing at war (Q6). Coins spent on culture leave the treasury like the spies' pay.
- **Culture spreads per person (Q3).** As a turn ends, after the budgets, each country adds the coins it spent on culture divided by its people, its people as the battles and the deserters left them, to its nation's points in each region it holds and in each region next to one of them that another country holds, the borders its spies watch. Two countries that spend the same share press equally, whatever their size; a country spending 10 % adds about 0.1 points a turn. A conquest moves no points: the region is mixed by the culture of its holder and its neighbours from the next turn on.
- **The largest nation is the one with the most points,** the first by country id among equals; its share need not pass a half (Q5). `Turn` lists each region whose largest nation the turn's culture changed, with the nation before and after.
- **Partisans rise from the largest nation.** For 4 turns after any capture, the first owner's taking back included, a region whose largest nation is not its holder's raises `PARTISAN_RATE` of that nation's people a turn, rounded down: the region's people times the nation's share. They fight for the nation's country, which takes the region when they win, and rise only while that country holds a region (the owner's amendment to Q1). A capture always starts the 4 turns, so `taken` keeps every capture for them, not only one of occupied land; a region whose largest nation is its holder's raises none. The defender's own land (plan 0028) and the conquest's reputation (plan 0025) still follow the first owner until step 2.
- **The names of the nations are data.** `tools/map-pipeline/maps/europe/countries.ts` gains the nation's names beside the country's, the pipeline writes them to the scenario as `nation`, `loadWorld` checks them, and `Country` carries them. The owner chose three of them: `англичане`, `голландцы`, `саудиты`.
- **What the player sees (Q9).** The treasury card has a line for culture under the spies: its coins, the share as a note, and a slider of whole percents. The region panel of any region, foreign ones included, as people are seen by all, has a line of its nations: the three largest with their shares and the rest as one, `Nations: Estonians 62 % · Russians 38 %` / `Нации: эстонцы 62 % · русские 38 %`. The turn report has a line for each region of the player's or next to one whose largest nation changed: `Pskov: the Estonians are now the most numerous` / `Псковская область: эстонцы теперь самые многочисленные`, with a culture icon from game-icons.net. A region the player's partisans win that was not the player's as the turn or the game began heads its group as joined, `Partisans won Bavaria for us` / `Партизаны присоединили регион Бавария`, and only the player's own land as returned (a review of the pull request, the owner's choice). Rejected: a map mode by nation (a renderer mode and a legend; nation colours are country colours, easy to take for the holder), nations named by their country (`Эстония 62 %`; the owner wants peoples).
- **The save's version rises to 19 and the record's to 4;** older saves are dropped and older records refused, as the project does. The save checks the points (every region, nations of the world, finite, at least one above 0) and the share (a whole percent); a record's turn carries the player's share, and its replay sets it.

## Simulation

A copy of the core with the mechanism (the script is not in the repository): two sets of 16 seeds (bases 1000 and 5000, step 7919) of 120 turns. The world columns come from an idle Iceland played to turn 120; "small country" is a passive player (no orders, no recruits) of Kazakhstan, Estonia, Latvia, Lithuania, Georgia, Armenia, Bulgaria or Albania that spends a share of its income on culture, its gains counted at turn 120 over the games it survives (15 to 29 of 256, so noisy); "scripted" is the scripted defender of plan 0028, spending the same share. The largest five countries by people are Russia, Turkey, Germany, Egypt and the United Kingdom.

Q3, the AI spending 10 % every turn, 4 start points:

| Variant                      | Regions whose largest nation changed | Changed without a conquest | Changes won by the largest five | Countries left of 51 | Largest country | Partisans |
| ---------------------------- | ------------------------------------ | -------------------------- | ------------------------------- | -------------------- | --------------- | --------- |
| Now                          | 0 %                                  | 0 %                        | —                               | 21.1                 | 15 %            | 5.1 M     |
| The AI spends, culture inert | 0 %                                  | 0 %                        | —                               | 22.2                 | 15 %            | 5.3 M     |
| Culture in coins             | 35 %                                 | 5 %                        | 54 %                            | 20.4                 | 16 %            | 4.0 M     |
| Culture per person           | 12 %                                 | 0.4 %                      | 12 %                            | 19.8                 | 18 %            | 3.6 M     |

| A small country spends | In coins: neighbours' regions of its nation | In coins: own regions of another | Per person: neighbours' regions of its nation | Per person: own regions of another | Scripted survived of 256 (coins / per person) |
| ---------------------- | ------------------------------------------- | -------------------------------- | --------------------------------------------- | ---------------------------------- | --------------------------------------------- |
| 0 %                    | 0                                           | 1.5                              | 0.1                                           | 0.5                                | 237 / 232                                     |
| 20 %                   | 0.05                                        | 1.1                              | 4.8                                           | 0                                  | 232 / 223                                     |
| 50 %                   | 1.8                                         | 0.6                              | 8.8                                           | 0                                  | 207 / 207                                     |

The gains of this table also count a region of the player's own taken from it and still of its nation, at most 0.3 a country by the 0 % rows; the tables below count only land the player never held.

Q6, per person, 4 start points:

| The AI spends 10 % | Regions whose largest nation changed | Without a conquest | Countries left | Largest country | Partisans | Soldiers at turn 120 | The AI's culture a game | Small country at 20 %: neighbours' regions of its nation |
| ------------------ | ------------------------------------ | ------------------ | -------------- | --------------- | --------- | -------------------- | ----------------------- | -------------------------------------------------------- |
| Every turn         | 12 %                                 | 0.4 %              | 19.8           | 18 %            | 3.6 M     | 4.3 M                | 6.4 billion             | 4.8                                                      |
| At peace only      | 8.7 %                                | 0.9 %              | 20.4           | 16 %            | 3.9 M     | 4.8 M                | 3.2 billion             | 3.5                                                      |

Q7, per person, the AI at 10 % at peace only:

| Start points | A small country's first neighbour region of its nation, at 20 % / 50 % | Neighbours' regions of its nation at turn 120, at 20 % / 50 % | Regions whose largest nation changed | Without a conquest | Countries left | Partisans |
| ------------ | ---------------------------------------------------------------------- | ------------------------------------------------------------- | ------------------------------------ | ------------------ | -------------- | --------- |
| 2            | turn 13 / turn 5                                                       | 8.6 / 11.7                                                    | 21 %                                 | 1.9 %              | 20.2           | 3.8 M     |
| 4            | turn 25 / turn 10                                                      | 3.2 / 10.7                                                    | 9 %                                  | 0.9 %              | 20.4           | 3.9 M     |
| 8            | turn 46 / turn 19                                                      | 3.7 / 6.1                                                     | 1.5 %                                | 0.2 %              | 21.4           | 4.1 M     |

As built, the same seeds give the figures of the decision row of Q7 to the last digit: 229 and 23 games of 256 survived by the scripted and the passive player, 160 declarations, 20.4 countries left, the largest country at 16 %, 8.7 % of the regions with a new largest nation, 0.9 % without a conquest, and 3.9 M partisans; a small country spending 20 % takes its first neighbour region at turn 25 and holds 3.2 of them at turn 120, at 50 % at turn 10 and 10.7.

Culture moves the map within the noise and leaves a small country's survival as it was; a scripted defender spending 50 % on culture survives in 196 to 208 games of 256 against 229 at 0 %. It cuts partisans by about a quarter, since border regions mix in peacetime, and most regions that change their largest nation do so after a conquest, as the conqueror's culture fills them.

## Open questions

### Q1: How to split the mechanism into steps

Three steps (culture; own land by nation; a region rebelling to a neighbour), two (the first two together), or own land and assimilation first with the budget after.

**Decision:** (the owner's) three steps, with an amendment: partisans rise from the largest nation of a region whenever it is not the conqueror's, and fight for that nation's country, not for the first owner. Rejected: two steps (one large pull request, and the map's shift could not be laid to either part), assimilation without a budget first (a rule the player cannot act on).

### Q2: The nations of a region at the start

Every region all of its first owner's nation, or nations from census data.

**Decision:** (the owner's) all of its first owner's nation. Census data may come later as a table of the map pipeline. Rejected for now: census data (277 regions from several censuses, disputed figures, partisans tied to real conflicts from turn 1, and the mechanism's own effect mixed with the minorities').

### Q3: Culture by coins or by person

**Decision:** (the owner's) by person: the coins a country spends on culture divided by its people. Rejected: coins (the largest five win 54 % of the changes, 5 % of the regions change without a conquest, and a small country that spends nothing loses 1.5 of its regions to a neighbour's nation; the lesson of plan 0025, a rule that feeds the strong). A square root of the people between the two was not simulated: by its arithmetic a small country loses as with coins.

### Q4: Whether culture decays

**Decision:** (Claude's, by the owner's word "accumulating") no decay, as in Civilization IV.

### Q5: The largest nation

**Decision:** (Claude's) the nation with the most points, whatever its share, so that every region has one. Whether own land in step 2 asks for more than a half is for that step's plan.

### Q6: When the AI spends on culture

10 % of its income every turn, or only while it is at war with no one.

**Decision:** (the owner's, "for now") only at peace: culture becomes a peacetime investment, a war has a cultural price, and the AI fights with its whole income. The owner plans AI characters later, which will vary a country's tactics. Not simulated: an AI that raises its share when a neighbour's nation gains in its regions; it may come from the analysis of played games.

### Q7: The pace of culture

**Decision:** (the owner's) 4 start points: a small country spending 20 % takes its first neighbour region's largest nation in about 6 years, at 50 % in about 2.5 years. Rejected: 2 (21 % of the regions change, half the budget turns a region in a year), 8 (1.5 % change, 20 % takes 11.5 years).

### Q8: How the player sets the spending

**Decision:** (Claude's) a share of income in whole percents, since a share alone sets the spread per person and the AI spends a share; a sum of coins, as the spies have, would need resetting with every change of income. The spies take coins because a border compares two sums.

### Q9: What the player sees

The panel and the slider only; those and a line in the turn report; those and a map mode by nation.

**Decision:** (the owner's) the panel, the slider and the report's line, with the nations named as peoples, not by their country.

## Implementation steps

One pull request: checks green, self-review, `/ali-review-pr-duo`, then the owner merges. This plan is committed in it.

### Step 31.1 — The names of the nations

- Pipeline: the nation's names in `countries.ts`, written to the scenario as `nation`; the data regenerated.
- Core: `Country.nation`, read and checked by `loadWorld`.
- Done when: `loadWorld` refuses a country without a nation, and the scenario has one for each of the 51 countries.

### Step 31.2 — Culture in the core

- Core: `GameState.nations` and `CountryState.culture`; `newGame` with the start points; `setCulture`; `aiCulture`; the spending in `endTurn`'s budgets and the spread after them; `Turn.shifts`; `largestNation` and `nationShares`; `uprising` by the largest nation; `taken` for every capture; the save and the record, their versions raised; the replay of the share.
- Replay tool: the share among a turn's input, and each change of a region's largest nation.
- Done when: the tests below pass, and the simulation on the built core gives the figures of the decisions within the noise.

### Step 31.3 — Culture in the client

- Client: the treasury card's line and slider; the panel's line of nations; the report's line for each change near the player, its icon and its author in `icons.ts`; both languages.
- Done when: the tests below pass, CI is green on every platform, and the owner has seen the slider, the panel and a report line on the web and on a 320 px screen.

## Testing plan

- **Core (unit):** the start points; the spread per person into own and border regions, none to a region beyond the border, none from a share of 0 or an income of 0; the spending taken after the spies and leaving the treasury; the AI's share at peace and at war; `largestNation` with a tie; `Turn.shifts`; partisans from the largest nation's share, for its country, none when it is the holder's, none for a destroyed country, after the first owner's taking back of a region of another nation; the save's and the record's new fields and their checks; `loadWorld` and the nation.
- **Client (component):** the culture line and its slider in both languages; the nations line with one, two and four nations; the report's line for a region of the player's, one next to it, and none for a far one.
- **Smoke, web (Playwright):** the existing tests with the numbers this plan leaves.

## Risks

- **Conquest a little cheaper:** border regions mix in peacetime, so a capture raises about a quarter fewer partisans.
- **A slow lever:** at 20 % a first region takes about 6 years; the owner's games will tell whether 4 points is right.
- **A longer save:** a map of points for 277 regions, a few nations each.
