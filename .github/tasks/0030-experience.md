# 0030 — Experience

## Goal

Make a soldier's strength depend on its experience, the one stored quality of an army (plan 0027): a country raises it with a training budget and with battles won, and its recruits dilute it.

This is the fifth of five balance steps for small countries (plans 0026 to 0029 came first). Plan 0029 left a small country's survival to this step and to the ideas after it.

**Postponed** (the owner's, 2026-12-13): the simulation below found no gain for small countries, so experience waits for the supply limit (Q1). Nothing of it is built; this plan keeps what was found.

## Scope

**In:** where experience is kept, its factor of strength, training and its price, battles, recruits, the AI's training, what the player sees and sets.

**Out:** equipment and technology, generals, the decay of experience at peace, every other factor.

## Simulation

Eight small countries — Kazakhstan, Estonia, Latvia, Lithuania, Georgia, Armenia, Bulgaria, Albania — each played two sets of 16 seeds (bases 1000 and 5000, step 7919) of 120 turns, by the scripted and the passive player of plan 0028; the world columns come from the same seeds with an idle Iceland, played to turn 120. The script is not in the repository.

The prototype keeps experience from 0 to 100 for each country. A soldier's strength, attacking or defending, is multiplied by `1 + 0.5 × experience / 100`, up to ×1.5. Training spends a share of the income left after the spies: each 10 coins for a soldier give it a point, fewer as it nears 100 (`100 − (100 − e) × exp(−points / 100)`). The surviving winners of a battle or a rising gain 10 points, spread over the country's whole army. Recruits dilute the experience by their share of the army. The AI trains with 20 % of its income, at war and at peace; so does the scripted player, while the passive player spends nothing. Each row changes one of these.

| Variant                                  | Scripted player survived of 256 | Passive player survived of 256 | Declarations | Countries left of 51 | Largest country | Experience at turn 120: world, largest country, scripted player |
| ---------------------------------------- | ------------------------------- | ------------------------------ | ------------ | -------------------- | --------------- | --------------------------------------------------------------- |
| Now, no experience                       | 232                             | 29                             | 169          | 21.1                 | 15 %            | —                                                               |
| The prototype                            | 228                             | 23                             | 166          | 20.7                 | 15 %            | 34, 26, 18                                                      |
| Up to ×1.25                              | 224                             | 32                             | 161          | 21.4                 | 15 %            | 36, 28, 17                                                      |
| Up to ×2                                 | 224                             | 18                             | 162          | 20.7                 | 15 %            | 35, 25, 18                                                      |
| 5 coins a point                          | 223                             | 29                             | 164          | 21.5                 | 16 %            | 47, 36, 29                                                      |
| 20 coins a point                         | 231                             | 37                             | 164          | 20.4                 | 15 %            | 27, 21, 9                                                       |
| The AI trains with 10 % of its income    | 221                             | 24                             | 166          | 21.1                 | 16 %            | 25, 21, 18                                                      |
| The AI trains with 40 %                  | 216                             | 36                             | 158          | 21.4                 | 15 %            | 49, 48, 17                                                      |
| The AI trains at peace only              | 227                             | 26                             | 160          | 22.0                 | 16 %            | 28, 13, 18                                                      |
| No experience from battles               | 226                             | 29                             | 169          | 21.1                 | 14 %            | 25, 19, 18                                                      |
| 25 points from a battle                  | 221                             | 26                             | 166          | 22.2                 | 15 %            | 44, 37, 18                                                      |
| Recruits do not dilute                   | 226                             | 23                             | 164          | 20.4                 | 17 %            | 98, 84, 50                                                      |
| Experience of each garrison, not country | 223                             | 23                             | 160          | 21.6                 | 15 %            | 35, 32, 18                                                      |

The second table keeps the prototype's world and changes the player's own policy. "Recruits all" is the scripted player above, who spends its whole treasury on recruits at its border every turn; "recruits by need" recruits only what holds its border against half the garrison it estimates for a neighbour and trains with a share of its treasury.

| The player                                         | Survived of 256 | Its experience at turn 120 |
| -------------------------------------------------- | --------------- | -------------------------- |
| Recruits all, no experience in the game (now)      | 232             | —                          |
| Recruits all, no training                          | 229             | 0                          |
| Recruits all, 20 % of the income on training       | 228             | 18                         |
| Recruits all, 50 % of the income on training       | 219             | 45                         |
| Recruits all, 50 %, 5 coins a point                | 212             | 59                         |
| Recruits by need, no experience in the game        | 106             | —                          |
| Recruits by need, 20 % of the treasury             | 147             | 86                         |
| Recruits by need, 20 %, 5 coins a point            | 148             | 84                         |
| Recruits by need, 50 %, up to ×2                   | 164             | 90                         |
| Passive, no training                               | 23              | —                          |
| Passive, 20 % of the income on training (the AI's) | 43              | 33                         |

One set of 128 games moves a row of survival by up to seven games, so each row pools both sets.

What the tables show:

- **Experience changes neither the map nor a small country's survival,** in any form or size tried: 20.4 to 22.2 countries left against 21.1, the largest country at 14 to 17 % against 15 %, the scripted player within the noise of 232.
- **Training pays less than recruiting.** Taking a soldier from 0 to 50 points, ×1.25, costs 690 coins at 10 coins a point: 2,760 coins for the strength of one soldier, against a recruit's 1,000. A soldier costs 10 coins a turn to keep, while a country has some 250 people paying a coin each for every soldier it has: upkeep takes 4 % of the taxes, so the best scripted player recruits rather than trains. Training does lift a player who recruits little (106 → 147), but it stops near the cap and never reaches the player who recruits all.
- **A player who does not train falls behind:** the passive player survives 23 times against 29 today, and 43 times if it trains as the AI does.
- **Where experience is kept changes nothing measurable:** each country or each garrison, 228 against 223 and 20.7 against 21.6 countries.

## Open questions

### Q1: Build experience now, or after the supply limit

Experience does nothing for a small country's survival, and training is a choice the best player passes over while a soldier costs little to keep. A supply limit, an idea after this step, caps the soldiers a region holds; there more strength could come only from quality, which would make training a real choice. That is a reasoning, not a simulated result.

1. **After the supply limit:** keep the findings in this plan, take the next step from the list (threat warning, defensive levy, supply limit, war weariness), and come back to experience once soldiers are dear.
2. **Now, in its simplest form:** one experience for each country, up to ×1.5, 10 coins a point, the AI training with 20 % of its income and the player with the same share unless they change it; the map stays as it is and the passive player gains (43 against 29), while training stays the weaker use of a coin. Its questions follow: where experience is kept, its sizes, the AI's training, what the player sees and sets.

**Decision:** (the owner's) after the supply limit. Experience gives a small country nothing, and a coin buys almost three times as much strength in recruits as in training while upkeep takes 4 % of the taxes; building a stored value, an AI rule and a slider for a lever the best player passes over would be early, and a supply limit would change its sizes anyway. The next step is not chosen yet. Rejected: experience now in its simplest form (the map unchanged, training the weaker use of a coin).
