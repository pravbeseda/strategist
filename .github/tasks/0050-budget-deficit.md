# 0050 — A budget that may run a deficit

**Goal:** a share of the budget moves alone, and the player may spend more than a budget as long as the treasury pays for it.

## Why

Plan 0049 kept the rule of plan 0045: a share that grows past what is left takes from the others in proportion, and locks hold the ones that must not move. The owner asked on 2026-12-26 to drop the taking altogether, and to let the income go below 0. In the owner's game as Bulgaria the treasury had grown to 616M coins with nothing to spend them on.

## Scope

**In:** the rule of the player's shares, what a turn does when the treasury runs out, the treasury card, the turn report, the replay tool.

**Out:** the AI. Its shares keep to one budget by `withShare`, and it plays as before.

## Decisions

- **A share moves alone (the owner's).** What it takes comes from what is left for the treasury, and then from what the treasury holds. Once neither pays for the next turn, + does nothing. `mostShare` gives the end; the recruits and the forts ordered this turn are counted off first.
- **A share is a whole budget at most,** so its bar still shows it, and all of them together come to 400 % at most.
- **The locks go (the owner's).** Nothing moves a share any more but its own buttons. With them goes the way back of plan 0049: − after a stray + undoes it by itself.
- **When the treasury cannot pay for a turn, the shares give way until the income is 0 (the owner's):** welfare first, then culture, then the training of the army, by whole percents. Only when the army alone costs more than is collected do soldiers desert, as before. What the treasury still holds, less than the deficit of a turn, stays there.
- **The spies' share never gives way.** The owner's order leaves it out, and it never has to: alone it is one budget at most.
- **The shares stay lowered** until the player raises them, and the next turn begins with them. The turn report tells each one, "Welfare 60% → 40%", since a share that moved on its own was the complaint behind plan 0049.
- **The record keeps what a turn left of the shares** (`RecordedTurn.sharesLeft`, the owner's), only for a turn that lowered them. The start of the turn is read from it and not from the report, which is lost when the storage is full or the rules change with an update.
- **An army that costs more than is collected leaves no budget,** so the shares cost nothing then, as before, and the treasury pays the army alone.
- **The versions stay.** Shares of 100 % in all at most play as they did, and `sharesLeft` may be left out, so a save and a record of an earlier build still fit.

## Steps

One pull request.

1. Core: `withinBudget`, `mostShare`, the income below 0, the turn; `withShare` without locks.
2. Client: `SharesStore`, the tiles without locks, the report; both languages. The replay tool.
3. Smoke tests on both screens.

## Testing plan

- **Core:** the order the shares give way in; the end a share stops at, by the savings; a deficit paid, paid with the last coin, and not paid; no soldier deserts while a share spends anything. Six worlds of 120 turns end the same as before the change.
- **Client:** + with an empty treasury and with a full one; the negative income; the start of the turn after the shares gave way, also once the app is opened anew; the report in both languages.
- **Smoke:** a deficit over two turns until the shares give way.

## Risks

- **A hoard now buys levels fast.** Four shares of 100 % spend four budgets a turn. Watch in the next played game whether a rich country gets too strong.
