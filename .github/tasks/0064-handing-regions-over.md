# 0064 — Handing regions over, and countries that rise again

**Goal:** who holds a region may hand it to those it belongs to, and a destroyed country may come back.

## Scope

**In:** liberation; handing a region over, by the player at any time and by the AI as it takes one; the return of a destroyed country, by a handover, by partisans or by rebels; the attitudes out of the region panel; the record.

**Out:** the nations in place of the attitudes in partisans, own land and the rebellions for countries that live (the owner: "we leave the logic for now and look at it again later"); a region as the price of a peace; an AI that hands over what it has held for long.

## Decisions

The owner's, 2027-01-02:

- **Every region belongs to its first owner for good,** by the scenario (`World.ownership`). It is shown nowhere.
- **Taking a region of one's own by it is a liberation,** in the report and in the dialog of a march, and costs no reputation, whomever its people like.
- **The holder may hand a region over** to its first owner, or to any country whose nation is at least 30 % of its people.
- **A destroyed country may get a region too,** and lives again. So it does when partisans or rebels win one for it.
- **A region rebels for a destroyed country by its nation:** from 30 % of the people, with a chance of 3 % a turn times its part. Rejected: by the attitude, which the panel tells no more; partisans alone, which bring a country back once in five games.
- **The garrison goes with the region,** so that a country that rises again has an army. In a region handed to an ally the army stays on guard, as before. Rejected: a slider for the soldiers to leave; all of them going home, which leaves the region to whoever comes first.
- **The AI hands over too,** as it takes from another a region whose first owner is a third country: to one that lives by the chance of `aiGivesBack`, 5 to 60 % by their relations and never at war, to one destroyed by 25 %.
- **The region panel tells no attitudes.** They get mixed up with the nations. The influence map and the lines of the report stay.

What follows from it, decided here:

- **The player hands over at any time,** but not their last region, not one that is fought for, and not to an enemy. Who waits for a region that has just joined the player, or was just won for an ally, may get it while it is fought for too, as before, since it resents that it is kept. The button for a region that has just joined them, or that they have just won for an ally, stays where it was; the others stand under the nations in the people's tab, and in the report under a region just won.
- **A handover adds 20 to the gratitude of the two,** as giving back did, and the people like the giver half as well, so that they do not rebel back at once. A region that has just joined the player or was won for an ally and goes to a third country costs what keeping it costs, at once.
- **Of a rebellion for a country that lives and one for a destroyed country the likelier is rolled.** One that has begun goes on while its country is the favourite and lives, or has its 30 %.
- **Partisans rise for a destroyed country** in the four turns after a capture, so a country that loses its last region may have it back in the same turn.
- **A handover ends the rising of the people** after a capture, whoever gets the region.
- **The record tells what the player had done by each handover** in the turn: the peace made, the calls answered, the alliances left. The guard and the grievances hang on it, and the replay plays them in that order.
- **A country that rises again** has the coins and the levels it fell with, in the very turn it loses its last region too, no wars and no relations but with who brought it back, or whom its rebels beat.
- **A rebellion that brings a country back is never given back.**

## Simulated

A copy of the core of 4f56edb, 12 new games of 200 turns without an active player, 6 for the rows marked *; 51 countries begin:

| Rule                                      | Countries that rose again | Countries left | Largest country, regions |
| ----------------------------------------- | ------------------------- | -------------- | ------------------------ |
| Today                                     | 0                         | 37.2           | 31.0                     |
| Partisans alone *                         | 0.2                       | 38.5           | 30.5                     |
| By the attitude, 12 % by the gap          | 8.5                       | 41.7           | 29.5                     |
| **By the nation, 3 % by the part**        | 10.6                      | 43.6           | 26.5                     |
| By the nation, 6 %                        | 14.8                      | 44.9           | 27.9                     |
| By the nation, 12 % *                     | 21.3                      | 47.2           | 28.0                     |
| **By the nation, 3 %, and the AI's 25 %** | 12.0                      | 44.2           | 26.6                     |
| The same, the AI's 60 %                   | 11.6                      | 43.5           | 27.0                     |

The built core over 18 games: 14.3 countries rose again, 44.8 are left, and the largest holds 26.1 regions; the AI handed 5.4 regions a game to a first owner that lives and 2.6 to one destroyed.

On the copy, with the AI handing over, 9.5 regions a game go to a first owner that lives, and 2.8 to one destroyed.

## Implementation steps

One pull request, tests first:

1. **Core.** `handover.ts` with who may get a region and the handover; `mayRebel` and `rebelsOf` by the nation too; the partisans of a destroyed country; `conquestCost` by the first owner; the AI's handover, `Turn.handed` and `Turn.revived`; the record's recipients; the replay tool.
2. **Client.** The buttons and their questions, the liberation in the report and the dialog, the countries that rose again in the report, the attitudes out of the panel, both languages.

## Testing plan

- Core: every refusal of a handover and each kind of recipient; the garrison passed on and left on guard; a country brought back by each of the three ways; the likelier rebellion; the reputation of a liberation; the record of a handover to each of two claimants; a save after one.
- Client: each button with its question, the liberation in both places, no attitudes in the panel.
- A simulation of the built core against the table.

## Risks

- **A region taken may be handed over for 20 points of relations each,** up to 50 in all: a cheap friend for a conqueror. If a played game shows it, the points are the knob.
- **Long after a conquest the rebels come for a country long gone,** up to some 130 turns, until its nation is below 30 %.
