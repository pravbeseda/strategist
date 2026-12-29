# 0054 — The budget over the turns

**Goal:** the player sees where their income comes from and where it goes, turn by turn.

## Why

The treasury card tells the budget of the turn being played alone. In the owner's game as Romania the income fell from 1,263M coins on turn 899 to 739M on turn 1029, and the owner blamed the army. Taxes made 499M of the 524M lost, and the army's upkeep grew by 41M: nothing in the game told either. On 2026-12-28 the owner asked for the whole income as a chart split into coloured bands, and then for what the income is made of too.

## Scope

**In:** the budgets of the turns in the history; a tab of the statistics with their chart and their numbers; the budgets of a game begun before, from its record.

**Out:** what recruits and forts cost, which the savings pay and not the income; the trade by country, which the treasury card lists; the budgets of other countries, which are secret; the wars on the chart.

## Decisions

The look is the owner's choice from live pages on the data of that game.

- **Bands in coins, in a tab of the statistics,** the first one and open at first. Rejected: a line of the income over bands of 100 %, columns of several turns, and a low chart in the treasury card.
- **A mirror.** What came in is stacked up from the middle, what went is stacked down, on one scale. Rejected: a switch between the two sides, and two charts one under the other.
- **Both sides are equal,** since what is left goes to the treasury, a band as well. When the shares spend more than the budget, the lower side is the longer one, and what lies beyond the line of the income was paid by the treasury.
- **Sanctions are neither income nor spending.** The bands of the taxes and the trade show what came in after them, each less the same part, and a hatched outline above shows what was withheld. The treasury card counts both before the sanctions, so on such turns the two differ. Rejected: a band among the spending, a deduction as in the card, a mark on the turns.
- **The numbers are of one turn:** the one under the pointer, else the one pressed last, or the one being played, as the treasury card plans it. A press is kept as the number of its turn, so it stays while past turns are restored, and a period without that turn tells the one being played; the tab forgets it once left. Percents are of what came in. The keyboard moves the turn pressed as on a slider. What was withheld, or paid by the treasury, is told only on a turn with any; a line without coins in the whole period is left out.
- **The bands wear the colours of the treasury card's tiles.** Their order keeps neighbours apart for the colour-blind: culture beside welfare, or training beside it, would not.
- **The core tells what was paid.** `Turn.paid` is the budget `endTurn` used, after the battles; one worked out before the turn would miss the regions taken in it. Of a turn that ends in desertion it leaves out what the deserters were owed: nobody paid that.
- **The history holds it.** A frame has the player's budget of its turn once the turn has ended, eleven numbers to six digits, optional, so `HISTORY_VERSION` stays and the histories of games under way go on. It adds 29 KB to the 334 KB of that game's history.
- **The past comes from the record** (step 2), over a chart that begins empty in a game under way. The record plays the same game again, so what it gives is exact. It gives whole frames, so a history that was lost comes back too.
- **Only what today's rules play to the same end counts.** A seed tells that a turn drew as many chances as before, not that it paid the same coins, so a part of the record also has to end with the people and the coins the next part begins with. The past begins after the last part that does not, so the chart has no gap to draw a line over. Both parts of the owner's game pass.
- **In a worker.** The 1,029 turns take 24 seconds in Chrome and in the desktop app on a Mac. In slices between frames they would hold up the map of a phone for minutes; in a worker the game goes on, and the tab tells the percent done. The turns ended meanwhile stay.
- **Once.** The history remembers that its past was sought, whatever came of it. A page closed before the end starts it again.

## Steps

1. **The tab:** the core and the client, for the turns played from then on.
2. **The past:** a game whose history lacks turns or budgets gets them from its record, once, while the player plays on.

A pull request each.

## Testing plan

- **Core:** the budget a turn paid, after battles and after shares gave way; a frame with it, without it and malformed.
- **The past:** the frames of a record over two builds, a part other rules played, a start that does not fit; turns ended, or a new game begun, while it is sought.
- **Client:** the bands, the line of the income, the outline of the sanctions, a turn the treasury paid for; the numbers of the turn being played and of the one pointed at; the periods.
- **Smoke:** the tab after a turn on both screens; that it fits a phone of 320 by 640; a past restored by the worker.

## Risks

- **The time on a phone** is not measured; the game stays quick meanwhile, but the phone warms up for longer than the Mac's 24 seconds.
- **Eight tabs** scroll sideways: the reputation is half in sight at first.
