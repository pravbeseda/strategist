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
- **The report is told again after a restart by playing the turn again.** The last turn, as the player ended it and as it left the game, is stored beside the game and its record, about 50 to 120 KB; on resuming, `endTurn` plays it once more, about 20 ms on a computer, and gives the same turn, since the seed decides every chance. Rejected: the report lost with a restart (a break is when the last turn is forgotten, and a phone often ends one by restarting the game), storing the report itself (a check of every part of its shape on reading), replaying the record (all the turns of the game for the last one).
- **A turn that no longer ends as it did is not told.** The turn played again must leave the whole state that was stored with it, and be the game's by its country, turn and seed. A build with other rules can miss that, and the button then waits for the next turn. Rejected: comparing the seed, the owners and the garrisons alone (with the chances of a rebellion and of peace doubled they matched on 150 turns of 150, and the report was wrong on 120 of them), telling a turn only on the build that played it (every update would drop the report, also one that leaves the rules alone).
- **A resumed game starts with the report closed.**
- **The dialog that ends the game offers the report as well.** It opens once the report is closed, and covers the turn bar with its button. `Turn report` there puts the dialog aside until the report is closed again. Rejected: a finished game that resumes with its report open (without a restart the report would stay out of reach, and it would open at every start).

## Implementation steps

One pull request: checks green, self-review, `/ali-review-pr-duo`, then the owner merges. This plan is committed in it.

### Step 35.1 — The button

- Client: `GameStore` keeps the last report apart from whether it is open, stores the last turn and tells it again on resuming; the button in `TurnBar`; the icon in `icons.ts`; the button in `GameOverDialog`.

### Step 35.2 — Wide chips

- Client: a chip of the report wider than the card, as `Великобритания ⚔ Франция` on a 320 px screen, moves its second country to a new line instead of being cut off.

## Testing plan

- **Client (unit):** the report opens again once closed, until the next turn or a new game; after a restart it is closed and can be opened, whatever the player has ordered since; there is none when nothing was stored, or what was stored does not fit, is of another game or turn, or no longer ends as it did; the button is disabled without a report, and tells whether it is open; the dialog that ends the game makes way for the report and comes back, and offers none when there is none.
- **Smoke, web (Playwright):** the button opens and closes the report of an attack, and opens the report of a capture after a reload; the report of the turn that won the game opens again from the dialog.
