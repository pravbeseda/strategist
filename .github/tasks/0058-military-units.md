# 0058 — Military units: the order of the steps

**Status:** a proposal. Nothing here is decided by the owner but what "The owner's idea" and "Decided" say; each question is asked on its own, and its answer is written there.

## The owner's idea

2026-12-31. Leave the static garrisons for military units, shown as a soldier and a number. A unit may be led by a commander, who rises from the ranks after a successful battle and makes it stronger. A unit may enter the land of another country and stand in a region beside a unit of another, to fight it or to defend the region with it against a common enemy, so a region may be fought for over several turns. The player's units are blue, those of allies green, those of enemies red.

This takes steps 6, 7 and 11 to 13 of plan 0040 before its step 4, investments. Plan 0040 is updated once the owner agrees to the order.

## Decided

- **The mark of a unit is a soldier crouching forward with a submachine gun,** the second figure of "Plastic soldiers" (openclipart.org/detail/220204, CC0), mirrored for an enemy (the owner, 2026-12-31). No icon of game-icons.net shows a soldier advancing, so step 1 adds this source to the icon rule in `AGENTS.md`. Rejected: a helmet; the bayonet charge of the same set; a runner; a pictogram with a pack; a standing rifleman.
- **The mark of a battle is an explosion,** "Mine explosion" of game-icons.net (Lorc), amber on a dark disc (the owner, 2026-12-31). A region too small for its plates shows the disc alone. Rejected: crossed swords, archaic beside a submachine gun; crossed rifles and pistols; the explosions of Font Awesome, UIX Icons and SVG Repo.
- **One army of a country in a region,** which merges by itself (the owner, 2026-12-31). Rejected: several of them merged and split by hand, for the clicks and the plates; garrisons beside a few field armies, since garrisons are what the owner wants to leave.
- **One commander leads an army,** the strongest in it, one by chance among equals; the others take no part. An order to march names the size of the detachment and the commanders who go with it: one, several or none.
- **On foreign land an army stands only as an ally or as an enemy.** Nobody else lets troops through, open borders included. An army of an ally's ally is grey, neutral to the player.
- **No order starts a war nobody meant.** Where an ally's army has come into a region this turn, the attack on it by a country at peace with that ally is dropped. So is an order to march into an ally's region where a battle has begun with a country the marching one is at peace with.
- **Several armies in a region stand in a column,** each plate with the round flag of its country, and the fort with its level beside the side that defends. How exactly is question 2.

## Today

- A region keeps one number of soldiers, all of its holder's (`GameState.army`). Twelve files of the core and the client read it.
- A battle ends in the turn it begins: the side worth more keeps what is left over, the other is gone.
- Training is one level for the whole army of a country. No soldier stands on foreign land.

## Other games

- **Axis & Allies 1914,** the closest: a territory attacked becomes contested, the units of both sides stay in it, it earns nobody anything, and either side may reinforce it, attack again or wait.
- **Total War:** a captain without a general who wins a hard battle is offered as one, the "man of the hour".
- **Hearts of Iron IV:** the officer of a division gains experience in the field and is promoted to general with it.
- **Europa Universalis IV:** a battle ends when the morale of a side is gone, and that side retreats; a general is bought with points.
- **Civilization V:** a great general gives the units near it 15 % of strength, and two of them no more than one.
- **Supremacy 1914:** a round of combat an hour; troops pass where the right of way is given. Allies who storm the same province may end up at war with each other, which is to be avoided here.

## Steps

Each is a plan of its own, simulated first, and leaves the game whole.

1. **Armies as units.** A region holds an army for each country. The map shows a soldier advancing and a number in the colour of the side, the soldier of an enemy mirrored to face the player's. No rule changes: the simulation has to repeat `main` to the last soldier.
2. **Battles longer than a turn.** An army enters the region of an enemy and stays in it. Each turn both sides lose a part, either may bring more or withdraw, and the region changes hands once no defender is left.
3. **Commanders.** They rise from battles, so they come after the battles have their final form.
4. **Defensive alliances,** with them the march into an ally's land and the defence of a region by two countries. Only allies let troops in, so the passage is no step of its own. The AI has to weigh the strength of whole countries, the allies included, before it declares a war (step 6 of plan 0040), or an alliance deters nobody.

