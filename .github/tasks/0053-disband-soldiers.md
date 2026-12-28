# 0053 — Disbanding soldiers

**Goal:** the player may send soldiers of a region home, to the people they came from.

## Why

An army shrinks today only in battle or by desertion from an empty treasury. In the owner's game as Romania, on turn 1030, 13.2M soldiers cost 169M of the 737M coins collected a turn, 23 % against 10 % on turn 900, and nothing could be done about it. The owner asked on 2026-12-28 for a button and a slider, as recruitment has.

## Scope

**In:** the order, what it does in the turn, the save, the game record and the replay tool; the button, the dialog, the line in the region panel and in the army card, both languages.

**Out:** the AI, which keeps its army as before; a disbanding for the whole country at once.

## Decisions

- **By region, as recruitment (the owner's),** over a slider for the whole army in the treasury card, which would thin the borders in danger as much as the quiet ones, and over both. In that game 20 regions hold 70 % of the army, so cutting it by a third takes about 20 dialogs. If that proves too many, the slider for the whole army comes next.
- **The soldiers go home to the people of the region they stand in,** as deserters do.
- **It costs nothing.** A new soldier costs 1,000 coins, what 78 turns of a soldier's upkeep cost in that game, so disbanding and recruiting back is a loss already.
- **No limit a turn:** the whole garrison may go, save the soldiers ordered out. A march may not take the soldiers being disbanded.
- **They leave as recruits join,** before the battles, so the budget of the same turn keeps the smaller army, and the region is defended by those left.
- **The training of the others stays as it is.** The soldiers go home before the recruits join, so these thin the level of a smaller army.
- **A region either recruits or disbands:** each order takes the place of the other.
- **The dialog tells the upkeep before and after,** the reason to disband. It is the recruitment's dialog in a second mode.
- **One function applies both** (`mustered`, which was `withRecruits`), so the treasury card, the shares, the partisans' and the rebels' odds count the soldiers disbanded without being told of them.
- **The versions stay.** The save and the record leave `disbanding` out while it is empty, so a game and a record of an earlier build still fit. The owner's record replays to the same state.

## Figures

The owner's game played on from turn 1030 by a script, 120 turns, 6 seeds a row; half of every garrison disbanded on the first turn.

|                               | Regions | Collected a turn |
| ----------------------------- | ------- | ---------------- |
| Peace at once                 | 113     | 1,795M           |
| Peace at once, half the army  | 112     | 1,850M           |
| Wars left open                | 48      | 2M               |
| Wars left open, half the army | 28      | 1M               |

Disbanding is a saving, not a rescue: that game lost its welfare to wars left open.

## Steps

One pull request: core with the save and the record, the client, the replay tool, the smoke test.

## Testing plan

- **Core:** the most a region may disband, with orders and without; the order replaced, cancelled and refused; recruitment and disbanding in each other's place; the turn: the people, the garrison, the budget, the training, the battle; the save and the record with it, without it and malformed; a region given back.
- **Client:** the button, the dialog in both modes, the line with its ✕, the army card.
- **Smoke:** a disbanding ordered and carried out, on both screens.

## Risks

- **A border thinned by mistake.** The dialog tells the garrison and the upkeep, not the danger; the order can be cancelled until the turn ends.
- **Four buttons on a phone** take two rows in the region panel.
