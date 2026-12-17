# 0037 — The AI chooses a strategy

## Goal

Make the countries the AI plays choose between the growth of their army and of their culture, in place of the fixed 10 % of plan 0034, and answer a neighbour's culture.

The owner's game of 371 turns as Russia shows the case. A peaceful AI has nothing to spend on: Egypt held 6.5 billion coins at turn 100 on an income of 79 million. A conquering one never digests its land: at war it spends nothing on culture, so Spain held 47 regions at turn 100, 12 of them of its nation, at a reputation of −98 and without an army.

## Scope

**In:** a share of culture that each country the AI plays moves smoothly with its situation and by chance, in place of the fixed 10 %; garrisons as large as the neighbours call for; fewer wars and attacks the more a country spends on culture.

**Out:** characters of the countries, targets chosen by nation, alliances, the AI's spies and forts, stronger rebellions (simulated at two and four times the partisans: little changes).

## Design decisions

- **The army first.** Each region next to a foreign one needs the soldiers that hold against half the garrison of its strongest neighbour, as far as the country knows it, each side at its strength, and no fewer than `AI_GARRISON_SHARE` of its people: `garrisonNeeded`. They are recruited by the chance of plan 0034, the share of them that is missing.
- **A surplus goes to both (Q3).** `surplus` goes from 0 at a treasury of 5 turns of income to 1 at 30. It mans the borders up to twice as strongly, and draws the country to culture.
- **Culture's share has an aim (Q2),** `cultureAim`: `50 % × drawn × spared`, and 0.6 of it at war. `drawn` goes from 0.2 for a country with no reason to 1, by the sum of three reasons: the share of the people it rules who are of other nations, how bad its reputation is, and half its surplus. `spared` is what the army leaves: `means / (means + price)`, where the price is that of the soldiers all its borders lack, and the means are its treasury and 10 turns of income. So a quiet country of one nation aims at 10 %, one that digests its conquests at 50 %, and a bankrupt one at almost nothing until its borders are manned.
- **The share moves, it does not jump,** `aiCulture`: each turn it goes a fifth of the way to its aim and strays by a roll of up to 10 points either way. The state already keeps the share of the last turn, so the shapes of the save and the record stay; games go on by the new rules from the next turn.
- **Culture makes a country calmer (Q1).** Its chance to declare war, and in a war its chance to attack land of another nation, are multiplied by `(1 − share)^1.5`. Land of its own nation it attacks as before.
- **The replay tool** names the share of culture beside a war roll.

## Open questions

### Q1: How a country on the culture course fights a war already begun

Attack foreign land as now; half as often; a fifth as often.

**Decision:** (the owner's, 2026-12-17) half as often. It leaves almost as few empty regions as a fifth, on a livelier map. Rejected: as now (149 empty regions at turn 400), a fifth as often (15 countries at turn 400, the stiff map plan 0034 rejected).

| Turn 400, the mean of 32 worlds                 | Now | As now in a war | **Half as often** | A fifth as often |
| ----------------------------------------------- | --- | --------------- | ----------------- | ---------------- |
| Regions of 277 under 100 soldiers               | 170 | 149             | **120**           | 112              |
| Soldiers, millions                              | 9   | 12              | **15**            | 19               |
| Largest country, regions                        | 91  | 78              | **68**            | 58               |
| Countries left                                  | 8   | 10              | **12**            | 15               |
| Captures in the last 100 turns                  | 480 | 467             | **438**           | 382              |
| The owner's game from turn 100 by a script, 371 | 136 | 79              | **80**            | 79               |

### Q2: How strongly the AI answers a neighbour's culture

Spend 30 % of the income, 50 %, or 80 % and sooner the harder it is pressed, in the course of culture.

**Decision:** (the owner's, 2026-12-17) about 50 %, but not as one of two fixed courses: a formula that balances the army a country needs against its culture, moves the budget softly with the situation, and leaves room for chance. The courses drawn every 20 turns or so, which Q1 was asked with, are dropped, and the formula is calibrated to the map and the answer they gave.

Rejected: a share that grows with the pressure alone, up to 90 % (165 empty regions at turn 400, the army goes unpaid); 80 % (culture brings a small country nothing). The strength of the chance, from none to 20 points, changes nothing in the means of the world.

### Q3: Where a rich country spends its surplus

Save it, share it between the army and culture, or spend it on culture.

**Decision:** (the owner's, 2026-12-17) share it. Rejected: save it (Egypt would hold 9 billion coins at turn 160 of the owner's game), all on culture (15 countries left at turn 400, and the treasuries no smaller), all on the army (164 empty regions).

## Simulation

A copy of the core with the rules (the script is not in the repository), seeds from 1000 and 5000 in steps of 7919: 48 worlds of 400 turns with an idle Iceland, and 48 runs of the owner's game from turn 100 to 371, played on by a careful script with 50 % for culture. "Small" is eight small countries over 120 turns, 128 games, recruiting and forting on their borders and taking by force only land of their own nation, at twice the odds, one war at a time.

| Turn 400                                                | Now             | The two courses of Q1 and Q2 | **As built**        |
| ------------------------------------------------------- | --------------- | ---------------------------- | ------------------- |
| Countries left                                          | 7.6             | 11.9                         | **12.3**            |
| Regions of 277 under 100 soldiers                       | 175             | 125                          | **123**             |
| Soldiers, millions                                      | 8               | 14                           | **14**              |
| Largest country, regions                                | 89              | 69                           | **66**              |
| Mean reputation                                         | −66             | −39                          | **−37**             |
| Regions held by the country of their nation             | 64              | 116                          | **119**             |
| Captures in the last 100 turns                          | 507             | 456                          | **480**             |
| The owner's game at turn 371, regions (114 as played)   | 130             | 79                           | **71**              |
| Regions won back from the owner's nation                | 0               | 7                            | **8**               |
| Small at 0 / 20 / 50 % for culture, regions at turn 120 | 2.3 / 7.8 / 4.5 | 2.1 / 4.1 / 4.1              | **2.5 / 3.2 / 3.2** |

## Implementation steps

One pull request: checks green, self-review, `/ali-review-pr-duo`, then the owner merges. This plan is committed in it.

### Step 37.1 — The formula

- Core: `cultureAim`, `garrisonNeeded`, `surplus` and `uncultured` in `ai.ts`; `aiCulture` by them and the dice; the garrisons of `aiRecruits`, the attacks of `aiOrders` and the chances of `aiDeclarations` by them; `AI_CULTURE_SHARE` dropped.
- Replay tool: the share of culture beside a war roll.
- Done when: the tests below pass, the simulation on the built core gives the last column, and CI is green on every platform.

## Testing plan

- **Core (unit):** the aim of a quiet country, each reason for culture and their sum, the surplus, a war, the soldiers the borders lack, a country with no means; the share's step, its stray at both ends and its floor, no roll for a country without land. Garrisons against the strongest neighbour, with a fort, and twice as strong from a surplus. Attacks on land of another nation by what the share leaves of the chance, on land of its own as before; the chance to declare war.
- **Replay (unit):** the share beside a war roll.
- **Smoke, web (Playwright):** the existing tests under seeds that suit the new rolls.

## Risks

- **The player's culture pays less.** The owner's game ends with 71 regions by the script and not 130, and a small country gains a quarter from culture where it tripled before: the AI mans its borders, mends its reputation and answers. If games show it too hard, `AI_CULTURE_MOST` is the first knob.
- **The borders are manned from the first turn.** A small country next to a large one spends its first treasury on soldiers, so an attack in the first turn takes more than half a garrison more often than before.
- **The late game still empties,** 123 regions of 277 at turn 400.
