# 0051 — Rich countries dare more

**Goal:** a country the AI plays declares war the sooner the larger its hoard, so that a long game keeps moving.

## Why

The owner's game as Bulgaria went on to turn 1715 and was "not bad, but dull in the breaks between events". 942 of its 1714 turns had no event of the player's, no news of the world and no action of the player.

- The AI declared 63 wars on each other in the first 100 turns, 20 in the next, and 0 to 8 in every 100 after them. Four wars came to the player in the whole game.
- The median relations of two countries were 30, the most that years of peace give, which leaves a quarter of `WAR_CHANCE`; reputation, culture and trade only take off more.
- The median treasury of the AI grew from 36 turns of its revenue on turn 378 to about 120, and Egypt held 328 billion coins with 6 regions. The best war of the game came from such a hoard: Greece, with 8 regions, took 16 of the player's in 9 turns.

## Scope

**In:** the chance of the AI to declare war; the replay tool.

**Out:** a button that plays on to the next event and events with a choice, which the owner weighed against this step on 2026-12-27; what the AI spends a hoard on in peace; a sign of a neighbour's hoard for the player beyond the ranking by treasury.

## Decisions

- **A hoard multiplies the chance to declare war, up to 10 times (the owner's).** Rejected: up to 20 times, a war on the player every 30 turns or so.
- **It stays a matter of chance (the owner's).** Each pair rolls every turn as before: a rich country need not attack, and a poor one still may. No chance passes `AI_WAR_CHANCE_MOST`, an even one, since 10 times the chance at the worst relations would be a certainty. A friendly country still never declares.
- **A hoard is counted in turns of the taxes and the trade.** What the army leaves of them, by which `surplus` goes, would make a hoard of the few coins of a bankrupt country, and what the sanctions leave would make one of a pariah's.
- **It counts from 20 turns and in full at 60.** The first 100 turns are lively already, and this leaves them almost as they were. `surplus`, full at 30 turns of the budget, brought them half as many wars again.
- **The replay tool names the hoard beside a war roll** once it adds to the chance. The roll itself carries it: the wars and treaties of the same turn change the trade, so the state the turn leaves gives another number. The share of culture beside it is carried the same way: it was read from the state the turn left, where the plan for welfare may have taken from it, and was wrong for 2 rolls in 100.
- **The versions stay.** Neither the save nor the record changes its shape; a game goes on by the new rule from its next turn.

## Simulation

A copy of the core with the rule (the script is not in the repository). The player mans and forts the borders, makes peace as soon as it may and attacks nobody. "Late" is the owner's game from turn 377, 12 games a row; "early" is a new game as Bulgaria, Romania, Czechoslovakia and Austria, 8 games. A turn is empty with no event of the player's and no news of the world.

Measured again with plan 0052: the script of the first figures, by which the owner chose, asked for recruits and forts in the regions across the border and so never manned its own. With them manned the rule does less than those figures said: 12 wars in 100 late turns and not 18, 0.5 of them on the player and not 1.6, and 51 % of the turns empty and not 41 %.

| Per 100 turns                      | Before | Full at 100, from 30 | **Full at 60, from 20** | Full at 40, from 15 |
| ---------------------------------- | ------ | -------------------- | ----------------------- | ------------------- |
| Late, turns 101 to 200: wars       | 3      | 12                   | **12**                  | 18                  |
| wars on the player                 | 0.2    | 0.1                  | **0.5**                 | 1.4                 |
| empty turns                        | 77 %   | 61 %                 | **51 %**                | 42 %                |
| the longest run of them, median    | 40     | 19                   | **13**                  | 10                  |
| Early, turns 1 to 100: wars        | 60     | 60                   | **60**                  | 69                  |
| Largest AI country, regions (late) | 53     | 57                   | **59**                  | 61                  |

Over 500 late turns, 8 games: 20.6 countries are left against 28.0 before, the largest of all holds 87 regions against 62, and the player 74 against 30, by the regions that join.

## Steps

One pull request.

1. Core: `turnsSaved`, `boldness` and the cap in `aiDeclarations`.
2. The replay tool.

## Testing plan

- **Core:** the chance at no hoard, at both ends, half way and far beyond; the cap at the worst relations; none on a friend; no hoard of a few coins beside an army that eats the budget; the hoard on the roll it raised, and on no other.
- **Replay tool:** the hoard beside a roll that carries one.

## Risks

- **A large country is attacked more often.** In turns 301 to 500 of the simulation, with 46 to 74 regions, six wars in 100 turns came to the player against 0.4 before: it has more neighbours, and more of its garrisons are weak. Watch it in the next played game; `AI_HOARD_BOLDNESS` is one number.
- **Nobody tells the player who is rich** but the ranking by treasury, which gives places alone.
