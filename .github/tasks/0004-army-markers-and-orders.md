# 0004 — Army markers and orders

## Goal

Put the armies on the map and give the player the first command: the player picks a country and moves its soldiers between its regions, one turn at a time.

## Scope

**In:** army markers on the map, the player's country, the move order (a detachment of chosen size to a neighbouring region of the player's country, carried out at the end of the turn).

**Out:** combat and war, entering foreign regions, sea crossings, other countries acting (AI), dragging markers, recruitment and losses, per-country militarisation.

## Design decisions

- **Plan 0003 is superseded where it says markers will be "clicked and dragged":** orders are given with a button and a tap, below. Plan 0003 stays as written.
- **A marker is a plate with the region's army, abbreviated** (`14K` / `14 тыс.`, `Intl.NumberFormat` compact notation in the active language), of a constant on-screen size, like the border widths, at the region's interior point. That point is the one with the most room for a plate: of the middles of the spans on a few rows across the region, each centred on its column too, so a region whose box centre lies near its edge (Moravia) still holds its plate well inside. The region panel keeps the exact number. A region without soldiers shows no marker. The renderer takes ready labels per region (`setMarkers`), so it stays free of languages and number formats.
- **Markers show once the map is zoomed in, where a region is larger on screen than its marker.** Below twice the starting zoom (`MARKER_ZOOM` in the map view) the map is an overview and shows no markers. Past it, the room is the cross the region leaves around the interior point, horizontally and vertically, so large regions show their armies first and small ones as the player zooms further. The selected region always shows its marker, at any zoom. Markers of every country are shown. The owner added the overview scale after seeing the first version of step 4.1: with the room rule alone, the starting view carried about 180 plates, numbers nobody reads at that scale. The threshold follows the starting zoom, so the starting view is an overview on every screen. Rejected: every marker always (277 plates cover the map on a phone), the room rule alone (the starting view is a field of numbers), a zoom threshold alone (small regions overlap past it), an absolute scale of 0.5 CSS pixels per kilometre (the first try: a 2560 px wide window starts just below it, and a wider one shows every plate at the start).
- **The player picks a country** at the first start and after New game: the map switches to a choosing mode with the hint `Choose your country` / `Выберите страну`; a tap highlights the whole country of the region's owner, and the panel shows the country with `Play` / `Играть`. A `Random` / `Случайная` button picks a country as a tap would, and pressing it again picks another. The pick is a choice in the client before the game, not a game mechanic, so it uses the platform's randomness and the core stays deterministic. The player commands only their country's armies; other countries do nothing. Rejected: a list of countries in the New game dialog (about fifty rows on a 320 px screen, and the player does not see where a country lies), a random country with a switch in the menu (the player does not choose, and randomness arrives before a mechanic needs it), a country fixed by the scenario.
- **Choosing in detail (step 4.2).** A tap dims every other country rather than outlining regions: the renderer gets a focus on a set of regions, which step 4.3 reuses for the targets of an order. `Random` picks among the countries with equal chances, never the one already chosen, and centres the map on the whole country, zooming out only as far as it needs (`showRegions` in the renderer); a country picked by a tap is on screen already. The owner added the move after the first review: on a phone `Random` could pick a country beyond the screen, and the player saw only its name. After New game is confirmed the old game stays saved until `Play`, so a reload while choosing resumes it. A save that does not fit says so in the choosing panel: `Your saved game does not fit this version. Choose a country for a new one.`
- **The player's country during the game:** a swatch of its colour before the turn number in the turn bar, with the country's name as its label, and the name at the top of the ☰ menu. The turn bar keeps its width whatever the name, so it still fits a 320 px screen. With the scenario's eight colours a swatch alone does not tell the country, so it is a button: it highlights the player's country as choosing does, dimming the rest, and centres the map on it; the next tap on the map or another press ends the highlight. Unique colours for all fifty-one countries were rejected: that many hues cannot be told apart. Rejected: the name in the turn bar (long names such as Bosnia and Herzegovina overflow a 320 px screen), nowhere (after `Random` the player would not know their country).
- **Orders are planned and carried out at the end of the turn.** Only `endTurn` changes the world, as before; a mistaken order is cancelled until then, and the orders of other countries and combat later join the same function. Rejected: moving at once with one move a turn (changes outside `endTurn`, and who moves first starts to matter once others act), moving at once without a limit (an army crosses Europe in a turn).
- **A detachment is part of the garrison, chosen with a slider in a dialog,** from 1 to the whole garrison, half rounded up by default. The detachment leaves the garrison when the order is given; it travels as an order `{ from, to, size }` and joins the target's garrison in `endTurn`. Several detachments may leave one region; detachments with the same target merge into one order. The map draws an arrow from the region to the target labelled with the detachment's size, and the region panel lists the region's orders, each with ✕ to cancel it and return its soldiers. Rejected: the whole army only (no garrison can stay behind), one order per region (a garrison splits in two at most).
- **A detachment goes only to a neighbouring region of the player's country across land.** The pipeline already finds regions that share a border arc for the colouring; it writes them into `map.json`, and `loadWorld` checks that every neighbour is a region of the map, that neighbourhood is mutual, and that no region neighbours itself. Island regions (Iceland, the Faroes, Sicily, Sardinia, Corsica, the Balearic and Aegean islands, Crete, Zealand, Cyprus) have no neighbours, and Northern Ireland only Irish ones, so they cannot send their soldiers anywhere until sea crossings come as a step of their own. Rejected for now: straits found by coast distance (a threshold to tune on its own), foreign regions (no combat yet).
- **The order gesture:** with one of the player's regions selected, `Move` / `Двинуть` in the panel highlights the regions a detachment may go to; a tap on one opens the slider dialog, and Escape or a tap elsewhere leaves the mode. Map panning and region selection are untouched. Rejected: dragging a marker (it fights map panning, and a marker is small under a finger), a tap on a neighbour of the selected region (it could no longer just be looked at). Dragging can join later as a shortcut for the mouse, on top of the same dialog.
- **Move orders in detail (step 4.3).** `map.json` lists each region's neighbours (`neighbours: Record<RegionId, RegionId[]>`, an island's empty), and `World` carries them. The core gives `orderTargets`, `giveOrder` (a `RangeError` for a route or size the rules forbid) and `cancelOrder`; the save, version 3, holds armies and orders and checks every order's route. While a detachment looks for its target, the region it leaves and its targets stay lit and the rest dims, without moving the map; a pick beside the targets ends the move and selects as usual, and so do Escape and the panel's `Cancel`. The dialog reads `Send soldiers to Moravia` / `Отправить войска: Моравия`, with `13,251 of 26,501` under the slider. Markers and the panel show the garrisons of the game, the scenario's before a game starts. An arrow lies over the markers, since on a short route they would hide it, and its label sits beside the shaft in the arrow's colour, so it does not read as another garrison.
- **The map renders on change only (step 4.2).** PixiJS drew every frame even while nothing moved; under the software WebGL of CI that kept each page busy at about seven frames a second, and step 4.2's extra smoke steps pushed the web suite into timeouts. The renderer now draws when the viewport moves or the map's content changes, so an idle map costs nothing, on CI and on a phone's battery alike. Rejected: one Playwright worker with longer timeouts on CI (it hides the cost and keeps it on players' devices).
- **Game state and save:** the player's country joins `GameState` and the save in step 4.2, armies and orders in step 4.3; each step raises the save version, and an older save is dropped as before. Armies stay in `World` until step 4.3, the first mechanic that changes them.

