# 0033 — Rebellions

## Goal

Let a region leave its holder without a conquest: where the largest nation is a neighbour's and that neighbour has the better reputation, the region may rebel, and its partisans fight the garrison to join their country. Culture then brings a peaceful country regions and not only their people, and a conqueror of ill repute loses the land it cannot win over.

This is the last of the three steps of plan 0031 (its Q1), after culture (plan 0031) and own land by nation (plan 0032).

## Scope

**In:** which regions may rebel and how often; the rising of a rebellion, by the rules of partisans; what the player sees before and as it begins.

**Out:** a region that founds a country of its own or revives a destroyed one, a war or relations moved by a rebellion, an AI that fights a rebellion before it begins with culture or garrisons, the player stirring up a rebellion for coins, a mark on the map.

## Design decisions

- **A region may rebel (Q2)** while its largest nation is not its holder's, that nation's country holds a region next to it and has a better reputation than the holder, and its people are not rising already. At equal reputations none rebels, so a country that starts no war and conquers nothing, at a reputation of 0, never loses a region this way.
- **It rebels by chance (Q3):** as a turn ends, each region that may rebel does with `REBELLION_CHANCE = 0.1`, a number drawn from the game's seed in the order of the map. The rolls come last, from the state the turn leaves, its reputations, nations and holders included, so the panel and the rolls read the same state.
- **A rebellion is a rising (Q1),** the one a capture starts: for `PARTISAN_TURNS` turns, beginning with the next, `PARTISAN_RATE` of the nation's people rise against the garrison, and a win takes the region for their country with the partisans as its garrison. The holder has the turn between the rebellion and its first fight to strengthen the garrison, and the AI's `guard` does so by `uprising`. A rebellion once begun goes on when the reputations change; a region that held out may rebel again. As any rising, it starts no war, moves no relations and costs no reputation.
- **`GameState.taken` holds a rebellion too:** the turn a region's people began to rise in, the one it was taken in or the first of its rebellion. The state keeps its shape and the save its version 19, since every older save still fits; its check now lets in the turn being played. The record stays at 4.
- **`Turn.rebellions`** lists each region that rebelled as the turn ended, the country it rebels for and its holder.
- **What the player sees (Q4).** The panel of any region that may rebel tells so, under its partisans' place: `May rebel to join us: 10% a turn` / `Может восстать за нас: 10 % за ход` for the player's nation, `The Austrians may rebel: 10% a turn` / `Могут восстать австрийцы: 10 % за ход` for another; once it rebels, the partisans' line takes over. The report has a row for each rebellion in a region of the player's or of the player's nation, under the wars declared on the player, with the partisans' torch: `Bavaria` and `The Czechoslovaks have risen to join us` / `чехословаки восстали и хотят к нам`, `Bohemia` and `The Austrians have risen to leave us` / `австрийцы восстали и хотят отделиться`. The region stands beside its holder's flag, and the torch of a rebellion for the player is grey and not the green of a region won: in the owner's game of 370 turns 436 rebellions for the player brought 70 regions, and the row, green as a win, read as a region that had joined. The text stays as it was (the owner's choice). That a rebellion was put down is not told, as the report would grow by more than a row a turn. Nations and not countries are named, since the data has only the nominative. The fights and their outcome are told as those of any partisans.

## Simulation

A copy of the core with the mechanism (the script is not in the repository), on the seeds of plans 0031 and 0032: two sets of 16 (bases 1000 and 5000, step 7919) of 120 turns. "Player" is the scripted defender of eight small countries of plan 0028, 2.9 regions each as the game begins, which attacks no one and spends 20 % or 50 % of its income on culture; its figures are means of 256 games, those it lost included. The world columns come from the same seeds with an idle Iceland.

Q1, the country with the better reputation, the garrison fought at `PARTISAN_RATE`:

| Variant              | Regions that joined the player, at 20 % / 50 % | Its regions at the end | Survived of 256, at 0 % / 20 % / 50 % | Regions that changed country in the world | Countries left of 51 | Largest country |
| -------------------- | ---------------------------------------------- | ---------------------- | ------------------------------------- | ----------------------------------------- | -------------------- | --------------- |
| Now                  | 0 / 0                                          | 4.5 / 5.5              | 229 / 222 / 195                       | 0                                         | 19.8                 | 16 %            |
| A rising, 5 % a turn | 2.3 / 4.3                                      | 6.3 / 9.4              | 233 / 220 / 195                       | 7                                         | 20.6                 | 16 %            |
| Without a fight, 1 % | 3.2 / 5.5                                      | 7.0 / 10.4             | 231 / 220 / 197                       | 12                                        | 20.2                 | 17 %            |
| Without a fight, 5 % | 11.8 / 29.4                                    | 14.1 / 31.5            | 233 / 221 / 196                       | 43                                        | 19.0                 | 18 %            |

Q2, a rising at 5 % a turn and five times `PARTISAN_RATE`:

| The region leaves for        | Rebellions in the world | Regions that changed country | Joined the player, at 20 % / 50 % | Left the player at 0 %, in 256 games |
| ---------------------------- | ----------------------- | ---------------------------- | --------------------------------- | ------------------------------------ |
| Any neighbour                | 79                      | 18                           | 3.5 / 7.0                         | 3                                    |
| One of a better reputation   | 50                      | 13                           | 3.7 / 6.7                         | 0                                    |
| One spending more per person | 26                      | 7                            | 3.6 / 6.8                         | 3                                    |

Of the AI's countries 74 % have a reputation of 0 at turn 10, with 55 % of the regions, 48 % with 21 % at turn 40, 28 % with 11 % at turn 80 and 20 % with 6 % at turn 120: early on many a neighbour's region will not rebel, whatever is spent on culture.

Q3, the country with the better reputation:

| Chance a turn, partisans         | Joined the player, at 20 % / 50 % | Its regions at the end | First region joins, median turn | Rebellions in the world | Of them won |
| -------------------------------- | --------------------------------- | ---------------------- | ------------------------------- | ----------------------- | ----------- |
| 2 %, `PARTISAN_RATE`             | 1.1 / 2.0                         | 5.4 / 7.7              | 76 / 80                         | 25                      | 15 %        |
| 5 %, `PARTISAN_RATE`             | 2.3 / 4.3                         | 6.3 / 9.4              | 73 / 65                         | 57                      | 13 %        |
| 10 %, `PARTISAN_RATE`            | 4.0 / 7.5                         | 7.6 / 12.1             | 65 / 54                         | 97                      | 14 %        |
| 5 %, five times `PARTISAN_RATE`  | 3.7 / 6.7                         | 7.6 / 11.8             | 64 / 52                         | 54                      | 24 %        |
| 10 %, five times `PARTISAN_RATE` | 5.7 / 12.8                        | 9.1 / 17.5             | 51 / 44                         | 90                      | 24 %        |

In every variant the regions go from large countries to small ones: a rising's winner holds 5 to 9 regions on average and its loser 20 to 28. The map stays within the noise.

As built, at 0 % / 20 % / 50 % on culture: 0 / 3.8 / 7.3 regions join the player, who ends with 2.4 / 7.5 / 12.3 and survives in 230 / 221 / 213 games of 256; the world sees 98 rebellions a game, 12 % of them won, and keeps 20.1 countries, the largest with 16 % of the regions: the row of the decision, within the noise.

## Open questions

### Q1: How a region that rebels leaves

By a rising that fights the garrison, or at once and without a fight.

**Decision:** (the owner's) a rising. Rejected: at once (the holder cannot answer, the garrison's fate and the report need rules of their own, and at 5 % a turn culture wins a small country 31 regions without an attack).

### Q2: The more successful neighbour

Any whose nation is the largest, one of a better reputation, or one that spends more on culture per person.

**Decision:** (the owner's) one of a better reputation: it parts the peaceful road from the conqueror's, and the player sees both reputations. Rejected: any (a conqueror at −100 draws regions as a peaceful country does), more culture per person (nothing on the screen tells what others spend, and it jumps with each war the AI starts or ends). Wealth tells nothing: every country taxes a person alike, and only the sanctions of a reputation differ.

### Q3: How often, and how strong

**Decision:** (the owner's) 10 % a turn at the partisans' own rate. Rejected: 5 % (the first region joins two to three years later), five times the partisans at 5 % (the same gain by a second strength of partisans, against which a garrison matters little).

### Q4: What the player sees

Nothing new, a line in the report as a rebellion begins, or that and a line in the panel of a region that may rebel.

**Decision:** (the owner's) both lines: the player waits tens of turns for culture to pay, and must see that a region is ready, or why its neighbour of the same nations is not. Rejected: nothing (a rebellion is learnt of from its first fight), the report alone (the condition stays a riddle).

## Implementation steps

One pull request: checks green, self-review, `/ali-review-pr-duo`, then the owner merges. This plan is committed in it.

### Step 33.1 — Rebellions in the core

- Core: in `partisans.ts`, `REBELLION_CHANCE`, `rebelsFor(state, world, region)`, the country a region may rebel to join, and `rebellions(state, world)`, the rolls with the seed after them; `endTurn` rolls last, marks `taken` and gives `Turn.rebellions`; the save's check of `taken`.
- Replay tool: the rebellions of a turn.
- Done when: the tests below pass, and the simulation on the built core, the player at 0 % included, gives the row of the decision within the noise.

### Step 33.2 — Rebellions in the client

- Client: the panel's line by `rebelsFor`; the report's row for a rebellion in a region of the player's or of its nation; both languages.
- Done when: the tests below pass, CI is green on every platform, and the owner has seen both lines on the web and on a 320 px screen.

## Testing plan

- **Core (unit):** `rebelsFor` with each condition alone missing: the holder's nation the largest, the nation's country not next to the region, an equal reputation and a worse one, a destroyed country, a region already rising; `rebellions` drawing only for regions that may rebel, in the order of the map, and the seed after it; a turn that ends in a rebellion, its first rising in the next turn and the four of them, the region won and held; a rebellion that starts no war and costs no reputation; the AI's guard against one; the save keeping a rebellion of the turn being played and refusing a later turn; the same state giving the same turn.
- **Client (component):** the panel's line for the player's nation and for another, in both languages, none for a region that may not rebel, and the partisans' line in its place once it rebels; the report's two lines in both languages, and none for a rebellion far from the player.
- **Replay (unit):** a turn's rebellions.
- **Smoke, web (Playwright):** the existing tests with the numbers the new rolls leave.

## Risks

- **A slow reward:** at 20 % on culture the first region joins at about turn 65, 16 years in; the owner's games will tell whether that is too late.
- **Culture as the best road:** at 50 % a small country ends with 12 regions and not 5.5, without an attack. It also falls in more games, 213 survived as built against 230 at 0 %, as before rebellions.
- **Figures without a conqueror:** no player of the simulation attacks, so it does not tell how rebellions weigh on one who does.
