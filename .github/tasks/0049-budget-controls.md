# 0049 — Budget controls that hold still

**Goal:** a share of the budget can be moved by a single percent on a phone, no stray touch upsets the others, and the player sees what they have changed this turn.

## Why

In the owner's game as Bulgaria (323 turns on build 84934d8) the sliders of plan 0045 were what got in the way. On a phone 390 px wide a percent is 3 px of a slider. One tap in the middle of the espionage slider turned welfare 14, espionage 0, culture 71, training 15 into 7, 50, 36, 7, and espionage back at 0 left the others at 7, 36, 7. Nothing told what the shares had been, or how to keep what goes to the treasury.

## Scope

**In:** the shares in the treasury card: buttons, locks, the start of the turn, the undo, the look of a line; the rule of `withShare` with locks.

**Out:** the sliders of recruiting and of moving soldiers; what the shares do; the AI, whose shares keep their rule.

## Decisions

- **− and + in place of a slider.** Each moves the share by a percent, and keeps moving it while held, faster after a while. A press counts when it is let go, so that scrolling the card from a button changes nothing, and a hold that turns into scrolling puts the share back. The bar between them only shows the share; the keyboard and a screen reader still move it as a slider.
- **The rule of plan 0045 stays, with a lock on each line and on the treasury (the owner's choice).** A share that grows takes from what is left for the treasury first, then from the other lines in proportion; what is locked keeps its percent. With the treasury locked a share that falls gives to the other lines in proportion, since the treasury may not take it. Rejected: a share that grows from the treasury alone, and from one line the player marks. (Dropped with plan 0050, which took the first of the two, and with it the locks and the way back.)
- **The way back is the way there.** As long as the player moves one line, the others are worked out from where they stood when it began, over any number of presses, so that − after a stray + gives the percents back to the lines they came from. Another line, a lock, the undo or the next turn begins anew.
- **The start of the turn stays in sight:** a mark on the bar, "was 71" beside a share that has moved, and one button that puts all the shares back. The shares a turn began with are those the record's last turn ended with, so the save keeps its shape.
- **A line tells its level now and what a turn adds,** beside the level its share holds in the end.
- **The locks belong to a game.** They are kept beside the language and the theme with the seed the game's record began with, and a game of another seed starts with none.
- **A grey tile for each line, with an icon and a bar in the line's own colour (the owner's choice).** Rejected: the same tile without a colour; a coloured background for each. The icons are those of the statistics.
- **A closed padlock changes its colour, not its button's background (the owner's):** yellow on the dark theme, the blue of whatever is switched on in the light one, where yellow hardly shows.
- **On a narrow screen the card ends above the turn bar** while it holds the shares, which are set turn by turn. The other two cards still reach the bottom of the screen.
- **The treasury's tile stays at the bottom of the card while it scrolls,** since every other share takes from it.

## Steps

One pull request.

1. Core: the locks of `withShare`.
2. Client: `SharesStore` with the locks, the way back and the start of the turn; `ShareTile`; the treasury card; both languages; the padlocks.
3. Smoke tests on both screens.

## Testing plan

- **Core:** a locked line and a locked treasury keep their percents, whatever moves; the sum; the ends a share stops at.
- **Client:** a press, a hold, a press that turns into scrolling; the way back; the locks kept, and dropped by another game; the undo; the numbers in both languages.
- **Smoke:** the buttons and a lock on both screens; the card on a phone 320 px wide.

## Risks

- **The card is taller:** 930 px on a screen that shows 711 of them, where it all fitted before, so the last tiles take a scroll.
