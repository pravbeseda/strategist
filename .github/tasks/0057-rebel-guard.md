# 0057 — The guard against rebels

**Goal:** a country the AI plays guards a region in rebellion with soldiers who have a chance to hold it.

## Why

`guard` gave the soldiers that match the militia of a rebellion if none of them goes over. But any part of a garrison, from none to all of it, goes over before the fight (plan 0042), so one of exactly that size loses to nearly any roll: in the owner's game as Romania the AI hired to that number 98 times and lost all 98. The idea is issue #113.

## Scope

**In:** what the AI keeps and recruits in its regions in rebellion.

**Out:** the rules of a rebellion; the guard against partisans, whom nobody joins; soldiers marched into a region in rebellion; the player.

## Decisions

The answers are the owner's, 2026-12-30.

- **Three times the match of the militia** (`AI_REBEL_MARGIN`). Without a fort a garrison holds a region with the chances below, and no size makes it sure. Rejected: the garrison that brings a chosen chance, which gives about the same and needs a rule of its own for a weak army, whom no size gives that chance; five times, for its cost; and no recruits against rebels at all.

  | Times the match | 1   | 2    | 3    | 5    | 100  |
  | --------------- | --- | ---- | ---- | ---- | ---- |
  | Holds           | 0 % | 30 % | 40 % | 48 % | 59 % |

- **Nobody is recruited in a region that falls all the same,** where the garrison with all it can recruit is no more than the match. That goes for the whole turn: neither the front nor the border sends recruits there. Above the match and short of three times it the country recruits what it can. Rejected: recruiting whatever it can, and all or nothing. It is worked out at the training the army has before the recruits thin it, since the recruits of the whole turn are not known yet: of 467 such recruitments in 36 runs two were in vain.

## Figures

The owner's game played on for 100 turns from turns 650, 800 and 950 by a script on a copy of the core, the player making peace at once and otherwise idle; 60 runs a row.

| Times the match | Rebellions the AI loses | Regions the player gains |
| --------------- | ----------------------- | ------------------------ |
| 1, as before    | 37 %                    | 9.2 ± 1.3                |
| 3               | 33 %                    | 9.8 ± 1.2                |
| 5               | 31 %                    | 9.6 ± 1.1                |

The player's gains differ by less than the runs can tell. The help to the AI is small, since three rebellions of four meet a garrison of over five times the match already. The three rules for a country short of coins differ by nothing that 42 runs each can show.

The rule as built against `main`: 60 runs of that game, and 24 new games of 200 turns as six countries, whose player spends 40 % of the budget on culture and 20 % on welfare.

|                                     | That game, `main` | That game, built | New games, `main` | New games, built |
| ----------------------------------- | ----------------- | ---------------- | ----------------- | ---------------- |
| Rebellions the AI loses             | 37 %              | 33 %             | 47 %              | 39 %             |
| Regions that joined the player      | 20.7 ± 1.4        | 18.6 ± 1.3       | 3.1 ± 1.4         | 2.0 ± 1.0        |
| Regions the player gains            | 9.2 ± 1.3         | 8.6 ± 1.0        | −4.8 ± 0.3        | −4.2 ± 0.6       |
| Rebellions met by the match or less | 698               | 334              | 90                | 5                |
| Wars declared                       | 16.2 ± 1.3        | 15.6 ± 1.2       | 37.4 ± 5.5        | 35.4 ± 5.5       |
| Regions taken in battle             | 101 ± 9           | 99 ± 8           | 123 ± 25          | 114 ± 23         |

The world stays as lively. The peaceful road may slow down by about a tenth: fewer regions join the player in both rows, within the noise of the runs, but by as much as the AI holds more.

## Steps

One pull request, the core alone.

## Testing plan

- **Core:** the recruits up to three times the match and up to the limit of the region; none where the region falls all the same, at peace and at war; what is above the guard marches out; partisans as before.

## Risks

- **A slower peaceful road,** by about a tenth at most as far as the runs tell. The first knob is `AI_REBEL_MARGIN`.
- **Games under way** go on by the new rules. A game whose past turns are still to be restored from its record gets only those the new rules play to the same end, as with any change of the AI.
