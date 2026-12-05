# 0012 — Fog of war

## Goal

Hide foreign garrisons from the player: they learn one only from a battle for its region, as a sighting dated by the turn, and choose where to strike and where to recruit from what their soldiers saw. The population of every region stays visible.

This is the third of the plans to the first test release, after plan 0011.

## Scope

**In:** the sightings in the core, the state and the save; the garrison plates, the region panel and the attack dialog showing a sighting or nothing; no armies on the map before a game.

**Out:** fog for the AI, a sighting of the region an attack came from, sightings that expire, scouts and spies, a plate of its own colour for a sighting, hiding population or treasuries.

## Design decisions

- **The AI still sees everything.** `aiOrders`, `aiRecruits` and `aiDeclarations` read the garrisons as they stand. Rejected: fog for the AI (its own sightings and guesses, a change of its tactics, for after the test release).
- **A battle gives a sighting of its region.** After the queues, each battle in the order fought records its region's garrison as the battle left it, the attackers or the defenders left, and the turn it was fought; then the regions the player holds lose theirs. So a repelled attack of the player's shows the defenders left, a region the AI took shows its captors left, and the last battle for a region in a turn decides: a sighting is what the player's soldiers saw as the battle ended, a count the report does not print. Rejected: the garrison as the battle began (the count the report prints, but already thinned by the battle), the enemy's survivors in the report's line (a change of plan 0010's line, should testers ask where the sighting comes from), the region the AI attacked from as `at least` its detachment (a second kind of sighting that dates as fast as the AI moves), the garrison at the end of the turn (it gives away the reinforcements that arrived after the battle).
- **A sighting lasts until replaced.** It stays through later turns and through peace until another battle for its region replaces it or the player takes the region; the turn it shows tells the player how old it is. `GameState.intel` holds them as `{ turn, soldiers }` by region, and the save goes to version 11, dropping older saves. Rejected: forgetting a sighting after a number of turns (a constant with nothing to tune it on yet; the analysis of played games may bring it).
- **The map shows a sighting with a tilde.** A region of the player's keeps its plate, `13K`; a foreign region with a sighting shows `~6.3K`, `~0` for one a battle emptied, since no plate reads as unknown; a foreign region without one shows no plate. `map-render` is unchanged, its markers still labels. Rejected: a muted plate for a sighting (a marker kind and two theme colours in `map-render`), no plates on foreign regions (the player clicks through regions to find a weak one).
- **The panel and the attack dialog date it.** A foreign region reads `Army: 6,270 (turn 5)` / `Гарнизон: 6 270 (ход 5)` with a sighting and `Army: unknown` / `Гарнизон: неизвестно` without; the attack dialog reads `Defenders: 6,270 (turn 5)` / `Защитники: 6 270 (ход 5)` or `Defenders: unknown` / `Защитники: неизвестно`. The value follows a label and a colon, so no Russian word agrees with it.
- **No armies before a game.** The map of the country choice shows no plates, since countries at peace never move their soldiers and the garrisons seen there would stay exact for every neighbour at peace, the breach plan 0011 does not name included; the population and the colours remain. Rejected: the scenario's armies on that map (fog only for the countries at war), a sighting of every region at turn 1 (the same, behind a tilde).

## Implementation steps

One pull request: checks green, self-review, `/ali-review-pr-duo`, then the owner merges. This plan is committed in it.

### Step 12.1 — Fog of war

- Core: `Sighting` and `GameState.intel`, empty in `newGame`; the sightings recorded at the end of the queues in `endTurn`; `knownGarrison`, what the player knows of a region's garrison, for the client; `SAVE_VERSION = 11`, `fromSave` rejecting a sighting of a region the player holds, from a turn outside 1 to the one before the save's, or of soldiers that are not a whole number of at least 0.
- Client: the plates in `map-host.ts`, the region panel and the attack dialog as above, in both languages.
- Smoke: the tests that read a foreign garrison from the panel or the attack dialog take it from the scenario instead.
- Done when: the tests below pass, CI is green on every platform, and the owner has played a war on the web and on a 320 px screen and seen sightings in it.

## Testing plan

- **Core (unit):** a repelled attack of the player's gives its region the defenders left, dated by the turn; a region the AI takes gets its captors left; a region the player takes or holds gets none, and a region the player takes loses its sighting; the last battle for a region in a turn decides; a sighting stays through later turns and peace until replaced; the save keeps the sightings, and `fromSave` rejects the three cases above.
- **Client (component):** the plates of the player's regions, of a foreign region with a sighting and of one without, and none before a game; the panel and the attack dialog with a sighting and without, in both languages.
- **Smoke, web (Playwright):** a neighbour's panel reads `Army: unknown`; after an attack it repels, its panel reads its defenders left as `Army: N (turn 1)`. Its plate is left to the component tests, since a neighbour's plate does not fit the starting overview.

## Risks

- **A blind player:** with no look at a neighbour before fighting it, the first attack is a guess. Accepted: the population hints at strength, and the analysis of played games shows whether testers need more, such as a sighting of the region an attack came from.
- **An all-seeing AI:** the AI strikes the player's weakest region every time. Accepted: it already does, and its own fog comes with a change of its tactics.
- **Older saves dropped:** a tester's game in progress ends with the new version. Accepted: the release has not happened yet.
