# 0008 — Recruitment

## Goal

Let countries spend their treasuries on soldiers: the player recruits from the people of their regions, a country that cannot pay its army loses the soldiers it cannot pay, and the countries at war recruit at the front.

## Scope

**In:** recruitment by the player, its price and its limit; desertion when a treasury cannot pay the army; recruitment by the countries at war.

**Out:** other spending, recruitment by countries at peace, loans and interest, tax rates and other policies, per-country prices, kinds of troops.

## Design decisions

- **Recruitment is ordered during the turn and runs at its end, as a march does.** The player sets how many soldiers a region of theirs recruits; the coins stay in the treasury, reserved, and the order can be changed or cancelled until the turn ends. `endTurn` runs the recruitment of every country before the queues: the recruits leave the people of their region, join its garrison, defend it in this turn's battles and march from the next turn. The AI plans from the state as the turn began, so it learns nothing of the player's recruitment. `GameState.recruits: Readonly<Record<RegionId, number>>` holds the player's recruitment, one entry for each region that recruits, and the save keeps it. Rejected: recruits at once (no way back, the AI would see them while planning, and multiplayer would turn them into an order anyway), recruits after the battles (they would not defend, and a region lost during the turn would need a refund).
- **One recruitment a region, set with a slider.** `Recruit` / `Набрать` in the panel of a region of the player's opens a dialog like the move dialog: a slider from 0 to the smaller of the region's limit and what the treasury less the other regions' recruitment pays, with the price of a soldier and the total; `Recruit` shows while that is at least one soldier. A new recruitment starts at half, rounded up; a recruitment already ordered reopens where it was set, and confirming replaces it; 0 cancels it. The panel shows `Recruiting: 5,000` / `Набор: 5 000` with ✕, which cancels it. Rejected: adding each recruitment to the last, as a merged march does (an amount set too high could only be cancelled, not lowered).
- **Recruits come from the people of their region, at most 1 % of them a turn.** A region recruits at most `MOBILISATION_RATE = 0.01` of its people as the turn began, rounded down. A turn stands for a quarter, and 1 % a quarter is about the pace at which Germany mobilised in the Second World War. The limit holds back a country that saved for long and keeps the Faroe Islands (48,678 people) from raising an army of 200,000. Rejected: money as the only limit (a small region raises any army a rich treasury pays for), the people as the only limit (it never binds in practice).
- **A soldier costs `RECRUIT_PRICE = 1000` coins,** paid from the treasury less the recruitment already ordered, so recruitment never puts a country in debt. One turn's income recruits about 15,600 soldiers for Czechoslovakia, a quarter of its army, and about 80,000 for Germany: money sets the pace, and the 1 % limit binds only a country that saved for about ten turns. Rejected: 300 coins (an army nearly doubles each turn), 100 coins (the 1 % limit alone sets the pace from the first turn).
- **Unpaid soldiers desert.** When a country's treasury is below 0 after the turn's income, the soldiers it could not pay — the debt divided by `SOLDIER_UPKEEP`, rounded up — leave their garrisons in proportion to their size, the remainder from the largest garrisons first and the first on the map among equals, and go back to the people of their regions before the people grow. The debt leaves with them and the treasury is 0, so a treasury is never below 0 between turns: a new game starts a country whose army costs more than its taxes at 0, and save version 9 refuses a treasury below 0. Only an army larger than a tenth of the people costs more than the taxes bring, as after a country has lost its most populous regions. The turn report tells the player how many of theirs deserted, after the battles: `Unpaid soldiers deserted: 2,000` / `Дезертировали без жалованья: 2 000`, and its title becomes `Turn report` / `Итоги хода`, since it no longer lists battles only. Rejected: debt only stopping recruitment (with a negative income the debt grows forever and nothing happens).
- **The countries at war recruit all they can, at the front.** Each spends its whole treasury on recruits in its regions next to the player, in proportion to their people, each up to its 1 % limit; a country with no region next to the player recruits nothing. Its recruitment runs with the player's, before the queues, planned from the state as the turn began, and nothing of it goes into the save. The 1 % limit spreads a saved treasury over several turns: after ten turns of peace Germany holds about 800 million coins, of which Bavaria and Saxony recruit at most about 144,000 soldiers a turn. Countries at peace keep saving, so a rich neighbour is costly to attack. Rejected: half the treasury a turn (one number more, when the 1 % limit already spreads it), recruitment at peace too (armies grow across the map while nothing happens).
- **The country bar shows what the player can still spend.** The treasury in the bar and at the top of its card is the treasury less the recruitment ordered. The card adds `Recruits: 5,000 × 1,000` / `Рекрутов: 5 000 × 1 000`, and its taxes, upkeep and income count the recruitment ordered — the people the recruits leave, the soldiers they become — so it still shows what the next turn brings if no battle changes it. The army card shows the soldiers being recruited.

