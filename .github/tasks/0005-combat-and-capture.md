# 0005 — Combat and capture

## Goal

Give the armies their first purpose: the player sends a detachment into a neighbouring foreign region, a battle decides it at the end of the turn, and a won battle makes the region the player's.

## Scope

**In:** ownership in the game state, orders into neighbouring foreign regions, battles in `endTurn`, the map and the panel following the changed ownership.

**Out:** other countries acting (AI), war declarations, a turn report, a defender's advantage, terrain and fortifications, recruitment, sea crossings, victory and defeat, unrest in captured regions, several armies in one region.

## Design decisions

- **Ownership joins the game state.** `World.ownership` stays the scenario's start; `GameState.ownership` is the map of the game, saved in save version 4 and checked there: every region owned by a country of the world, every order on a route the saved ownership allows. Every reader in a game takes the game's ownership: order routes, the panel's country, the focus, the fills and the country borders (`setFills` and `setOwnership` already exist in the renderer). Before a game, as with the garrisons, the scenario's.
- **Any neighbouring foreign region can be attacked, without a declaration of war.** While other countries do not act, a declaration is a click with no consequence; it comes with AI, where war changes how countries behave, as one more check on a route. Rejected: declaring war first (a war state in the game and the save, and a menu, for nothing the player would notice).
- **A battle is subtraction.** Every detachment sent into one foreign region that turn fights as one force, and each side loses as many soldiers as the smaller side has. More attackers than defenders capture the region and stay as its garrison; fewer leave the defenders the difference; a tie leaves the region with its owner, empty. A captured region keeps its population and takes the player's colour. The rule is predictable, so the dialog shows what an attack faces, and tests need no tuned numbers. Rejected: a defender's advantage (a constant with nothing to tune it against before AI; it joins later as a multiplier with terrain and fortifications), chance (a seed in the game and the save, and an outcome the player cannot foresee).
- **Battles are part of `endTurn`.** Moves inside the country and attacks are carried out together: at order time a move goes to the player's own region and an attack to a foreign one, so no region is both. A region captured this turn takes orders from the next.
- **A country left without regions disappears from the map.** Nothing else follows yet: victory and defeat are a later step.
- **The order gesture stays `Move`.** Foreign neighbours join the targets; the dialog for one reads `Attack Upper Austria` / `Атаковать: Верхняя Австрия` and shows its defenders above the slider. The arrow is the same arc as a move.
- **The map is the battle's only report.** Every battle is the player's own order with an outcome known in advance, so colours and garrisons tell it. Rejected for now: a turn report listing the battles (it earns its place with AI, when battles come that the player did not order).

## Implementation steps

One pull request: checks green, self-review, `/ali-review-pr-duo`, then the owner merges. This plan is committed in it.

### Step 5.1 — Attack and capture

- Core: ownership in `GameState`, `newGame` and the save (version 4); order routes against the game's ownership, into any neighbour; battles in `endTurn`.
- Client: the fills, the country borders, the panel's country and the focus follow the game's ownership, the scenario's before a game; the dialog for a foreign target with its defenders.
- Done when: the tests below pass, CI is green on every platform, and the owner has captured a few regions on the web.

## Testing plan

- **Core (unit):** an order may go to a foreign neighbour but not to a foreign region beyond; detachments into one region fight together; more attackers capture the region with the difference as its garrison and keep its population; fewer leave the defenders the difference; a tie leaves the owner an empty region; a captured region sends orders the next turn; the state round-trips through its save, and a save with an unknown owner or an order its ownership forbids does not load.
- **Client (component):** the fills and the panel's country follow the game's ownership and return to the scenario's on New game; the dialog for a foreign target reads `Attack` and shows its defenders.
- **Smoke, web (Playwright):** as Czechoslovakia, send half of Bohemia's garrison (13,251) into Upper Austria (6,270), end the turn, and see Upper Austria in Czechoslovakia with 6,981 soldiers; reload and see it there still.

## Risks

- **Conquest without resistance:** other countries do not act, so the player can take Europe region by region. Accepted until AI arrives; this step adds the mechanic, not the balance.
