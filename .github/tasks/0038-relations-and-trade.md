# 0038 — Relations by reasons, and trade

## Goal

Give relations an economic meaning. Two countries stand with each other for reasons the player can read, years of peace first among them; the relations give one of three grades, hostile, neutral or friendly; and the grade decides what the two earn by trading with each other.

Until now only a shared enemy could raise relations above 0, peace merely brought them back to 0, and no country earned anything from another.

## Scope

**In:** relations as a sum of reasons, with peace among them; three grades in place of five words; the trade of neighbours as a part of the budget; missions, which a country pays to win a neighbour over; the AI sending missions and minding its trade before it declares war; all of it in the region panel and the treasury card.

**Out:** treaties, alliances and a screen of diplomacy; trade with countries that share no border; the welfare of a country, which will multiply its population in the trade once it exists; the AI weighing the strength of a country before it declares war on it; the relations of two other countries shown to the player.

## Design decisions

- **Relations are a sum of reasons (the owner's, after Civilization IV).** `relationsReasons` lists them, each with its points, and `relationsBetween` gives their sum. A new mechanic adds a reason and changes nothing else. `Relation` keeps what they are counted from: the turn the pair has been at peace since, its grievance and what its shared enemies gave. A pair that never fought and shared no enemy is not stored.
  - **Peace:** a point for each year, four turns, up to `PEACE_RELATIONS_LIMIT = 30`; nothing during a war, and from the start again after it.
  - **A shared enemy:** `SHARED_ENEMY_GAIN = 3` a turn while the two fight one same country, up to `SHARED_ENEMY_LIMIT = 50`; a point is lost at the end of each year of the calendar, every fourth turn, that finds the two without one, and all of it when they go to war. Rejected: a year of each pair's own, counted from its last shared war (one more field of every pair in the state and the save, for a point up to three turns later).
  - **Grievances:** `WAR_GRIEVANCE = 40` for a war started and `CAPTURE_GRIEVANCE = 5` for each region taken, as before, up to 100; a turn at peace takes one back.
  - **A mission (step 38.3):** up to `MISSION_LIMIT = 20` from each of the two. With it the sum can pass 100, and is held there from that step on.
- **Peace alone makes no friends.** Its limit stays below `FRIENDLY_RELATIONS = 40`, from which no country declares war. Simulated with peace reaching that line, no war is declared after turn 200 and the map freezes.
- **Three grades, for the rules and for the screen:** hostile to `HOSTILE_RELATIONS = -50` and for any pair at war, friendly from 40, neutral between. They supersede the five words of plan 0024, and 40 supersedes its 50 as the line from which no war is declared.
- **Trade belongs to a pair of neighbours (Q1).** Each turn both earn the same whole coins: `1.5 % × √(population × population)`, 1 % more of it for each turn of peace up to twice the sum, twice as much between friends and nothing between hostile countries. A bad reputation withholds its share of the trade as it does of the taxes.
- **A mission is the player's way to a friend (Q2).** A country keeps at most one, with a neighbour it is at peace with, hostile or not, for 2 % of the taxes and the trade it collects, the sanctions taken off, so that it never costs more than there is. It adds a point a turn up to 20, and what it gave fades by a point a turn once it is called back. A war between the two, or the loss of their last border, ends it. `GameState.missions` holds the neighbour each country visits.
- **The AI sends missions by chance:** one without a mission sends it with a chance of 1/120 a turn, to a neighbour drawn by the trade with it, and one with a mission recalls it with a chance of 1/40, so that it keeps one a quarter of the time, for 40 turns on average, or less where wars cut missions short. These are the last rolls of a turn. With every country always keeping one, the world grows too calm.
- **The AI minds its trade (Q3).** Its chance to declare war falls by three times the share of its taxes and trade that the trade with the country brings: by 30 % where that is a tenth of it, and never to less than a twentieth.
- **The screen (Q4).** The country's tab of the region panel tells the reputation right under the country, then the relations with their reasons, the trade and the mission. The treasury card lists the trade by partner. This supersedes the order of plan 0036.

## Open questions

### Q1: What a pair earns

A share of the partner's population; 5 % of the smaller population; 2 % of the root of the product.

**Decision:** (the owner's, 2026-12-20) the root, the same sum for both, so that a large partner is always worth more. With it the owner took the trade that grows with peace, and the base went from 2 % to 1.5 % for it. Rejected: the partner's population (Estonia would earn 890 thousand from Russia, and Russia 13 thousand from Estonia), the smaller population (clearer, but a small country would not care whom it trades with). The formula hardly moves the balance: 20.6 to 22.1 countries are left at turn 400 with any of them.

### Q2: What makes two countries friendly

Peace and a shared enemy; peace alone; peace with a shared enemy or a mission.

**Decision:** (the owner's, 2026-12-20) the third. Rejected: the first (a peaceful player, played by a script, has no friend in 120 turns), the second (98 % of the player's neighbours are friendly by turn 120, so nothing is left to choose).

### Q3: Whether the AI minds its trade before a war

By the relations alone; mildly; strongly.

**Decision:** (the owner's, 2026-12-20) mildly, three times the share. Rejected: the relations alone (the simplest), strongly, eight times (60 wars in the first 200 turns against 68).

### Q4: How the screen tells it

The reasons in the panel; the reasons behind a tap; a screen of diplomacy.

**Decision:** (the owner's, 2026-12-20) the reasons in the panel, for now, with the reputation right under the country. A screen of diplomacy may come with treaties.

## Simulation

Seeds from 1000 and 5000 in steps of 7919: 16 worlds of 400 turns with an idle Iceland, each step on the built core (the scripts are not in the repository). The copy of the core the decisions were taken on gave 28.8 countries, 68 and 18 wars for all three steps.

|                                             | Before | Step 38.1 | Step 38.2 | Step 38.3 |
| ------------------------------------------- | ------ | --------- | --------- | --------- |
| Countries left at turn 400                  | 12.2   | 23.8      | 27.2      | 28.0      |
| Wars declared, turns 1 to 200               | 134    | 86        | 79        | 70        |
| Wars declared, turns 201 to 400             | 53     | 28        | 23        | 20        |
| Regions of 277 under 100 soldiers, turn 400 | 126    | 72        | 62        | 69        |
| Soldiers at turn 400, millions              | 13.5   | 34.3      | 42.3      | 36.6      |
| Friendly pairs of neighbours, turn 400      | 1 %    | 3 %       | 1 %       | 17 %      |

## Implementation steps

Each step is one pull request: checks green, self-review, `/ali-review-pr-duo`, then the owner merges. This plan is committed in the first pull request.

### Step 38.1 — Relations by reasons

- Core: the new shape of `Relation`; `relationsReasons`, `relationsBetween`, `relationsLevel` and `relationsAfter` by it; the save at version 20.
- Client: the reputation under the country, the reasons under the relations, three grades.
- Replay tool: the player's relations that moved by more than the peace.

### Step 38.2 — Trade

- Core: `trade.ts`; `Budget.trade`, and the sanctions taken from it too; `budget` by the neighbours of the world, in `budget.ts`, with `newGame` in `new-game.ts`, since a budget now follows the relations, which follow `game.ts`; the AI minding its trade. The save keeps its shape.
- Client: the trade in the panel, and by partner in the treasury card.
- Replay tool: the trade of each country in the standing.

### Step 38.3 — Missions

- Core: a country's mission and what it gave the pair; the AI sending them; the save at version 21 and the record at version 5.
- Client: the button in the panel, the cost in the treasury card.
- Replay tool and record: the player's mission.
- The simulation on the built core.

## Testing plan

- **[38.1] Core (unit):** each reason and its limit; their sum; the grades at their bounds and at war; a war that starts, a region taken, a shared enemy, peace after a war; the pairs kept and dropped; the save and what it refuses.
- **[38.1] Client (component):** the rows in their order, each reason with its sign, the shared enemy by name, both languages.
- **[38.1] Smoke, web (Playwright):** the relations before the attack on Saxony and after it.
- **[38.2] Core (unit):** the trade of a pair, the same for both; each grade; the growth with peace; a war; the sanctions; the chance to declare war.
- **[38.3] Core (unit):** a mission sent, kept, called back and lost to a war; its price; the AI's draw; the sum of the reasons held to 100.

## Risks

- **A calmer world.** Half as many wars, and a third as many late in the game. If games show it too quiet, `PEACE_RELATIONS_LIMIT` and how often the AI keeps a mission are the first knobs.
- **A simulation without a player.** It tells how the world fares, not how trade feels in the player's hands. The owner's games tell that.
- **Older saves dropped,** in steps 38.1 and 38.3.
