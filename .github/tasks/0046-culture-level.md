# 0046 — The level of culture

## Goal

Culture becomes something a country builds up, as its welfare is. Today the coins spent on it turn into attitudes the same turn and are gone, so there is no culture to speak of, to compare or to lose, and money put into culture alone does as well as a balance. From now on every country has a level of culture that follows what it spends on each person, and the culture carries abroad as far as the country's life is worth hearing of. The best ratio of the budget is then a real question, which is what the owner asked for on 2026-12-24.

This is the second of three plans agreed that day: the budget (plan 0045), this one, and the statistics window with charts.

## Scope

**In:** the level, its growth, its mixing by regions; how it moves the attitudes; the treasury card, the country's tab, the attack dialog, the ranking; the save.

**Out:** the statistics window with charts; a level of the army, which waits for a supply limit (plan 0040, step 15); rebellions, whose rules stay as they are.

## Design decisions

- **A level that follows the spending on a person (the owner's idea).** `CountryState.culture` goes a twentieth of the way each turn (`CULTURE_PACE`) to 100 for each coin a person spent that turn. A tenth of a coin a person holds 10, a whole one 100, two hold 200: there is no upper bound. Without a coin it halves in 14 turns, so a sharp cut needs no rule of its own. Rejected: a level that only adds up, where 89 % of the countries stand at the cap by turn 200; the same rule as welfare, by the share of the budget and up to 100, where nearly every country ends at 81 to 93 and culture decides nothing.
- **A region mixes its level in (the owner's).** The level of a country is the mean of its regions by their people, each at the level of whoever held it as the turn began, up or down, as with welfare. `mixed` gives both.
- **Culture carries, the better life convinces (the owner's choice).** A turn adds `6.25 × culture / 100 × reach` to the attitude of a country's own people, times what it lacks of 100, as before. Abroad it adds that times `0.5 + 3 × lead / 100`, the lead being how much better the country lives than the region's holder, 0 if it does not. The gain of a better life by itself (plan 0041, Q3) goes: a rich country without culture draws nobody, and a poor one with culture is heard at half its strength. Rejected: the level with the better life apart, where the shares depend on each other less; today's rule.
- **The attitudes move by the level the turn began with,** as they do by the welfare.
- **The level is for everyone to see,** as the welfare is: the people's attitudes, which it moves, are public already, and it gives no army away.
- **Every country starts with none.** Culture is what a country builds during the game, and the shares for it start at 0 too, so nothing has to be lost first. A start of 15 changes nothing the simulation can see.
- **The AI looks at how well it lives.** Its aim for culture had three reasons: people of its own that like others better, a bad reputation, and a full treasury. Under the new rule its neighbours' culture is weaker at home, so the first reason shrank, it spent less, held back from war less, and declared 9 % more wars. A fourth reason makes up for it: twice (`AI_CULTURE_LEAD`) the mean of its leads in welfare over its neighbours. A country that lives better than they do is the one whose culture is heard. Rejected: once that, which leaves some of the wars; a higher aim for every country, after which a third fewer regions change hands.
- **The screen.** The treasury card says what level the share for culture holds. The country's tab shows the culture under the welfare, for the player's own country with what a turn does to it. Of another country it shows the level alone: an AI sets its share for culture as the turn ends, so a forecast by its last share was wrong in 87 % of the turns and pointed the other way in 10 %. Its share for welfare is set a turn ahead, so the forecast of the welfare stays for everyone. Rejected: the change of the last turn, which reads like the forecast beside it and means another thing; having the AI choose its share a turn ahead, which changes the simulated world. The attack dialog says what a capture does to it. The statistics rank the countries by it, with values.
- **Versions.** `SAVE_VERSION` is 27: a game begun before does not load. The record keeps its shape and its version.

## Simulation

Scripts on copies of the core, not in the repository. In the first table Romania, Hungary and Austria in turn are played by a peaceful script for 200 turns, 72 games a cell, and split 60 % of the budget between welfare and culture.

| Regions that joined the player by turn 200 | 0 + 60        | 15 + 45       | 30 + 30       | 45 + 15       |
| ------------------------------------------ | ------------- | ------------- | ------------- | ------------- |
| Today                                      | 6.5 ± 1.0     | 7.0 ± 0.8     | 5.2 ± 0.6     | 1.8 ± 0.3     |
| The level, before the AI's new reason      | 4.8 ± 0.8     | 9.7 ± 0.8     | 8.9 ± 0.8     | 4.6 ± 0.6     |
| **The level, built**                       | **4.3 ± 0.6** | **6.9 ± 0.8** | **7.4 ± 0.7** | **2.6 ± 0.4** |

Today culture alone does as well as a balance. As built, a balance brings 7 regions, against 4 for culture alone and 3 for welfare before the rest. The AI's new reason takes a part of the gain back: its rich countries answer with culture of their own.

The world over 48 games of 400 turns, in 36 of them with Romania, Hungary or Austria played by the script, 24 % of the budget for welfare and 31 % for culture:

|                                    | Today      | The level alone | With once the lead | **With twice, built** | With a higher aim for all |
| ---------------------------------- | ---------- | --------------- | ------------------ | --------------------- | ------------------------- |
| Countries left at turn 400         | 32.3 ± 0.5 | 31.6 ± 0.5      | 31.5 ± 0.5         | **32.3 ± 0.6**        | 33.1 ± 0.5                |
| Largest country, regions           | 40.1 ± 1.4 | 40.3 ± 1.3      | 37.4 ± 1.3         | **39.7 ± 1.6**        | 39.0 ± 1.2                |
| Wars, turns 1 to 200               | 66.3 ± 1.9 | 72.0 ± 1.9      | 68.5 ± 1.6         | **66.5 ± 1.7**        | 65.2 ± 1.7                |
| Wars, turns 201 to 400             | 14.2 ± 0.8 | 13.1 ± 0.8      | 13.2 ± 1.0         | **12.4 ± 0.9**        | 10.9 ± 0.9                |
| Regions that left their holder     | 62.9 ± 4.1 | 51.4 ± 3.3      | 54.0 ± 3.7         | **56.8 ± 3.5**        | 39.5 ± 3.6                |
| Median culture at turn 200 and 400 | –          | 48, 71          | 52, 71             | **53, 74**            | 54, 75                    |

The levels spread: at turn 400 a tenth of the countries stand above 110.

## Implementation steps

One pull request: checks green, self-review, `/ali-review-pr-duo`, then the owner merges.

- `culture.ts`: the level, `withCulture`, `captureCulture`, `spreadCulture` by the level and the lead. `mixing.ts`: `mixed`, out of `welfare.ts`.
- `turn.ts`, `new-game.ts`, `save.ts`, `ranking.ts`.
- Client: the card, the tab, the dialog, both languages. `tools/replay`: the level in the standing.

## Testing plan

- **Core:** the pace, the level a spending holds, the wear; a region mixed in up and down; the gain at home, abroad with a lead, without one and with a worse life; no gain without culture; the level as a turn ends, also with an army that leaves nothing; the save's bounds; the ranking.
- **Client:** the level held on the card, the line of the tab, the attack dialog, both languages.
- **Smoke:** the slider for culture moved, the turn ended, the level changed.

## Risks

- **A long delay.** The level takes 14 turns to go half the way, and the attitudes come after it, so a player sees the effect of the slider late. The tab of the player's country shows the change of a turn to make up for it.
- **The rich have it easier.** Taxes go by the square of welfare, so the same share buys a rich country several times the culture, and its lead counts again abroad. The simulated world stays as varied as before; watch the next played game.