## Implementation steps

Each step is one pull request: checks green, self-review, `/ali-review-pr-duo`, then the owner merges. This plan is committed in the first pull request.

### Step 8.1 — Recruitment

- Core: `RECRUIT_PRICE` and `MOBILISATION_RATE`; `GameState.recruits`, `newGame` and the save (version 8); the most a region recruits in a turn, the treasury less the recruitment ordered, setting a region's recruitment, 0 cancelling it; one function that applies a recruitment to the regions, used by `endTurn` before the queues and by the treasury card.
- Client: `Recruit` in the region panel, the recruit dialog, `Recruiting` with ✕ in the panel; the treasury less the recruitment in the bar, the recruits in the treasury card and in the army card.
- Done when: the tests below pass, CI is green on every platform, the owner has recruited on the web and on a 320 px screen and seen the recruits in the garrison after the turn, and `RECRUIT_PRICE` and `MOBILISATION_RATE` are tuned if needed.

### Step 8.2 — Desertion

- Core: desertion in `endTurn`, the player's deserters in the `Turn`; the save (version 9) refuses a treasury below 0.
- Client: the deserters in the turn report.
- Done when: the tests below pass and CI is green on every platform.

### Step 8.3 — Recruitment by the AI

- Core: the recruitment of a country at war, run in `endTurn` with the player's.
- Done when: the tests below pass, CI is green on every platform, and the owner has fought a war and watched the enemy's garrisons at the front grow.

## Testing plan

- **[8.1] Core (unit):** a recruitment up to the region's limit and what the treasury less the other recruitment pays is ordered, and one beyond either, or in a region not the player's, is refused; setting it again replaces it, and setting 0 removes it; at the end of the turn the recruits leave the people, join the garrison before the battles and defend it, the treasury pays for them, and none of them marches that turn; the budget counts the recruitment ordered; the state round-trips through its save, and a save whose recruitment exceeds a region's limit or the treasury, or lies in a region not the player's, does not load.
- **[8.1] Client (component):** `Recruit` opens the dialog at half the maximum, reopens it at the recruitment ordered, and confirming 0 cancels it; the slider's maximum is the smaller of the region's limit and what the treasury less the other regions' recruitment pays, and `Recruit` is gone when that is 0; `Recruiting` with ✕ in the panel; the bar shows the treasury less the recruitment; the recruits in the treasury card with its income, and in the army card; both languages.
- **[8.1] Smoke, web (Playwright):** as Czechoslovakia, recruit in Bohemia, see the treasury in the bar fall by the recruits' price, end the turn and see Bohemia's garrison grow by the recruits; on a 320 px screen the panel with `Move` and `Recruit` stays 12 px clear of the screen edges.
- **[8.2] Core (unit):** a treasury below 0 after the income loses the debt divided by the upkeep, rounded up, in soldiers, taken in proportion to the garrisons with the remainder from the largest, back among the people of their regions, and ends at 0; the turn returns the player's deserters; a save with a treasury below 0 does not load.
- **[8.2] Client (component):** the report shows the player's deserters in both languages, after a turn without battles too.
- **[8.3] Core (unit):** a country at war spends its treasury on recruits in its regions next to the player, in proportion to their people and each up to its limit, keeping what is left; a country at peace or with no region next to the player recruits nothing; its recruits defend in the turn but do not march; it plans from the state as the turn began.

## Risks

- **Balance:** the price and the limit are estimates from statistics. The owner checkpoints of steps 8.1 and 8.3 are the guard.
- **A rich enemy:** at war, Germany recruits about 80,000 soldiers a turn against Czechoslovakia's 15,600, and after a long peace up to 144,000. Accepted: war comes from the player, and a rich neighbour should be costly to attack.
- **The panel on a phone:** `Move` and `Recruit` share a 320 px screen. The smoke test is the guard.
- **Debt is rare in play:** the owner can hardly reach it on screen. The unit tests are the guard.
