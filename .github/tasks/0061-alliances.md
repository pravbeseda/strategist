# 0061 — Alliances

**Goal:** two countries ally, let each other's armies in and fight side by side; a country that is being beaten calls for help; a small one about to be lost joins a large neighbour. Step 3 of plan 0058.

## Scope

**In:** the alliance, its signing and its end; armies in the land of an ally, on guard and in battle; the calls for help; a separate peace; the spoils; the joining; the AI's part in each; the save, the record and the replay tool; the map, the country's tab, the region panel, the dialog of a march, the turn report, both languages.

**Out:** coins and armies handed to an ally, which the owner wants later; an AI that guards an ally at peace with its enemies, since the AI helps by going to war; commanders (step 4); coalitions and a guarantee of independence (plan 0040); a screen of diplomacy.

## Decisions

The owner's, 2027-01-01; plan 0058 has what was rejected and why.

- **An alliance obliges to help, not to go to war.** Help is a war on the ally's enemy or an army in a region of the ally.
- **On guard without a war.** An army may enter a region of an ally with no enemy in it and stay, at peace with the ally's enemies. Who comes first in a turn decides: an attack by a country at peace with the guard's is dropped if the guard came in before it, and the guard's march is dropped if the attack did.
- **Into a region of an ally where an enemy stood as the turn began** an order declares war on that enemy.
- **An attack on a region guarded since an earlier turn** is a war with both countries, told before the order and paid for in reputation as any war begun.
- **A neighbour answers a call by chance,** from the relations and its own interest. Where the caller is desperate its interest alone may be enough, by a chance of its own.
- **An alliance has no term; the relations hold it.** It warms them turn by turn, fighting side by side warms them much more, and unfriendly acts sour them. With no common enemy an AI ally may leave, the likelier the worse they are. The player leaves by a button at any time. Leaving sours the relations a little.
- **An ally may make peace alone,** at a small price in the relations with each ally it leaves at war with that enemy.
- **A peace is a truce of 8 turns** (the owner's, 2027-01-02, #127). Until it is over the AI declares no war on the other side of it, and neither side comes to the help of another against the other, not even where an alliance obliges it, which ends no alliance. Without it an ally still at war called the country back at once: in the owner's game as Israel a peace with Germany was over as the same turn ended. The player may still attack, and a small country that joins a large one brings its wars with it, a truce of the large one or not. Measured over 12 new games of 100 turns, wars anew within 8 turns of a peace: 248 after 1,094 peaces before, 8 after 1,005 with it; the largest country holds 11.2 ± 0.6 % of the regions (10.8 ± 0.5 % before), 8.2 wars at once against 9.4.
- **A region allies have won** together goes to the one of them its people like best, or else to the strongest in the battle. One that won it alone may give it to the ally its people like best, which warms the relations, or keep it, which sours them a little.
- **A small country about to be lost may ask to join a large one,** which takes over its wars.
- **No request is a dialog at the start of a turn.** It waits as a line in the report and in the country's tab, with what is at stake, and is answered by a button there at any moment.
- **A request waits:** one of a country in danger while the danger lasts, the call of an ally for three turns.
- **Silence and broken words cost relations with the country let down, never the reputation.** From the least to the most: a neighbour's request left unanswered; an ally's call refused or left unanswered, which ends the alliance too; an alliance agreed to on a call, and then no help.

What follows from them, decided here:

- **Saying no to a country that is no ally costs nothing,** so an honest no is better than silence.
- **Three turns to help** after agreeing to a call; then the alliance ends at the highest price. Leaving the alliance meanwhile costs as much, and leaving one whose call waits as much as refusing it. An alliance just agreed to on a call is not left in the same turn. A country has one call or one pledge with the player at a time, and an ally does not leave while it waits for either.
- **Only an attack obliges the allies of the one attacked,** for three turns from its beginning. A war remembers who began it by an attack, and one a country joined to help another obliges nobody, or every helper would bring the allies of the other side with it: built so at first, it gave 10 wars at once in place of 7. Nor does one begun by marching into the battle of an ally, though who marches pays for it in reputation.
- **Who calls tells how things stand,** so the chance to come goes by the armies as they are and not as the spies of the one called see them. By what those see it took the enemies for weaker than they are, and two thirds more came.
- **Only who can get to the war is called** (plan 0062, 2027-01-02): a country next to the enemy, or to a region of the caller that the enemy fights for or is next to. Any other, the player too, is neither asked nor in breach of its alliance: seven helpers of ten never attacked.
- **The player calls** any such neighbour or ally at peace from its tab, against the strongest enemy it may fight, by the button that names it and the chance. One that agrees allies with the player and goes to war at once. An ally that is obliged and refuses ends the alliance; any other refusal, of an ally too, keeps the two from calling each other for 8 turns, as the silence of the player does, but for an attack that obliges. The player's allies are not called by themselves when the player is attacked: that is the player's to do.
- **An AI that comes goes to war at once,** and pays no reputation for it.
- **A country joins as the turn ends,** the player's consent being taken back by a button till then. So the order of what the player does in the turn matters to nothing, and the player commands what it brought from the next turn on.
- **The consent is to the wars that were told.** Where the turn brings the country one more enemy the player is at peace with, it does not join: it asks again, and the report tells why. A peace the player makes with an enemy of it takes the consent back too, since the joining would begin that war anew; the question before the peace tells that.
- **It brings all it has:** its regions with their garrisons and forts, its coins, its armies abroad and its wars, which begin calm where the large country was at peace, oblige nobody and cost no reputation. It may join an enemy of its own ally; a guard whose country and the holder of its region are allies no more by that goes home. The welfare and the culture of the large country become the means of both by their people, its spies are spread thinner as by a capture, and its training stays.
- **Whom it asks:** a larger neighbour at peace with it, with none of its enemies for an ally; the likeliest by the chance below, one a turn. An AI takes it in at once: that the large one weighs the war is in the chance. The player's own country never asks.
- **One request of a country at a time:** a petition takes the place of a call that obliges the player to nothing, and does not come beside one that does or beside a pledge. Nor does an attack on an ally that asks to join bring a call beside its petition: to take it in is the help it asks for. Refused, it may call as any ally attacked. A refusal is free and keeps the two from asking each other for 8 turns, as one of a call; silence costs what it does there. While the player thinks, the country may join another.
- **Four allies of a country at most,** as in the simulation, which keeps the chains of allies in bounds. An ally counts against the four of both.
- **Allies never declare war on each other.** One that wants to has to leave first, and the war is then a betrayal for `BETRAYAL_TURNS`, as after closed borders.
- **An army in the land of an ally** may march on into any region next to it that is its own, of an ally, or of an enemy it is at war with already, since a war with the holder of a region is begun from its own land alone. As from anywhere else, an order begins a war with those who guard the region of that enemy, or who fight the ally it goes to, by the owner's two rules above. Out of a battle it goes into its own region or an ally's. Nobody marches where an ally of theirs would be met as an enemy. It can neither recruit nor disband there. It goes home as the turn ends once the alliance is over or the region has changed hands to a country it neither fights nor is allied with, and from a battle its country has made peace in; an AI's guard also once it shares no enemy with the holder.
- **In battle** the garrison and the guards are one side, as several attackers are: each loses in proportion to its worth, all have the fort, and the garrison alone its own land. A region falls once nobody of them is left or the side leaves. A region without a garrison but with a guard is not empty. Partisans and rebels fight the garrison alone.
- **That a guard stands in a region is known to everyone,** its size to those whose spies see the garrison; the AI takes one it does not see to be as large as a garrison it has never seen.
- **A fort may rise beside an ally's guard,** though not beside any other army.
- **An order dropped** because another army came first is told in the report. A region given to an ally keeps the giver's army as its guard, and no garrison of its own.
- **The AI attacks a guarded region** with its chance of an attack against all who stand there, less the part of the strength of that side the guard's country has.
- **Before it declares a war the AI reckons with the allies of its target,** by the same part. It does not weigh whole countries without allies, which empties every fourth turn.
- **The player's own requests** wait like an offer of open borders and are answered as the turn ends, the chance shown on the button: an alliance in peace, a call for help in a war, one to each country a turn. An AI's offer of an alliance in peace stands for a turn, as its offer of open borders does, and costs nothing to pass over.
- **Peace and open borders alone make no ally:** together they give 35, from which the chance to agree begins; it takes a mission, a shared enemy or a region given back. Only neighbours sign, and an alliance outlives the common border.

## Numbers to begin with

All in one table of the core, to be tuned at one place.

| What                                                        | Number                                                                                                                                                                     |
| ----------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Relations by the alliance itself                            | 1 a year, up to 20                                                                                                                                                         |
| A region kept whose people like an ally best                | −5, and +20 for one given                                                                                                                                                  |
| An AI guards the region of an ally next to an enemy of both | 30 % a turn for each region away from the front                                                                                                                            |
| By a turn of battle side by side                            | 5, up to 60, fading by 1 a year                                                                                                                                            |
| Leaving an alliance                                         | −10                                                                                                                                                                        |
| A separate peace, for each ally left at war                 | −10                                                                                                                                                                        |
| A neighbour's request unanswered                            | −5                                                                                                                                                                         |
| An ally's call refused or unanswered                        | −15                                                                                                                                                                        |
| Agreed on a call, no help in three turns                    | −25                                                                                                                                                                        |
| An AI ally leaves, with no common enemy                     | 0.2 % a turn from relations of 50, up to 5 % at 0                                                                                                                          |
| Agreeing to an alliance in peace                            | a straight line from relations of 35 to a certainty at 50, times what the reputation of the other leaves, squared                                                          |
| An AI offers or signs one in peace                          | 1 % a turn of that chance                                                                                                                                                  |
| A country calls                                             | from its enemies next to it as strong as its side, surely at three times                                                                                                   |
| Trust of the neighbour called                               | relations −20 to 40, those above the enemy's −20 to 20, the reputation                                                                                                     |
| Its interest                                                | both against the enemies, from half to one and a half, 5 % at least                                                                                                        |
| Interest alone, where the caller is desperate               | up to 30 %, from twice as strong enemies to six times                                                                                                                      |
| An AI ally called by one attacked                           | 40 % to 100 %, by both against the enemy from 0.3 to 1.2                                                                                                                   |
| A small country asks to join                                | three regions at most, outweighed three times, a neighbour thrice as strong                                                                                                |
| The chance a turn                                           | the neighbour's reputation −50 to 0, times the people's attitude 0 to 50, times both against the enemies, from half to one and a half; 5 and 10 % of the last two at least |

## Figures

All of the decisions together, by a script on a copy of the core of eea3acd that repeats it exactly with the alliances off; not in the repository. 24 games a cell, ± is the standard error. The player has no part in it, no guard stands at peace, and a region won alone is not given back.

|                                         | New games, 300 turns: today | Decided      | Late turns of a played game, 150 turns: today | Decided      |
| --------------------------------------- | --------------------------- | ------------ | --------------------------------------------- | ------------ |
| Largest country                         | 16.9 ± 0.6 %                | 11.2 ± 0.7 % | 24.4 ± 1.3 %                                  | 21.1 ± 1.5 % |
| Three largest                           | 39.8 ± 0.9 %                | 27.2 ± 1.0 % | 53.1 ± 1.6 %                                  | 48.5 ± 2.2 % |
| Countries left                          | 28.2 ± 0.7                  | 35.5 ± 0.5   | 19.0 ± 0.4                                    | 19.0 ± 0.6   |
| Wars at once                            | 4.4 ± 0.2                   | 6.3 ± 0.3    | 2.5 ± 0.2                                     | 4.6 ± 0.4    |
| Beaten countries gone in 30 turns       | 45 %                        | 23 %         | 35 %                                          | 17 %         |
| Turns without an event                  | 5.5 ± 1.3 %                 | 8.3 ± 1.5 %  | 7.7 ± 1.8 %                                   | 5.8 ± 2.6 %  |
| Largest chain of allies, of the regions | 17 ± 1 %                    | 53 ± 4 %     | 24 ± 1 %                                      | 58 ± 3 %     |
| Alliances at once                       |                             | 17           |                                               | 7            |
| Countries that joined another, a game   |                             | 2.0          |                                               | 1.5          |

## State

- `Relation` gets the alliance as it has the open borders: standing since a turn, or ended or refused in one, kept for the 8 turns in which the two sign no other, and what its years gave. So no list of allies stands beside it.
- `GameState` gets the alliances the player offers this turn and those offered to them, and with step 3 the `calls` that wait for the player's answer, their `pledges` of help, whom they have `asked` and what they have `answered` this turn. A `War` gets the attack that began it, and a `Relation` the turn of the last refusal of help. With step 4 the `petitions` of those who ask to join the player, each with whether they have agreed.
- With step 2 `Relation` gets what the battles side by side gave, and `GameState` the `spoils`: the regions the player has just won whose people like an ally best; `abroad` holds the guards as it holds the attackers.
- All of it is left out of the save and the record while there is none, so their versions stay and a game under way goes on.

## The client

- **The country's tab:** the alliance beside the open borders and the peace, one button for what can be done: offer with the chance, withdraw, accept, leave with a question that tells the price; and a wide one to call for help, with the enemy and the chance. A request stands above all else in the panel of any region of the country, with what it costs to refuse it or to keep silent, the turns left, the place of each army in the world, which everyone may know, and `Help` and `Refuse`. One to join tells the regions, people, soldiers and coins that would come, the wars that would be the player's and how its people like the player, with `Take in` and `Refuse`.
- **The turn report:** a line for each request that waits, each answer, an ally that left, and a country that joined another; it shows the region in need on the map, or answers at once. The button that opens the report again wears the number of requests that wait. Alliances of other countries are not told.
- **The map:** the plate of an ally is light green, as plan 0059 left room for; the order into its land is a green arrow, one that begins a war red. The border of two allies is the green of open borders, drawn double.
- **The dialog of a march** tells every country the order begins a war with.

## Steps

Four pull requests, each of which leaves the game whole. The world is simulated on the built core after each.

1. **The alliance.** Signing in peace, leaving, the relations, no war between allies, the AI that reckons with the allies of its target; the tab, the report, the border and the plates. Nobody is called yet, so until step 3 an alliance only deters and the world is calmer: 3.6 wars at once in new games against 4.4, and 12 % of the turns without an event against 5.5 %; 16 alliances are signed in 300 turns, as in the simulation.
2. **Armies in the land of an ally.** The march in and on, the guard, the battle of several defenders, side by side, the orders that are dropped, the war with both, the spoils and giving a region to an ally; the AI marches to its allies at war with the same enemy. Until step 3 two AI allies seldom share an enemy, so the world is that of step 1. With the calls of the trial added to the built core it gives the figures above: the largest country 11.3 ± 0.7 % in new games and 20.7 ± 2.1 % in late ones, 52 and 35 turns of battle beside an ally a game, and 10 of 17 regions whose people like an ally best given to it.
3. **The calls for help.** The AI calls and answers, the player calls and is called, requests that wait, the price of silence and of a broken word, the separate peace. The built core, 12 new games and 12 late ones: the largest country 9.9 ± 0.5 and 22.0 ± 1.7 %, 7.4 ± 0.5 and 4.8 ± 0.4 wars at once, 25 and 27 % of the beaten countries gone in 30 turns, 4.5 and 5.7 % of the turns without an event, 54 and 19 turns of battle beside an ally a game.
4. **The joining** of a small country, with its wars. The same 36 new games and 36 late ones without it and with it: 2.8 ± 0.3 and 1.7 ± 0.2 joinings a game, the largest country taking one in every second or fifth; its share 11.2 ± 0.5 and 12.6 ± 0.6 % in new games, 22.0 ± 1.5 and 23.6 ± 1.5 % in late ones; the wars, the turns without an event and the beaten countries gone stay within the error. The player is asked about once in three or four games of 200 turns.

## Testing plan

- **Core, test first:** each number of the table at its ends; every order of arrival in one turn, for the player and the AI; a guard at peace, attacked in its first turn and later; a region with a guard and no garrison; the losses of two defenders, and their way out; the spoils with and without a favourite; a request that runs out, is refused, agreed to and not kept; a joining with a war the large country has already, and with its ally among the enemies.
- **The save and the record:** with none of it, with all of it and malformed; a game begun on `main` goes on; a record of a game with alliances replays to the same state.
- **The world:** 24 new games and 24 late ones agree with the figures above within their error once step 4 is built.
- **Client and smoke:** on both screens: an alliance offered and signed, an army into the ally's region and into its battle with the war told before, a request looked at on the map and then answered.

## Risks

- **Chains of allies hold half of the map.** Only direct allies are called, so no world war followed in the simulation. The first knobs are the four allies and how fast an alliance warms.
- **A player with allies was not simulated:** a strong one may use them as a shield, or gather four large ones. The next played game tells.
- **Requests may come too often** for a player with many weak neighbours. By a script that only mans its borders and makes peace, a middling country is called 1 to 9 times in 200 turns and Germany 15 to 27, and a call waits for 7 turns on average.
- **A third and a fourth plate** in a region on a phone: where the column does not fit, the mark stands alone, as today.
