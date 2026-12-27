# 0021 — Espionage

## Goal

Give the budget its first setting: the coins a country spends on spies for each of its borders. Whoever pays more for a border sees the other's garrisons across it, and the countries the AI plays fight by what their own spies and battles showed them, no longer by the garrisons as they stand.

## Scope

**In:** the espionage setting in the treasury card; its payment with the turn's income; the garrisons it shows the player; the AI's own setting; sightings and fog for every country; a ranking by espionage in the statistics.

**Out:** other articles of the budget (culture, education, health), a budget window, spies that show anything but garrisons (treasuries, orders, recruits), counter-espionage as a setting of its own, a sum for each border apart, a report of who out-spied whom, sightings that expire.

## Design decisions

- **A border is a foreign region next to one of the country's.** `borderRegions(state, world, country)` lists them, over land borders and sea crossings alike, each once however many of the country's regions it touches. They are what the spies watch, and the only foreign garrisons they show. Rejected: each pair of neighbouring regions (a region seen once would be paid for twice), each of the country's own regions on the border (the count says nothing of how much there is to watch).
- **The setting is a sum for a border, not a share.** `CountryState.espionage` is the whole coins a turn the country sets aside for each border; the treasury card counts the total. It is the number compared with a neighbour's, and it holds still while the income and the borders change. Rejected: a share of the income (the owner's first thought; a conquest that adds borders would thin the spies with the slider untouched).
- **Paid with the income, never past it.** As a turn ends, once its battles are over, each country pays its sum for each border it has by then, from the turn's income: `budget(...).income`, the taxes less the army's upkeep. When the income does not cover the sum, every border gets the same whole coins less, and none when the income is 0 or below; so espionage empties no treasury and makes no soldier desert. `CountryState.espionagePaid` keeps the sum a border was paid, and `espionageBudget` gives a country's borders, the most its income pays a border, the sum paid and the total, to the turn and to the card alike. A new game has paid nothing. Rejected: paying from the treasury (a country at war with an income of 0 would spend its recruits' coins on spies), paying as the slider moves (the player would look and move it back).
- **More coins for a border see across it, for a turn.** Through the turn after the payment, a country sees the garrison of every border region whose holder paid less for a border, and that holder sees none of its; equal sums, 0 and 0 among them, show neither side anything. One comparison a pair of countries, since each pays every border alike. Rejected: a sum for each border apart (a slider a neighbour, and an AI to spread them). (Changed with plan 0052: the coins of the whole country feed a level, which the two compare by their borders.)
- **What a spy saw stays as a sighting.** As a turn ends, each border region the player sees gets a sighting of its garrison dated by the turn that begins, in `GameState.intel` beside the sightings of battles. A sighting of the game's turn is the garrison as it stands, since foreign garrisons move only as a turn ends: the plate, the panel and the attack dialog show it as they show the player's own, `6.3K` and `Army: 6,270`, and from the next turn as plan 0012 shows a sighting, `~6.3K` and `Army: 6,270 (turn 5)`. Rejected: a look that leaves nothing behind (a second kind of knowledge beside the sightings, and a region gone blank the turn a neighbour outbids the player).
- **The treasury card holds the slider.** Under the army's upkeep the card gains `Espionage` / `Шпионаж`, noted `Borders: 13 × 232,000 (5% of the budget)` / `Границ: 13 × 232 000 (5 % бюджета)`, the budget being the taxes less the upkeep, and a slider from 0 to the most the income pays a border, in steps of a power of ten that give it fifty or more. `Income` below is what is left. The numbers follow the slider as it moves, and the game takes the sum when it is let go. The slider starts at 0. Rejected: a budget window (one slider does not fill it; plan 0007 moves the card to a window once it outgrows itself), a fifth button on the bar (a 320 px phone has 31 px left).
- **The AI raises its sum while blind and lowers it for recruits (Q2).** Each turn, from the state as the turn began, `aiEspionage` gives a country its sum. The borders it needs to see are those of its enemies next to it, or of every neighbour when no enemy is next to it. Blind to one of them, it raises the sum by `AI_ESPIONAGE_STEP = 0.25`, from 0 to `AI_ESPIONAGE_START = 0.01` of its income spread over its borders. Seeing them all while its treasury does not pay for the recruits its front may take, it lowers the sum by the step. Otherwise the sum stays. The total never passes `AI_ESPIONAGE_PEACE = 0.05` of the income, or `AI_ESPIONAGE_WAR = 0.2` with an enemy next to it; peace brings the sum back under the lower one. At war this works as a thermostat: the sum falls until the spies go blind and rises again.
- **Every country keeps its own sightings (Q1).** `GameState.intel` holds a record of sightings for each country. A battle gives one to both of its sides, the spies give one to each country that sees a border region, a country loses those of the regions it holds, a region taken in a battle loses the sightings of every country that did not fight it, and a country destroyed keeps none, save the player, whose last turn still shows what they knew. `aiOrders` and `aiDeclarations` read a foreign garrison as the country knows it: its sighting, however old, or `GARRISON_ESTIMATE = 0.004` of the region's people, the share the scenario starts with, when it has none. `shortcut: one estimate for every unseen region; the analysis of played games may bring an estimate that follows a country's recruitment.`
- **The statistics rank espionage by place (Q3).** A fourth ranking orders the countries by the total they paid as the last turn ended, without values, the player's own included. A country at its ceiling spends a known share of its income, and the income gives away its army. The switcher of four indicators becomes a select, as plan 0018 set for the fourth.
- **Saves and records.** Step 21.1 raises the save to version 13: each country's `espionage` and `espionagePaid`, whole coins of at least 0, none paid at turn 1, and a sighting of the game's turn only of a border region whose holder the player out-spies, with its garrison. Step 21.2 raises it to 14 for the sightings of every country. A recorded turn gains the player's `espionage`, and the record goes to version 2. Older saves and records are dropped.

## Open questions

### Q1: What the AI does with a garrison it does not see

**Decision:** (the owner's) every country keeps sightings as the player does, from its spies and its battles, and takes a region without one at an estimate from its people. Rejected: no attack on an unseen region (out-spying a neighbour would be a shield against it), the estimate alone (a country would forget what a battle just showed it).

### Q2: How much the AI spends on espionage

**Decision:** (the owner's) the sum follows the need: up while blind to a border it needs, down while it sees and lacks coins for recruits, under two ceilings, 5 % of the income at peace and 20 % at war. Rejected: one share for every country (who sees whom is set by the map for the whole game), a share of 5 % at peace and 15 % at war (no answer to a neighbour who outbids it), a share drawn for each country (nothing the player can read it from), one ceiling of 20 % (every country blind to a neighbour reaches it at peace, with nowhere to rise at war), no espionage at peace (one coin a border shows the player every neighbour at peace).

### Q3: What the ranking by espionage shows

**Decision:** (the owner's) places only, as for the treasury and the army. Rejected: the totals (the army of a country at its ceiling, worked out from them), the sum for a border (the neighbour's bid in the open: the slider set a coin above it).

### Q4: Where the slider lives

**Decision:** in the treasury card. Rejected: a budget window opened from the card (two taps to the slider, and the budget shown twice).

## Implementation steps

Each step is one pull request: checks green, self-review, `/ali-review-pr-duo`, then the owner merges. This plan is committed in the first pull request.

### Step 21.1 — Spies for the player

- Core: `espionage.ts` with `borderRegions`, `espionageBudget`, `outspies` and `setEspionage`; `CountryState.espionage` and `espionagePaid`; the payment and the spies' sightings in `endTurn`; `aiEspionage`; `ranking` by espionage; the save at version 13 and the record at version 2.
- Client: the slider and its line in the treasury card; the plates, the panel and the attack dialog showing a sighting of the game's turn as the garrison; the fourth ranking and the select in the statistics; the translations.
- Replay: the player's sum, what each country in the standing paid a border, and the neighbours that see across their border with the player or are seen.
- The AI still reads the garrisons as they stand.
- Done when: the tests below pass, CI is green on every platform, and the owner has outbid a neighbour, seen its garrisons and lost them again, on the web and on a 320 px screen.

### Step 21.2 — Fog for the AI

- Core: `GameState.intel` by country, the sightings of every country in `endTurn`, `aiOrders` and `aiDeclarations` reading what a country knows through `assumedGarrison`, `GARRISON_ESTIMATE`; the save at version 14.
- Replay: beside a battle, the garrison its attacker planned against where it met another.
- Smoke: unchanged. The scenario starts with every garrison at the estimate, so the games the tests play open as before.
- Done when: the tests below pass, CI is green on every platform, and the owner has watched a neighbour they out-spied attack a reinforced region and fail.

## Testing plan

- **[21.1] Core (unit):** `borderRegions` counts a foreign region once and follows captures; a turn takes the sum for every border from the income and keeps it as paid; an income too small pays every border the same whole coins less, and an income of 0 or below pays nothing; a country without borders pays nothing; the country that paid more gets a sighting of each border region dated by the turn that begins, with its garrison after the turn's deserters, and neither side gets one for equal sums; a spy's sighting replaces a battle's and stays once the spies go blind; `setEspionage` refuses a sum that is not whole coins from 0; `aiEspionage` starts from the share of the income, raises while blind to a neighbour, or to an enemy alone when one is next to it, lowers while it sees and cannot pay its front's recruits, keeps otherwise, and stays under each ceiling; the ranking orders by the total paid, without values; the save keeps the sums and refuses the cases above; a record replays a turn with the player's sum.
- **[21.1] Client (component):** the treasury card's espionage line, its note and the income left, following the slider as it moves; the game takes the sum when the slider is let go; no slider for a country without borders; a plate, a panel and an attack dialog with a sighting of the game's turn and of an earlier one; the statistics' select and the ranking by espionage without values; both languages.
- **[21.1] Smoke, web (Playwright):** set a sum, end the turn, and a neighbour's panel reads its garrison without a turn; on a 320 px screen the card with the slider stays 12 px clear of the edges, and the statistics fit.
- **[21.2] Core (unit):** a battle gives both sides a sighting; the spies give every country its own; a country attacks by its sighting where the garrison has since grown, and fails; without a sighting it attacks by the estimate, and picks the weakest region by what it knows; a declaration follows a breach the country knows of or takes for one, not one it cannot see; a region taken loses the sightings of the countries that did not fight for it, and a country destroyed keeps none; the save keeps every country's sightings and refuses those of a country's own region or of this turn where its spies see nothing.
- **[21.2] Replay (unit):** a battle tells what its attacker expected where it met another garrison, one grown by the turn's recruits too, and nothing where it met the one it expected or where its soldiers were sent to a region of their own that fell before they came.

## Risks

- **A thermostat that hunts.** Two countries at war may trade sight every turn or two. Accepted: a country's sightings carry it through a blind turn, and the step and the ceilings are tuned from played games.
- **Equal countries stay blind.** Two countries with the same income and borders raise in step and never see each other. Accepted: real incomes differ.
- **A blind AI wastes soldiers.** Its estimate dates as a war goes on, and it attacks regions grown past it. Accepted: this is what out-spying buys, and the shortcut above names the upgrade.
- **Places hint at the totals.** Moving the slider turn by turn, the player can bound a neighbour's total by the place they land on. Accepted: a bound, not a count, as plan 0018 accepts for the treasury.
- **Older saves dropped twice.** A game in progress ends with each step. Accepted: the owner is the only tester.