## Implementation steps

Each step is one pull request: checks green, self-review, `/ali-review-pr-duo`, then the owner merges. This plan is committed in the first pull request.

### Step 4.1 — Army markers

- Map render: the interior point with the most room, the room around it, the marker layer, `setMarkers`, and the marker colours in both map themes.
- Client: the map host passes every region's abbreviated army in the active language.
- Done when: the tests below pass, CI is green on every platform, and the owner has zoomed the map on the web and on a 320 px screen.

### Step 4.2 — The player's country

- Core: the player's country in `GameState`, `newGame` and the save.
- Map render: `setFocus`, which dims the regions outside a set, and its colour in both map themes; `showRegions`, which centres the map on a set of regions.
- Client: the choosing mode at the first start and after New game, the `Random` button, the hint and the panel's `Play`; the player's country in the turn bar and the menu.
- Done when: the tests below pass, CI is green on every platform, and the owner has picked a country, by tap and at random, on the web.

### Step 4.3 — Move orders

- Pipeline: region neighbours in `map.json`.
- Core: neighbours in `World` and their checks; armies and orders in `GameState` and the save; giving, merging and cancelling an order; `endTurn` carrying the orders out.
- Map render: highlighted targets and order arrows with their labels.
- Client: `Move` in the panel, the target mode, the slider dialog, the orders in the panel with their ✕.
- Done when: the tests below pass, CI is green on every platform, and the owner has moved soldiers over a few turns on the web.

## Testing plan

- **[4.1] Map render (unit):** the room around a point inside a square, an L-shape and a region with a hole; the interior point lies in the roomiest part of a region, off its box middle row.
- **[4.1] Client (component):** the map host passes the abbreviated armies in both languages and leaves out a region without soldiers.
- **[4.1] Smoke, web (Playwright):** the starting view shows no markers but the selected region's, on a 3000 px wide screen as well; zoomed in with the wheel (desktop only: Playwright has no pinch), Bohemia shows its marker and the Faroe Islands do not.
- **[4.2] Core (unit):** `newGame` keeps the player's country; a save with an unknown country does not load.
- **[4.2] Map render (unit):** the view centres on a box, keeps the zoom when the box fits, and zooms out only as far as a large box needs.
- **[4.2] Client (component):** the choosing mode at the first start and after New game; a tap shows the country and `Play` starts the game; `Random` picks one of the countries; the turn bar's swatch highlights the player's country and centres the map on it, and a pick on the map ends the highlight.
- **[4.2] Smoke, web (Playwright):** pick Czechoslovakia through Bohemia, play, and expect turn 1 and Czechoslovakia in the menu; reload and expect it still there; play a random country; `Random` brings Portugal, off screen on a phone, on screen; the turn bar's swatch brings Czechoslovakia back from a view of Portugal and highlights it until the next tap; New game returns to choosing.
- **[4.3] Pipeline (contract, on the committed output):** neighbourhood is mutual, and an island region has no neighbours.
- **[4.3] Core (unit):** `loadWorld` rejects an unknown, one-sided or own neighbour; an order takes its soldiers from the garrison, merges with an order to the same target, and is refused for a foreign or non-neighbouring target or a size outside 1 to the garrison; cancelling returns the soldiers; `endTurn` adds every detachment to its target and clears the orders; the state round-trips through its save.
- **[4.3] Client (component):** `Move` shows only for the player's regions; the dialog's slider starts at half; the panel lists the orders and ✕ cancels one.
- **[4.3] Smoke, web (Playwright):** move half of Bohemia's garrison to a neighbour, see the garrison shrink, end the turn, and see the neighbour's garrison grow.

## Risks

- **Marker clutter where the cross test misjudges a region:** a region with a long thin arm can pass the test with a marker that overlaps a neighbour. The owner checkpoint in step 4.1 is the guard; a stricter test (the marker's box inside the polygon) can replace it without changing the interface.
