# 0019 — War borders

## Goal

Show every war on the map: the border between two countries at war is red. A border between two countries at peace stays as it is, dark, for the closed border it is. Green for allies and blue for open borders join later, with diplomacy.

## Scope

**In:** the border two countries at war share, drawn in a colour of its own in both themes, for every war, the player's or not.

**Out:** allies and open borders, and their colours; a mark for a war across a sea crossing, which has no border to colour; a line of another width or style for a war; a legend.

## Design decisions

- **Every war is shown.** The border is red for a war between two other countries as for the player's: the report and the panel already tell of every war (plan 0016, Q3), and the map now keeps what the report said once. Plan 0016 left a mark on the map for a war out; this plan adds it. Rejected: the player's wars only (the map and the report would disagree).
- **A relation is a pair of countries and its kind.** `map-render` takes `relations`, each `{ sides, kind }` with `kind: 'war'` for now, and draws the border the two sides share as a `BorderKind` of that name, over the country borders; a pair without a relation keeps its `country` border. A colour to come is one more kind, one more colour of the theme and one more line layer. The client picks the one kind a pair shows; the renderer knows nothing of the game's rules. Rejected: `setWars` with the pairs alone (a setter for each colour to come), a function from two countries to a kind (the renderer could not tell when it changed), the relations in the core (it holds only wars so far; a model of relations comes with diplomacy).
- **Only the colour differs.** A war border is as wide as a country border, 1.8 px at every zoom, in `warBorder`: `#c62828` in the light theme, `#d32f2f` in the dark. The country fills are the same pastels in both themes, so the two reds stay close. Rejected: a wider line or a dark casing for a war (not asked for; the owner tunes the look after seeing it in a game).
- **The client passes the game's wars.** `MapHost` maps `GameState.wars` to relations and sets them only when the pairs at war change, at the end of a turn or when the player makes peace, as `GameStore.ownership` does for the owners: an order, or a turn that changes no war, keeps the borders as traced. Before a game there are none.

## Implementation steps

One pull request: checks green, self-review, `/ali-review-pr-duo`, then the owner merges. This plan is committed in it.

### Step 19.1 — War borders

- Renderer: `Relation`, the `war` border kind in `classifyBorder` and `borderLines`, `MapViewInput.relations`, `MapView.setRelations`, `MapTheme.warBorder`.
- Client: `MapHost` passes every war as a relation.
- Done when: the tests below pass, CI is green on every platform, and the owner has seen a border turn red with a war and dark again with peace, in both themes.

## Testing plan

- **Renderer (unit):** the border between two countries of a relation takes its kind, whichever side comes first; a border with a third country and a border inside a country keep theirs; `borderLines` moves the shared border from `country` to `war`.
- **Client (component):** a game at war gives the renderer the war as a relation, and none after peace; a turn that changes no war sets nothing; none before a game.
- **Smoke:** none added. The tests cannot see the canvas, and a border's colour is left to the owner's eye.

## Risks

- **Red on a red neighbour:** a war border beside the pink or the orange fill has less contrast than a dark one. Accepted: the owner tunes the two reds, or the width, after seeing them in a game.
- **Colour alone tells war from peace:** a player who cannot tell red from dark grey misses it. Accepted for now: the report and the panel say the same in words; a second cue comes if testers ask, at the latest with green and blue.
- **A red map:** with about two new wars a turn, many borders may be red at once. Accepted: that is the state of the world, and the chances of plan 0016 tune it.
