# 0060 — Battles over several turns

**Goal:** an army enters the region of an enemy and stays in it, and the region is fought for turn by turn. Step 2 of plan 0058.

## Scope

**In:** the armies of others in a region, the battle, reinforcement, withdrawal and peace; the AI for each of them; the save, the record and the replay tool; the map, the region panel, the turn report, both languages.

**Out:** commanders (step 3); allies in a region (step 4), though the state has room for them; any change of partisans and rebels.

## Decisions

The owner's, 2026-12-31, are the first four; plan 0058 has what was rejected and the figures.

- **Equal losses.** As a turn ends, once every order has run, both sides of a battle lose the same worth: a quarter of the mean of the two, and no more than the weaker has. Soldiers are rounded up. A side leaves once the other is worth three times as much, for a region of its country next to it; with none, it fights to the end.
- **A contested region pays no taxes and its fort does not rise.** It gives recruits, its fort defends, and its trade goes on. The fort waits until every foreign army has left, one freed by a peace too, or a peace broken in its own turn would raise it in the middle of a siege.
- **Partisans and rebels fight within one turn,** after the battles of the armies and apart from them.
- **A war may end during a battle once the assault has stalled:** a turn counts as calm unless the attacker is worth more than the defender as it ends. An assault of the player's keeps the calm, as a region they take does: the country that is losing agrees to peace.

What follows from them, decided here:

- **The armies of others stand in a field of their own,** `abroad`, by region and country, and `army` stays what the holder has there. The rule needs no other memory. The save leaves `abroad` out while it is empty, as `disbanding`, so its version stays and a game under way goes on.
- **An empty region is taken at once,** as today, its fort whole. One taken from a garrison loses its fort, even if the garrison got away.
- **An order into a battle reinforces it,** from either side, and counts from the same turn. **An order out of a region where the player's army stands abroad is a withdrawal:** only into a region of theirs next to it, all of the army or a part. The garrison of a contested region may march as today; if all of it goes, the region falls.
- **Those who leave** go to a region next to it that is not contested if there is one, then to the one with the most soldiers. An army that peace or a change of the holder sends home with none next to it goes to the nearest of its country.
- **After the player's peace an army leaves as the turn ends** (the owner, 2026-12-31), and does not fight meanwhile: by the order of withdrawal the player gave it, before the peace or after it, and otherwise by itself as above. So what a turn leaves does not depend on the order in which the player made their moves in it, which a record does not keep. Rejected: leaving at once, which would have the record keep that order. The orders run first, then those at peace leave, then the battles are fought. So where the player breaks the peace in its own turn, the army has not left yet and fights on (the owner, 2026-12-31): a peace is no way to clear a region of an enemy and attack them at once.
- **Several attackers** share the losses by their worth. The region goes to the one worth most; those at war with it fight on, the others go home.
- **A country with one region** collects no taxes while it is fought for, so without coins its army deserts. The simulation has this in it.
- **The player reads the odds:** in the panel of a region that is fought for, and in the dialog of a march into a battle whose garrison they see. While they pick where to march, the panel folds its facts, which covered the next region on a phone.
- **The army abroad is an army:** upkeep, training, the ranking and desertion count it. It can neither recruit nor disband there.
- **The column** has the whole plates where its corners lie in the region too, the short ones where these have room, and the mark alone elsewhere. The player's enemies stand below the mark, whoever holds the region and whether or not the player fights there; where none of the armies is an enemy, or all are, those who attack do.
- **Who sees the garrison sees the armies beside it,** and both sides of a battle see each other. The mark of a battle shows to everyone.
- **The AI** decides each by a chance, through `between`:
  - the odds of an attack count its army already there;
  - a region next to a battle for one of its own sends what it can, the likelier the more that saves it, and nothing where it holds anyway;
  - an army abroad leaves a battle, surely below odds of a third and never from even ones, nor one its country reinforces in the same turn;
  - the garrison of a contested region stays, and the armies in it count whole in the soldiers it needs.

## Figures

All of the decisions together, by a script on a copy of the core of 795ea1b, not in the repository; ± is the standard error.

|                                                      | Largest country, today | Decided      | Three largest, today | Decided      |
| ---------------------------------------------------- | ---------------------- | ------------ | -------------------- | ------------ |
| New games, 400 turns (48 and 32)                     | 18.0 ± 0.7 %           | 16.4 ± 0.7 % | 42.3 ± 1.2 %         | 39.3 ± 1.4 % |
| A played game with large empires, 200 turns (36, 36) | 27.8 ± 1.4 %           | 29.0 ± 1.4 % | 55.6 ± 1.6 %         | 57.0 ± 1.6 % |

Of the battles in new games 61 % end in their first turn, 22 % in the second, 15 % in the third to the fifth and 3 % later.

**The core as built** gives the same within the error: the largest country 16.5 ± 0.6 % and the three largest 39.9 ± 1.1 % in new games, and battles of the same length. In the played game, over 72 runs each, the largest holds 28.0 ± 0.9 % against 27.7 ± 1.0 % on `main`, and the three largest 55.5 ± 1.0 % against 55.6 ± 1.0 %.

## Steps

Two pull requests, each of which leaves the game whole.

1. **The armies abroad, with no change of the rules.** `abroad` in the state, the save, the totals, the desertion and the way home; the column of plates and the mark of a battle on the map; the armies in the region panel. No rule puts an army there yet, so a game plays to the same state as on `main`.
2. **The battle.** The turn, the orders to reinforce and to withdraw, taxes and forts, peace, the AI; the odds in the dialog of a march; the turn report, with a battle that goes on; the reason why an enemy does not agree to peace.

## Testing plan

- **Step 1:** 200 turns of four seeds, 100 turns from three late states of a played game and the owner's record, as far as `main` replays it, give the same states as on `main`. Core: the save with armies abroad, without and malformed; upkeep, desertion, the way home. Client: the column, the sides, the mark, a region with no room for it.
- **Step 2, core, test first:** the losses, the rounding, the three to one from both sides, with nowhere to go; several attackers; an empty region; reinforcement and withdrawal; the garrison that marches out; a rising in a contested region; taxes and forts; peace refused and agreed; each choice of the AI at its ends.
- **Step 2, the world:** the built core run as the copy was, 32 new games and 36 late ones, has to agree with the figures above within their error.
- **Step 2, client and smoke:** a battle over two turns on both screens, reinforced, then withdrawn from; its rows in the report.

## Risks

- **A player who gathers a large army** loses less than today: 200 against 100 keep 134 and not 100. The simulation has no such player; the next played game tells.
- **Large empires late in a game:** a rise of the largest by less than 3 points would not show in 72 games. The first knob is the quarter, then the three to one.
- **The report grows** by a row a turn for each battle that goes on.
- **A second and a third plate** in a small region on a phone: where the column does not fit, the mark stands alone.
