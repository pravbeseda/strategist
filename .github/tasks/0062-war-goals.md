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
- **It goes on attacking while it has a hope of victory.** With its goal taken, a country sets the next one as long as there is a region of the enemy it could take. A goal it has not taken in 8 turns it gives up; it may set another if it has a hope of victory: a chance of half its strength against the enemy's as far as it knows, so surely at twice as strong, by one half at equal forces. Without a next goal it attacks no more and wants peace.

What follows from it, decided here:

- **The goal is a region.** Who declares a war picks one of the regions of the enemy it could take, by chance: the likelier the more people it has and the better the odds, and three times as likely where its people like the country best. How often wars are declared stays as it is.
- **One that is attacked** picks a goal of its own by the same hope, if it could take any region. One without a goal that loses a region makes that region its goal, if all it can send there outnumbers those it takes to defend it.
- **The regions next to the goal attack it together,** by the odds of all they can send, in place of each by its own. The others send their soldiers towards them, those on another border what that border can spare.
- **Peace is a matter of goals.** A country agrees to it once it has no goal left and the war has been calm for two turns, as before. A goal is not given up while its army fights for the region. Two countries the AI plays make peace with a chance of one half a turn once both agree; the player may make it once the enemy does.
- **Who helps an ally** fights as today, and agrees to peace once the war of the ally is over. Its enemy wants nothing of it, and neither do the sides of a war a country takes over with a small one that joins it.
- **A war begun on an earlier build** has no goals, and its sides attack as they did there. Two countries the AI plays end it by the new chance of a peace.
- **Help comes only from who can get to the war:** a country next to the enemy, or next to a region of the caller that is fought for or borders on the enemy. Any other is not called, and no alliance ends by that. The same holds for the player, called or calling.

## Simulated

The built core, seeds 13 to 36 for the new games of 100 turns; 12 late ones of 50 turns from the owner's game:

|                                             | Today      | Goals      |
| ------------------------------------------- | ---------- | ---------- |
| Declared wars without an attack             | 11 %       | 4 %        |
| Declared wars that took a region            | 38 %       | 49 %       |
| Joined wars without an attack               | 70 %       | 38 %       |
| Wars at once                                | 7.6        | 8.0        |
| Regions taken in 100 turns                  | 123        | 114        |
| Largest country, share of the regions       | 11.9 ± 0.4 | 11.6 ± 0.4 |
| Countries left                              | 38.1 ± 0.4 | 39.4 ± 0.5 |
| Late: declared wars without an attack       | 11 %       | 0 %        |
| Late: turns without an event                | 41 %       | 47 %       |
| Late: largest country, share of the regions | 20.1 ± 1.1 | 19.5 ± 0.9 |

A scripted Austria of the player, 120 games of 100 turns: at war in 62 % of them against 63 %, destroyed in 8 % against 4 %. Five variants of the goals gave 7 to 9 %, so a small country probably is in more danger than before.

Tried and left:

- **Borders away from the goal that keep all their soldiers:** those marching to the goal by way of them stayed there. The difference in the figures is within the noise: 48 % of the declared wars took a region, and 108 regions changed hands in 100 turns.
- **Choosing by all that can be sent to a region,** in place of what one of its neighbours can send: a country then sees a hope nearly always, and the scripted Austria is destroyed in 13 to 17 % of 60 games.
- **Retaking a lost region without a hope of it:** two wars of three ended with a goal given up, and the beaten refused peace meanwhile.
- **Goals alone,** with no other attack and 12 turns of patience: 12 wars at once, and the largest country at 8.7 %.

## Implementation steps

A pull request each, tests first:

1. **Help within reach.** The rule in `calls.ts`, for the AI and for the player both ways. A save with a call an earlier build allowed still loads, without the call: kept, it would leave a turn that the record cannot play again. An ally too far to be called still counts where the AI weighs a war on its friend: leaving it out changed nothing that could be measured. Built, over the same games: 43 % of the joined wars without an attack against 70 %, 41 against 74 % in late ones; 7.0 wars at once against 7.6.
2. **The goals.** `War.goals`, a goal of each side the AI plays, optional in the save, so games under way go on and the versions stay; `goals.ts` chooses, passes on and gives up, `aiOrders` attacks; `turnsToPeace` has no end while the enemy has a goal, and the region panel says that it refuses peace for now, without the reason. The replay tool tells the goals.

## Risks

- **A goal on a region the AI judges wrongly** (#114) is given up after a failed attack or two: a war still looks odd then, if shorter.
- **The joint attack is stronger** than any of today's. The scripted Austria is destroyed about twice as often. The first knob is the chance to go on after a success.
- **Late games stay quiet:** this gives wars a sense, not more of them.
