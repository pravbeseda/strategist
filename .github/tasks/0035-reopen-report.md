# 0035 — Read the turn report again

## Goal

Let the player open the report of the last turn again once they have closed it, also after a restart of the game.

Until now closing the report dropped it, and a reload lost even an open one.

## Scope

**In:** a button in the turn bar that opens and closes the report of the last turn; the report kept until the next turn ends, and told again when a stored game resumes.

**Out:** the reports of earlier turns, new facts in the report.

## Design decisions

The owner chose each of these on 2026-12-16, the icon from eight candidates on a picker page.

- **A button of its own, left of the turn number.** Rejected: a tap on the turn number itself (nothing tells that it can be tapped, and it lies against `Next turn`, where a slip ends the turn for good). The bar grows by 40 px, to 277 px at turn 128 in Russian, and fits the 296 px a 320 px screen leaves it.
- **The icon is `scroll-unfurled` by Lorc**, for a dispatch. Rejected: a newspaper, an envelope, a herald's trumpet, a clock running back (it reads as undoing the turn) and others.
- **The button is filled while the report is open**, as the numbers of the country bar are, and pale and disabled when the last turn had nothing to tell or none has ended.
- **The report is told again after a restart by playing the turn again.** The game as the player ended the turn is stored beside the game and its record, about 26 to 60 KB; on resuming, `endTurn` plays it once more, about 20 ms on a computer, and gives the same turn, since the seed decides every chance. Rejected: the report lost with a restart (a break is when the last turn is forgotten, and a phone often ends one by restarting the game), storing the report itself (a check of every part of its shape on reading), replaying the record (all the turns of the game for the last one).
- **A turn that no longer ends in the stored game is not told.** The country, the turn and the seed must match, and so must the owner and the garrison of every region, which nothing the player does within a turn changes. A build with other rules can miss that, and the button then waits for the next turn.
- **A resumed game starts with the report closed.**

## Implementation steps

One pull request: checks green, self-review, `/ali-review-pr-duo`, then the owner merges. This plan is committed in it.

### Step 35.1 — The button

- Client: `GameStore` keeps the last report apart from whether it is open, stores the last turn and tells it again on resuming; the button in `TurnBar`; the icon in `icons.ts`.

### Step 35.2 — Wide chips

- Client: a chip of the report wider than the card, as `Великобритания ⚔ Франция` on a 320 px screen, moves its second country to a new line instead of being cut off.

## Testing plan

- **Client (unit):** the report opens again once closed, until the next turn or a new game; after a restart it is closed and can be opened, whatever the player has ordered since; there is none when nothing was stored, or what was stored does not fit, is of another game or turn, or ends with another owner or garrison; the button is disabled without a report, and tells whether it is open.
- **Smoke, web (Playwright):** the button opens and closes the report of an attack, and opens the report of a capture after a reload.
