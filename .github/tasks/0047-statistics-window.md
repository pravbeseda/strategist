# 0047 — The statistics window

**Goal:** the statistics show how the countries move, not only where they stand, and close like every other window of the game.

## Why

The indicators hid in a dropdown, a list of places told nothing of where a country is heading, the window closed by a button at its bottom while the rest of the game closes by a ✕, and a click beside it did nothing. Six layouts were compared on the data of a game of 725 turns; the owner chose the tabs with a chart.

## Scope

**In:** the tabs, the chart, the periods, the lines of other countries, the ✕ and the click beside the window, the same for the settings; the history the chart needs.

**Out:** the level of the army and its tab; the wars on the chart; a chart outside this window.

## Decisions

- **A row of tabs in place of the dropdown.** Each is an icon with the player's place under it, with its name too on a wide screen. More indicators will come, so the row scrolls sideways: up to seven tabs share it equally, more keep the width at which half of the next one shows, faded, and the open tab brings itself into view.
- **A chart over the list.** The player's line and those of up to three countries the player taps in the list, a fourth taking the place of the longest shown; the leader's at first, or the second's when the player leads. Each line ends in the country's flag, so no legend is needed. All the others run grey behind them.
- **Secret indicators show places.** Of the treasury, the army and the espionage the ranking gives the order alone, so their chart draws the places, the first at the top, and no grey lines, which would only cross each other. The places near the top are spread wider.
- **The place is the core's.** `ranking` gives each country its place, equal values sharing one: a tie of welfare is no lead, and a client cannot tell a tie of what is secret.
- **The history is a store of its own.** `GameHistory` keeps a frame a turn: for each country with a region, a number for each indicator, its value where the ranking gives values and its place otherwise, so that the file gives away nothing the window does not. It is stored beside the save and the record, with its own version, so the save keeps its shape and games go on. A game with no history of its own, begun before this, starts one on the turn it is resumed.
- **The older turns thin out.** The last 100 turns are kept in full, of the older ones every fifth. In full, 725 turns took 1.1 MB of a storage that holds about 5 MB with the save and the record; thinned they take a third of that, and a line 300 px wide cannot show more.
- **The last point is now.** What the player does during a turn, a peace or a region given back, moves the list at once, so the chart's last frame is taken from the game, not from the store.
- **Periods:** the last 100 turns, the last 300, the whole game. The ▲ and ▼ beside a country tell how its place moved over the period shown. Turns on which all are equal do not count: a game starts without any culture, and from that shared first place everybody would only fall.
- **Closing.** `closesOutside`, in `dialog.ts`, closes a window on a press that begins and ends beside it, so that a drag that slips off a slider closes nothing. The statistics and the settings take it, with the ✕ in the head. The dialogs that ask something keep their buttons.
- **The icons** of the welfare, the espionage and the reputation are the owner's choice from a page of five each.

## Steps

1. Core: the place in `ranking`; `history.ts` with its start, its next frame, its check on loading.
2. Client: the store of the history in `GameStore`; the chart; the window; the ✕ of the settings; both languages.
3. Smoke tests for the window on both screens.

## Testing plan

- **Core:** shared places; a frame's values and places; the thinning; a history that does not fit.
- **Client:** the tabs, the lines, the periods, the ways to close; the history kept, resumed and started anew.
- **Smoke:** the window on a phone and on a desktop, the chart after turns, closing beside it.

## Risks

- **The storage.** Safari holds about 2.5 million characters for a page. A long game's record is the larger part; a full storage leaves the game unsaved, as before.