What to do with a captured region (step 14 of plan 0040) stays where it is, after these.

Rejected as an order: commanders right after step 1. They would please sooner, but their chance and their worth would be tuned to battles of one turn and then again.

## Questions

**Step 1**

1. What a unit is: decided.
2. How the flag and the fort sit on a plate: all inside it; the flag as a medal on its edge and the tower attached to the other one, spanning everyone who defends (recommended); the same flag and a wall around the defenders; or small marks at the corners. Shown on a page of the real map. Orders to attack are red; marches are proposed blue into the player's own region and green into an ally's. The green of an ally is light and the red of an enemy dark, since a colour-blind player cannot tell them apart by hue.

**Step 2**

3. How a battle goes on: each side loses a quarter of what the other is worth a turn, and leaves when outnumbered three to one (recommended); a bar of control that fills over the turns; or morale beside the numbers.
4. What a contested region gives its holder: taxes, recruits, a fort.
5. Whether partisans and rebels still fight within one turn.

**Step 3**

6. What a commander is: a name and up to three stars, each a tenth of strength (recommended); a set of traits; or an unnamed level.
7. When one rises: by chance after a hard victory (recommended); by points gathered in battles; or by the player's choice of candidates.
8. What ends a commander: a chance to fall in a lost battle, age, or nothing.

**Step 4**

9. Who joins whose war, and who takes a region two allies have won.
10. What an attack does when an ally of the holder already stands in the region: a war with both, told before the order is given (proposed), or no attack at all.

## Figures

**How many regions fit a battle of two countries against two** at the middle zoom, of 277, before the flags and forts: 175 as a column, 90 as a column for each side, 84 as tokens, 47 as one plate, 23 as a row.

By scripts on a copy of the core of b580482, not in the repository. An idle player.

- **Battles:** 3,177 in six games of 120 turns, about 4 a turn. In one of eight regions attacked, two countries attack in the same turn (16 games of 200 turns).
- **Lopsided:** a quarter of the attacks go in with less than half of what the garrison is worth, and another quarter with over three times that. Such battles stay short under any rule.
- **How long the same battles would last,** no side bringing more:

| A side loses a turn, of what the other is worth | It leaves when outnumbered | 1 turn | 2 turns | 3 to 5 | 6 and more | The loser keeps |
| ----------------------------------------------- | -------------------------- | ------ | ------- | ------ | ---------- | --------------- |
| All of it, as today                             | never                      | 100 %  |         |        |            | 0 %             |
| A third                                         | 2 : 1                      | 76 %   | 11 %    | 11 %   | 2 %        | 15 %            |
| A third                                         | 3 : 1                      | 67 %   | 15 %    | 16 %   | 3 %        | 9 %             |
| **A quarter**                                   | **3 : 1**                  | 62 %   | 12 %    | 19 %   | 7 %        | 14 %            |
| A quarter                                       | 4 : 1                      | 56 %   | 14 %    | 22 %   | 8 %        | 10 %            |

- **Hard victories,** closer than 5 to 4, are 17 % of the battles: 0.7 a turn in the world, so a country sees one in about 70 turns, and a peaceful player none.

## Risks

- **The AI has to play every step.** It sends half a garrison at the weakest neighbour and never looks back; with long battles it has to reinforce, withdraw and leave a hopeless attack.
- **Long battles spare the winner.** Spread over turns, the stronger side loses less than today's subtraction takes, so large armies gain. The world is simulated over 400 turns before step 2 is planned in full.
- **More on the map.** 247 of 277 regions hold soldiers already; a second and a third army in a region must not cost the map its legibility on a phone.
- **Upkeep, spies and rebellions** reckon with the soldiers of a region as its holder's. Each of them has to choose between the armies in it.
