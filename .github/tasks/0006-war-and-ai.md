# 0006 — War and AI

## Goal

Make the other countries act: a country at war with the player fights back, the player can lose regions and the whole country, and the turn tells the player what happened.

## Scope

**In:** orders carried out in a queue, war with the player, orders of the countries at war, a turn report, defeat.

**Out:** recruitment, peace and diplomacy, wars between other countries, victory, chance in battle outcomes, sea crossings, terrain and fortifications.

## Design decisions

- **Orders run in a queue, slice by slice, as in Age of Conquest.** Each country's orders form a queue in the order they were given. The first order of every country makes the first slice, carried out one at a time in a random order; then the second slice, and so on. An order runs as things stand at its moment: it is skipped once its region has changed hands during the turn, even when won back, and takes what is left when the garrison holds fewer soldiers than ordered. Each run is a battle of two sides or a move, so the subtraction rule of plan 0005 decides every battle, and several countries can attack one region one after another. The order within a slice comes from a seed in the game state and the save, so a turn is reproducible; `newGame` takes the seed, and the client draws it, as it draws a random country. Rejected: everything at once with no two countries attacking one region (the restriction can bind the AI only, and fails the first time two people play).
- **Soldiers stay in their garrison until their order runs.** Plan 0004 is superseded where a detachment leaves its garrison when ordered; plan 0004 stays as written. The garrison defends with every soldier until its orders run, and the panel shows how many of them are ordered out. An order's size is set when it is given, up to the garrison less the orders already leaving the region, so no more soldiers leave a region in a turn than stood there when the orders were given; and since a region that changes hands sends no more orders that turn, the soldiers who take or retake it stay. Soldiers are counted, not followed one by one: from a garrison thinned and reinforced in the same turn, an order takes its size from whoever stands there.
- **An order goes to its target as it stands at its moment:** it joins the garrison when its country holds the region by then, and fights it otherwise. A move into a region the enemy took earlier in the turn becomes a counter-attack; an attack on a region the player took earlier becomes a reinforcement. Rejected: skipping an order whose target changed hands (it needs every order to remember the target's owner, and drops a reinforcement into a region just won).
- **War comes from the player.** A country goes to war with the player at the first battle between them, whoever attacked, and stays at war; only countries at war act. `GameState.wars` lists them, the save keeps them and checks each is a country of the world other than the player's, once; the panel shows `At war` / `Война` beside such a country. A war started by the player's attack shows its first answer the turn after. Rejected: every country the player's enemy from the start (Germany crushes Czechoslovakia in a few turns, and a small country cannot survive), everyone fighting everyone (the map redraws itself from the first turn, with no diplomacy to make sense of it).
- **The AI is part of the core.** It is a pure function of the state and the world, deterministic like the rest of the rules, so multiplayer can later replace a country's AI with a person. `endTurn` takes the world, asks the AI for the queue of every country at war, and runs it with the player's. It plans from the state as the turn began; the player's orders change no garrison until they run, so it learns nothing of them, and its orders are hidden from the player. Nothing of the AI's goes into the save.
- **A country at war attacks and brings soldiers to the front.** Each of its regions next to the player orders half its garrison, rounded up as the player's slider starts, against the weakest neighbouring region of the player that half outnumbers, the first of them among equals, else stays. An order of theirs into a region that has passed to a third country during the turn is skipped, since they fight only the player. Every region of it away from the player orders half its garrison one step towards the nearest region next to the player, counted over the country's own regions, and stays when none is reachable. Its attacks come first in its queue, its moves after. Rejected: attacks only (after the first attacks the front empties and the player walks through untouched garrisons behind it), defence only (the player could never lose a region).
- **The turn report is a card over the map.** `endTurn` returns the new state and the turn's battles; the card lists the battles the player fought — `Saxony captured, 6,981 left` / `Attack on Bavaria repelled` / `Moravia lost to Germany` / `Moravia held against Germany`, in Russian with the region named after `Регион` so that no ending has to agree with it — and closes with its ✕ or, while it holds the focus, with Escape; the open ☰ menu lies over it. A turn without such battles shows no card. The battles are not saved, so a reload drops the report. Rejected: a modal dialog (the map is hidden while the list is read, and closed the list is gone).
- **Defeat:** a player left without regions, once the report of that turn is closed, sees `Czechoslovakia has fallen` / `Страна пала: Чехословакия` with `New game`, and the turn bar no longer ends turns. Victory stays out: with recruitment still to come, wars wear out rather than end.

## Implementation steps

Each step is one pull request: checks green, self-review, `/ali-review-pr-duo`, then the owner merges. This plan is committed in the first pull request.

### Step 6.1 — The order queue

- Core: soldiers stay in their garrison until their order runs, and `giveOrder` takes a size up to the garrison less the region's orders; `endTurn` runs the player's orders one by one in the order given, each to its target as it stands; the save (version 5) checks that a region's orders do not exceed its garrison. A merged order keeps its place in the queue.
- Client: the panel shows how many soldiers are ordered out and numbers the orders in the queue; the slider goes up to the garrison less the orders already leaving; markers show the whole garrison.
- Done when: the tests below pass, CI is green on every platform, and the owner has queued a few orders and seen them run in order on the web.

### Step 6.2 — War and the answer

- Core: `wars` and the seed in `GameState`, `newGame` and the save (version 6); `endTurn(state, world)` running the queues of every country slice by slice in the seeded order, skipping an order whose region was lost and taking what is left, and returning the state and the battles; war at a battle; the AI's attacks; `isDefeated`.
- Client: the world and a drawn seed passed to the core; `At war` in the panel; the report card; the fallen dialog and the turn bar without `Next turn` after defeat.
- Done when: the tests below pass, CI is green on every platform, and the owner has fought a war on the web and on a 320 px screen.

### Step 6.3 — Soldiers to the front

- Core: the AI's moves towards the front, after its attacks in its queue.
- Done when: the tests below pass, CI is green on every platform, and the owner has watched a country's soldiers gather at the front over a few turns.

## Testing plan

- **[6.1] Core (unit):** an order leaves its soldiers in the garrison until the turn ends; a size above the garrison less the region's orders is refused; orders run in the order given, so a second attack on a region the first captured reinforces it; a merged order keeps its place; cancelling removes the order; the state round-trips through its save, and a save whose orders exceed a garrison does not load.
- **[6.1] Client (component):** the panel shows the soldiers ordered out and the orders numbered; the slider's maximum is the garrison less the orders already leaving; the marker shows the whole garrison.
- **[6.1] Smoke, web (Playwright):** the move test sees Bohemia's garrison stay whole, with the soldiers ordered out, until the turn ends; the move and capture tests keep their results after it.
- **[6.2] Core (unit):** a battle starts a war whoever attacked, a repelled attack too, and the war stays; a country not at war gives no orders; an attack goes with half the garrison, rounded up, at the weakest neighbouring region of the player that half outnumbers, and stays when none qualifies; a slice runs in the seeded order, the same seed giving the same turn; an order whose region was lost earlier in the turn is skipped, and one whose garrison was thinned takes what is left; a move into a region lost earlier in the turn fights for it; two countries attack one region one after another; the battles returned name the region, both sides and the outcome; `isDefeated` once the player has no region; the state round-trips through its save, and a save with an unknown, own or repeated war does not load.
- **[6.2] Client (component):** `At war` beside a country at war; the report card lists the player's battles in both languages, closes with ✕ and Escape, and does not show after a quiet turn; the fallen dialog starts a new game, and `Next turn` is gone after defeat.
- **[6.2] Smoke, web (Playwright):** as Czechoslovakia, attack Saxony, end the turn, and see the battle in the report and Germany at war in the panel; end the next turn and see Germany's answer in the report.
- **[6.3] Core (unit):** a region away from the front orders half its garrison one step towards it, after the country's attacks; a region with no way to the front stays; between equally near neighbours the first on the map wins.

## Risks

- **Wars wear out:** without recruitment every battle only takes soldiers away, so a long war ends with empty frontiers. Accepted until recruitment comes as a plan of its own.
- **Luck in the order of a slice:** who moves first within a slice can decide a battle. Accepted as in Age of Conquest; the player shapes it through the order of their own queue.
- **Report card on a phone:** the card, the region panel and the turn bar share a 320 px screen. The owner checkpoint of the war step is the guard, as in step 4.1.
