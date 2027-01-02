# 0062 — Goals of war

**Goal:** a country the AI plays goes to war for something, tries to get it, and makes peace once it has it or cannot. From the owner's game as Israel (1,353 turns): "often declared war on me and did not even attack, what is the point". It answers open question 2 of #114.

## Scope

**In:** the goal of each side the AI plays, how it is chosen, fought for and given up; peace by the goals; help only from a country that can get to the war; the save and the record.

**Out:** telling the player the goal or the reason of a war (the owner's, 2027-01-02); an AI that judges garrisons it does not see better (#114); peace at the price of a region; goals for the player.

## Today

Measured on `truce-after-peace`, 12 new games of 100 turns: 11 % of the wars declared see no attack by who declared them, and 68 % of those that end in peace took nothing. Of the wars joined for an ally 71 % see no attack by the helper, as most helpers have no border with the enemy (61 % on `main` before the truce). A war is declared where one region of the neighbour looks weak, and nothing remembers which. An enemy agrees to peace after two turns without an attack, winning or not.

## Decisions

The owner's, 2027-01-02:

- **The AI sets a goal and tries to reach it.** The player is not told of it.

What follows from it, decided here:

- **The goal is a region.** Who declares a war picks one of the regions of the enemy it could take, by chance: the likelier the more people it has and the better the odds, and three times as likely where its people like the country best. How often wars are declared stays as it is.
- **One that is attacked** picks a goal of its own with a chance of one half, if it could take any region. One that loses a region makes that region its goal.
- **The regions next to the goal attack it together,** by the odds of all they can send, in place of each by its own. The others send their soldiers towards them.
- **Peace is a matter of goals.** A country agrees to it once it holds its goal, or has given it up: after 8 turns, unless its army fights for the region by then. One without a goal agrees at once. Two countries the AI plays make peace with a chance of one half a turn once both agree; the player may make it once the enemy does.
- **Who helps an ally** fights as today, and agrees to peace once the war of the ally is over.
- **Help comes only from who can get to the war:** a country next to the enemy, or next to a region of the caller that is fought for or borders on the enemy. Any other is not called, and no alliance ends by that. The same holds for the player, called or calling.

## Open question

**What does a country do once it has its goal, or has given it up, while the war goes on?**

1. It stops attacking, and after a success sets the next goal with a chance of 70 %. Recommended.
2. It wants peace and takes what is weak meanwhile, as today.

## Simulated

A prototype on a copy of the core, seeds 13 to 24 for the new games of 100 turns; 12 late ones of 50 turns from the owner's game:

|                                             | Today      | 1          | 2          |
| ------------------------------------------- | ---------- | ---------- | ---------- |
| Declared wars without an attack             | 11 %       | 3 %        | 3 %        |
| Declared wars that took a region            | 38 %       | 51 %       | 49 %       |
| Joined wars without an attack               | 71 %       | 38 %       | 31 %       |
| Wars at once                                | 7.9        | 8.7        | 8.2        |
| Regions taken in 100 turns                  | 128        | 99         | 136        |
| Largest country, share of the regions       | 11.8 ± 0.7 | 10.2 ± 0.3 | 10.9 ± 0.7 |
| Countries left                              | 37.8 ± 0.5 | 41.7 ± 0.7 | 39.8 ± 1.0 |
| Late: declared wars without an attack       | 11 %       | 0 %        | 0 %        |
| Late: turns without an event                | 41 %       | 46 %       | 47 %       |
| Late: largest country, share of the regions | 20.1 ± 1.1 | 19.0 ± 0.6 | 18.8 ± 0.7 |

A scripted Austria of the player, 60 games of 100 turns, with 2: at war in 67 % of the games against 62 %, destroyed in 2 % against 3 %.

Goals alone, with no other attack and 12 turns of patience, froze the map: 12 wars at once, and the largest country at 8.7 %.

## Implementation steps

A pull request each, tests first:

1. **Help within reach.** The rule in `calls.ts`, for the AI and for the player both ways. It stays out of what `fromSave` checks, or a save with a call already sent would be refused.
2. **The goals.** `War.aims`, a goal of each side, optional in the save, so games under way go on and the versions stay; choosing, attacking, giving up; `turnsToPeace` by the goal of the enemy; what the region panel says of an enemy that refuses peace, without the reason.

## Risks

- **A goal on a region the AI judges wrongly** (#114) is given up after a failed attack or two: a war still looks odd then, if shorter.
- **The joint attack is stronger** than any of today's. The scripted Austria does not suffer by it; a player with one rich region may.
- **Late games stay quiet:** this gives wars a sense, not more of them.
