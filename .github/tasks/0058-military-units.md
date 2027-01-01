# 0058 — Military units: the order of the steps

**Status:** the order of the steps is agreed. What the owner has decided stands under "Decided"; each question left is asked on its own, and its answer is written there.

## The owner's idea

2026-12-31. Leave the static garrisons for military units, shown as a soldier and a number. A unit may be led by a commander, who rises from the ranks after a successful battle and makes it stronger. A unit may enter the land of another country and stand in a region beside a unit of another, to fight it or to defend the region with it against a common enemy, so a region may be fought for over several turns. The player's units are blue, those of allies green, those of enemies red.

This takes steps 6, 7 and 11 to 13 of plan 0040 before its step 4, investments.

2027-01-01, on alliances, which come before the commanders now:

- An army cannot enter the land of a friendly country, since there are no allies yet.
- An alliance is not only for two very friendly countries. One that is being beaten may ask a neighbour for help at fairly neutral relations, and the neighbour may agree to an alliance.
- Fighting side by side in one region against a common enemy improves relations very strongly.
- A small country whose existence is threatened may ask to become a part of a large neighbour. The neighbour's reputation, the attitude of the people to it and chance decide; it is no frequent event.

## Decided

- **The mark of a unit is a soldier crouching forward with a submachine gun,** the second figure of "Plastic soldiers" (openclipart.org/detail/220204, CC0), mirrored for an enemy (the owner, 2026-12-31). No icon of game-icons.net shows a soldier advancing, so step 1 adds this source to the icon rule in `AGENTS.md`. Rejected: a helmet; the bayonet charge of the same set; a runner; a pictogram with a pack; a standing rifleman.
- **The mark of a battle is an explosion,** "Mine explosion" of game-icons.net (Lorc), amber on a dark disc (the owner, 2026-12-31). A region too small for its plates shows the disc alone. Rejected: crossed swords, archaic beside a submachine gun; crossed rifles and pistols; the explosions of Font Awesome, UIX Icons and SVG Repo.
- **One army of a country in a region,** which merges by itself (the owner, 2026-12-31). Rejected: several of them merged and split by hand, for the clicks and the plates; garrisons beside a few field armies, since garrisons are what the owner wants to leave.
- **One commander leads an army,** the strongest in it, one by chance among equals; the others take no part. An order to march names the size of the detachment and the commanders who go with it: one, several or none.
- **On foreign land an army stands only as an ally or as an enemy.** Nobody else lets troops through, open borders included. An army of an ally's ally is grey, neutral to the player.
- **No order starts a war nobody meant.** Where an ally's army has come into a region this turn, the attack on it by a country at peace with that ally is dropped. So is an order to march into an ally's region where a battle has begun with a country the marching one is at peace with.
- **An alliance obliges to answer a call, not to go to war** (the owner, 2027-01-01). An ally that is attacked calls. Refusing the call ends the alliance and costs reputation; a war the ally started obliges to nothing. A neighbour that is no ally may be called too: it agrees and becomes one, or refuses at no cost. Rejected: joining the war at once, unasked; sharing every war, those an ally starts too.
- **A neighbour answers a call by chance, from its relations and its own interest** (the owner, 2027-01-01): whom it likes better, the caller or the enemy, the reputation of the caller, and whether the two outweigh the enemies. Where the caller's position is desperate, its interest alone may be enough, by a chance of its own, whatever the relations. Any neighbour at peace with the caller may be called. Rejected as the rule: the relations alone, since over a third of those who came would be worth half the enemies at most; the interest alone, which makes the relations worth nothing.
- **An alliance has no term, and the relations hold it** (the owner, 2027-01-01). The end of a war is no reason to end it. The alliance itself warms the relations of the two turn by turn; what sours them, such as taking in a region that left the other, works against it. Once no common enemy makes it needed, an ally the AI plays may leave, by a chance that grows as the relations fall. The player ends an alliance by a button at any time. Breaking one sours the relations of the two a little. Rejected: an end with the common war unless the two are friends; a term of 20 turns, though it keeps the chains of allies shortest.
- **An ally may make peace alone, at a small price** in its relations with each ally it leaves at war with the same enemy (the owner, 2027-01-01). Rejected: a peace of its own at no price; peace by all the allies at once only, which keeps a country in a war its ally cannot end.
- **An attack on a region an ally guards is a war with both** (the owner, 2027-01-01): with the holder and with the country whose army stands there, told before the order is given and paid for in reputation as any war begun. The guard fights beside the garrison at once. That it stands there is known to everyone, its size to those whose spies see it. An attack of the turn it came in is dropped, as above. Rejected: a battle with the holder alone until the guard's country decides, which deters nobody; no attack at all, which lets one soldier shield a region for good.
- **A small country about to be lost may ask to become a part of a large one, and its wars pass on with it** (the owner, 2027-01-01). It asks with three regions or fewer, outweighed three times with its allies, a neighbour at peace with it and three times as strong, by a chance that grows with that neighbour's reputation and the attitude of the people to it. A large country the AI plays weighs the wars it would take over; refusing costs nothing. The player's country never asks. History has it so: Livonia in 1561, the Hetmanate in 1654, Georgia in 1801 and Texas in 1845 each brought their protector the war (from memory, no source checked). Rejected: the wars end and the enemy resents it, which makes the land free; each enemy decides, one more decision and window.
- **No request is a dialog of yes or no at the start of a turn** (the owner, 2027-01-01). The player looks at the situation first: a request, whether to join, for help or for an alliance, stands as a line in the turn report and in the tab of the country that asks, with what is at stake, and is answered by a button there at any moment of the turn.
- **Before it declares a war the AI reckons with the allies of its target,** whose share of the strength of that side takes as much off the chance (Claude's choice by the figures). Rejected: weighing the strength of the whole countries too, which leaves every fourth turn of a new game without an event and a larger giant in the late one.
- **A region allies have won goes to the one of them its people like best** (the owner, 2027-01-01), and to the strongest in the battle where they like none of them best. A country that won such a region alone chooses: it gives the region to the ally the people like best, which warms the relations well, or keeps it, which sours them a little. The player does it by the button that gives back a region that joined; the AI by a chance that grows with the friendship. The losses of a side are shared in proportion to what each army is worth. Rejected: the strongest in every case, which has a helper take the land it came to save; by chance, by the share of the strength.
- **Help has steps, and only the last of them is a war** (the owner, 2027-01-01). Troops may stand in a region of an ally with no enemy in it, at peace with the ally's enemies. An order into a region of an ally where an enemy of it already stands declares war on that enemy. Later, past this step, coins and armies may be handed to an ally, which declares no war either.
- **Several armies in a region stand in a column,** each plate with the round flag of its country, and the fort with its level beside the side that defends. The rest is in plan 0059.
- **A battle goes on by equal losses** (the owner, 2026-12-31). Each turn both sides lose the same worth: a quarter of the mean of the two, and no more than the weaker has. A side leaves once the other is worth three times as much, for a region of its country next to it; with none, it fights to the end. Rejected: a quarter of what the other is worth, which lets a large army win almost for free; a bar of control, one more number on the map; morale, a second number for every army.
- **A contested region pays its holder no taxes, and its fort does not rise,** while the battle goes on; it still gives recruits, and the fort it has still defends (the owner, 2026-12-31). Rejected: taxes as before, though the world of the AI is the same with them; no recruits either, which leaves a country of one region nothing to do but watch.
- **Partisans and rebels fight within one turn,** as today, after the battles of the armies and apart from them (the owner, 2026-12-31). Where they win a region that is fought for, the army of their country there becomes its garrison, the enemies of that country fight on, and the others go home. Rejected: joining the army of their country where it fights already, 27 times in 400 turns of the whole world; a battle of several turns, since rebels often fight for a country at peace with the holder, whose army may not stand there.
- **A war may end while a battle of it goes on, once the assault has stalled** (the owner, 2026-12-31). A turn of a battle counts as calm unless the attacker is worth more than the defender as it ends; peace sends the armies on foreign land home. Rejected: no peace during a battle, which lets a hopeless one keep a war open; peace at any time, which spares the small countries most but has a winner ask for peace.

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

1. **The look of units** (plan 0059). A soldier, a flag and a number in the colour of the side, the tower beside them, the arrows by where they lead. No rule changes, and the save stays, so a game under way goes on.
2. **Battles longer than a turn** (plan 0060). First a region comes to hold an army for each country, with no change of the rules: the simulation has to repeat `main` to the last soldier. Then an army enters the region of an enemy and stays in it. Each turn both sides lose a part, either may bring more or withdraw, and the region changes hands once no defender is left.
3. **Alliances,** with them the march into an ally's land and the defence of a region by two countries. Only allies let troops in, so the passage is no step of its own. The AI has to weigh the strength of whole countries, the allies included, before it declares a war (step 6 of plan 0040), or an alliance deters nobody.
4. **Commanders.** They rise from battles, so they come after the battles have their final form.

What to do with a captured region (step 14 of plan 0040) stays where it is, after these.

The owner took the alliances before the commanders on 2027-01-01. Rejected as an order: commanders right after step 1. They would please sooner, but their chance and their worth would be tuned to battles of one turn and then again.

## Questions

**Step 1**

1. What a unit is: decided.
2. How the flag and the fort sit on a plate: decided, plan 0059.

**Step 2**

3. How a battle goes on: decided.
4. What a contested region gives its holder: decided.
5. Whether partisans and rebels still fight within one turn: decided.
6. Whether a war may end in peace while a battle of it goes on: decided.

**Step 3, alliances**

7. What an alliance obliges to: decided.
8. Whom a country that is being beaten asks, and what decides the answer: decided.
9. How long an alliance lasts, and whether an ally may make peace alone: decided.
10. Who takes a region allies have won: decided.
11. What an attack does when an ally of the holder already stands in the region: decided.
12. What a turn of fighting side by side adds to the relations: 5 to begin with, the soft numbers under "Figures".
13. What becomes of the wars of a small country that joins a large one: decided.
14. How the AI weighs the allies of its target before it declares a war: decided.
15. How long a request waits, and what silence means: a request of a country in danger while the danger lasts, at no cost, and the call of an ally three turns, after which silence is a refusal (recommended); this turn alone; or without an end.

**Step 4, commanders**

16. What a commander is: a name and up to three stars, each a tenth of strength (recommended); a set of traits; or an unnamed level.
17. When one rises: by chance after a hard victory (recommended); by points gathered in battles; or by the player's choice of candidates.
18. What ends a commander: a chance to fall in a lost battle, age, or nothing.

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

**Battles over several turns,** by a copy of the core of 795ea1b that repeats `main` exactly at the rule of today, with an AI that reinforces and withdraws. ± is the standard error.

- **They do not feed the large countries.** The largest country holds 18.0 ± 0.7 % of the regions after 400 turns today, 16.2 ± 0.6 % by equal losses, 17.7 to 18.8 % by the other rules; the three largest 42.3 ± 1.2 %, 37.7 ± 0.9 % and 41.6 to 43.7 % (48 games a rule). From turns 650, 800 and 950 of a played game, where one country holds up to 41 %, 200 turns on: 27.8 ± 1.4 % today, 27.7 ± 1.4 % by equal losses, 26.2 to 29.1 % by the others (36 games a rule).
- **The same under five changes of the rule of equal losses:** a contested region that pays no taxes and gives no recruits, an AI that neither reinforces nor withdraws, a third in place of a quarter, leaving at 2 : 1, peace in the middle of a battle. The largest country holds 13.7 to 17.5 % (32 games each).
- **With a contested region that pays no taxes but gives recruits,** by when a war may end (32 games of 400 turns each; 48 for today):

| Peace during a battle            | Largest country | Three largest | Countries left | Wars declared |
| -------------------------------- | --------------- | ------------- | -------------- | ------------- |
| Today, battles of one turn       | 18.0 ± 0.7 %    | 42.3 ± 1.2 %  | 24             | 118           |
| Never                            | 17.7 ± 0.8 %    | 40.5 ± 1.2 %  | 25             | 120           |
| At any time                      | 14.9 ± 0.8 %    | 34.7 ± 1.2 %  | 30             | 159           |
| **Once the assault has stalled** | 16.4 ± 0.7 %    | 39.3 ± 1.4 %  | 27             | 129           |

- **All that is decided, from the late turns of the played game:** the largest country 29.0 ± 1.4 %, 27.8 ± 1.4 % today; the three largest 57.0 ± 1.6 % and 55.6 ± 1.6 % (36 games each).
- **Contested:** about 1.5 regions of 277 as a turn ends.
- **Length by equal losses:** 61 % of the battles end in their first turn, 22 % in the second, 15 % in the third to the fifth, 3 % later.
- **An army of 200 against 100,** at equal strength and with no reinforcement, keeps 100 today, 134 by equal losses, 175 by the worth of the other, 162 by the bar, 170 by morale. A player who gathers a large army was not simulated.

**What the alliances have to work with,** by the core of eea3acd with no alliance in it: 24 new games of 400 turns, and 24 of 200 turns from turns 650, 800 and 950 of a played game.

| A game                                                                                           | New, 400 turns   | Late, 200 turns   |
| ------------------------------------------------------------------------------------------------ | ---------------- | ----------------- |
| A country is being beaten: its enemies next to it outweigh it twice, and it lost a region lately | 46 times         | 15 times          |
| by how many times they outweigh it, the median                                                   | 5.4              | 5.9               |
| and it is destroyed afterwards                                                                   | 46 %, in 8 turns | 37 %, in 12 turns |
| It has a friendly neighbour, of relations from 40                                                | 32 %             | 55 %              |
| It has a neighbour next to an enemy of it, of relations from 0 and no worse than with the enemy  | 64 %             | 64 %              |
| the strongest such neighbour with it outweighs the enemies                                       | 44 % of those    | 51 % of those     |
| A country of three regions or fewer is outweighed three times                                    | 46 times         | 13 times          |
| and has a neighbour three times as strong at peace with it                                       | 67 %             | 60 %              |
| whose reputation is -20 or better and whom its people like from 20 of 100                        | 19 %             | 47 %              |
| Wars declared                                                                                    | 134              | 36                |
| on a country of a stronger army                                                                  | 68               | 20                |
| on one of an army twice as strong                                                                | 45               | 16                |

- **Help has to come at once:** half of those destroyed are gone within 8 turns.
- **An alliance deters nobody yet:** half of the wars are declared on the stronger country.

**Whom a beaten country would find,** three trial rules counted in the same games, the calls made and nobody joining a war. Every neighbour at peace with the caller may be asked, one a turn for three turns. The relations count from -20 to 40 and against those with the enemy, the reputation of the caller too; the interest is the strength of both against the enemies, from half to one and a half, and never below 0.05.

| What decides               | Calls answered, new / late | Of them the two outweigh the enemies | Of them half as strong or less |
| -------------------------- | -------------------------- | ------------------------------------ | ------------------------------ |
| The relations and interest | 33 % / 36 %                | 78 % / 86 %                          | 5 % / 4 %                      |
| The relations alone        | 64 % / 62 %                | 32 % / 36 %                          | 38 % / 42 %                    |
| The interest alone         | 62 % / 62 %                | 75 % / 82 %                          | 5 % / 4 %                      |

**The alliances simulated,** by a copy of the core of eea3acd that repeats it exactly with them off. 12 new games of 300 turns and 12 of 150 turns from the late turns of a played game, each rule; ± is the standard error. A country outweighed by its neighbours at war with it calls one neighbour a turn, which agrees by the rule decided and goes to war; friends sign a pact by a chance of 1 % a turn; an ally attacked calls its allies. Helpers march into the regions of their ally, defend them with its garrison and attack from them; a turn side by side adds 10 to the relations. In the last three rows the allies of a target lower the chance of a war on it by their share of the strength of its side. The player has no part in it.

New games:

| Rule                                                | Largest country | Countries left | Wars at once | Beaten and gone in 30 turns | Largest chain of allies, of the regions |
| --------------------------------------------------- | --------------- | -------------- | ------------ | --------------------------- | --------------------------------------- |
| No alliances                                        | 16.4 ± 0.8 %    | 27.3 ± 1.1     | 4.7 ± 0.2    | 43 %                        | 16 ± 1 %                                |
| Calls and pacts, the AI does not reckon with them   | 16.0 ± 1.4 %    | 27.4 ± 0.8     | 12.2 ± 0.6   | 21 %                        | 53 ± 6 %                                |
| It does; an alliance fades slowly in peace          | 11.6 ± 0.7 %    | 35.6 ± 0.7     | 6.6 ± 0.3    | 25 %                        | 39 ± 5 %                                |
| It ends with the common war unless they are friends | 12.7 ± 0.7 %    | 33.3 ± 0.6     | 7.1 ± 0.5    | 24 %                        | 41 ± 4 %                                |
| It ends after 20 turns without a common enemy       | 13.8 ± 1.6 %    | 33.3 ± 1.3     | 8.1 ± 0.6    | 21 %                        | 17 ± 2 %                                |

Late turns:

| Rule                                                | Largest country | Countries left | Wars at once | Beaten and gone in 30 turns | Largest chain of allies, of the regions |
| --------------------------------------------------- | --------------- | -------------- | ------------ | --------------------------- | --------------------------------------- |
| No alliances                                        | 23.3 ± 1.7 %    | 19.4 ± 0.6     | 2.7 ± 0.2    | 29 %                        | 23 ± 2 %                                |
| Calls and pacts, the AI does not reckon with them   | 22.9 ± 2.2 %    | 18.3 ± 0.6     | 6.3 ± 0.9    | 24 %                        | 55 ± 4 %                                |
| It does; an alliance fades slowly in peace          | 24.1 ± 2.2 %    | 20.0 ± 0.9     | 3.9 ± 0.4    | 27 %                        | 54 ± 4 %                                |
| It ends with the common war unless they are friends | 19.8 ± 1.9 %    | 20.1 ± 0.9     | 4.4 ± 0.5    | 20 %                        | 49 ± 4 %                                |
| It ends after 20 turns without a common enemy       | 22.4 ± 2.2 %    | 19.9 ± 0.7     | 5.0 ± 0.6    | 17 %                        | 28 ± 2 %                                |

**The alliance without a term, held by the relations,** in the same games. Firm numbers: the alliance adds 1 to the relations a turn up to 20, a turn side by side 10, and an ally leaves only at relations below 20. Soft ones: 1 a year up to 20, 5 a turn side by side, an ally leaves by up to 5 % a turn below 50 and by 0.2 % above, and breaking costs 10.

| Numbers and peace                         | Largest country, new / late | Wars at once | Beaten and gone in 30 turns | Largest chain of allies | Alliances broken a game |
| ----------------------------------------- | --------------------------- | ------------ | --------------------------- | ----------------------- | ----------------------- |
| Firm, each makes peace alone              | 13.2 / 23.1 %               | 5.9 / 4.6    | 30 / 16 %                   | 59 / 62 %               | 1.1 / 0.3               |
| Firm, alone at 15 points of the relations | 12.2 / 25.7 %               | 6.3 / 4.3    | 24 / 21 %                   | 66 / 67 %               | 2.3 / 0.2               |
| Firm, allies make peace together only     | 11.2 / 25.8 %               | 6.0 / 5.3    | 25 / 23 %                   | 56 / 52 %               | 0.8 / 0                 |
| Soft, alone at 10 points of the relations | 10.9 / 21.5 %               | 6.2 / 4.8    | 24 / 19 %                   | 47 / 53 %               | 19.3 / 3.0              |

- **How peace is made moves nothing** beyond the noise, so it is a question of how it plays. A country leaves an ally at war with the enemy by a peace of its own in about every other turn of the whole world.
- **Firm numbers make every alliance for ever;** the soft ones break one in five.

- **Regions won together are few:** 6 to 8 a game of about 250 taken, and in a third of them one of the allies is the country the people like best. One ally alone takes a region whose people like another ally best 13 to 19 times a game. Who of them keeps the region won together moves the balance no further than the noise.
- **Small countries seldom join a large one,** at a chance of up to 20 % a turn for a neighbour of a clean reputation whom the people like from 50: 0.4 times in a new game of 300 turns and 0.5 in 150 late ones where its wars pass on and the large one weighs them, 1.8 and 1.3 where they end. Neither moves the balance beyond the noise, and the joining does not feed the largest country: it took one in at most in every third late game.
- **The chance to join raised five times** gives 2.7 joinings in a new game of 300 turns and 1.5 in 150 late ones, the largest country taking one in every fifth game. The start for the plan.
- **How the AI weighs its target,** with everything decided so far:

| The AI reckons with             | Largest country, new / late | Wars at once | Wars declared | Turns without an event | Beaten and gone in 30 turns |
| ------------------------------- | --------------------------- | ------------ | ------------- | ---------------------- | --------------------------- |
| No alliances, as today          | 16.4 / 23.3 %               | 4.7 / 2.7    | 124 / 28      | 4 / 5 %                | 43 / 29 %                   |
| The allies of the target alone  | 11.1 / 20.7 %               | 6.2 / 4.7    | 79 / 20       | 9 / 9 %                | 22 / 14 %                   |
| The strength of whole countries | 11.1 / 31.0 %               | 3.2 / 2.4    | 46 / 9        | 25 / 21 %              | 32 / 23 %                   |

- **The world does not freeze:** 3 to 8 % of the turns tell nothing in the last three rows, 4 to 5 % without alliances.
- **Helpers seldom fall for it:** 2 to 6 % of them are gone in 30 turns (new games).
- **Side by side makes friends:** of the alliances whose common war ended, 62 % were friends by then and stayed allied (new games).
- **Help out of interest alone is rare:** 7 to 9 % of those who agree, and it changes nothing else beyond the noise.
- **A chain is not a bloc:** each pair of it is allied, not all with all, and a call reaches only the next country.
- **Too many calls are answered** for a turn report: an alliance about every third turn in the whole world. The chances are to be tuned.

## Risks

- **Alliances may feed a bloc.** They do not freeze the world, but chains of them come to hold up to half of it, see the figures. A player with allies was not simulated.
- **The AI has to play every step.** It sends half a garrison at the weakest neighbour and never looks back; with long battles it has to reinforce, withdraw and leave a hopeless attack.
- **Long battles spare the winner.** The loser leaves with a part of its army, so the stronger side loses less than today's subtraction takes. The world of the AI does not mind, see the figures; a player who gathers a large army may, to be watched in the next played game.
- **More on the map.** 247 of 277 regions hold soldiers already; a second and a third army in a region must not cost the map its legibility on a phone.
- **Upkeep, spies and rebellions** reckon with the soldiers of a region as its holder's. Each of them has to choose between the armies in it.
