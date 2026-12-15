# 0032 — Own land by nation

## Goal

Let a region's largest nation, and not its first owner, decide whose own land it is: its holder defends it with the strength of own land, and a country that takes it pays no reputation for the conquest. Culture then earns a country more than quiet partisans: land it conquered becomes its own once its culture fills it, a neighbour's region of its nation may be taken at no cost to its reputation, and a first owner whose region fills with another nation loses what own land gave it.

This is the second of the three steps of plan 0031 (its Q1); a region that rebels to join a more successful neighbour comes later.

## Scope

**In:** own land by the largest nation for a defender's strength (plan 0028) and for the conquest's reputation (plan 0025), the AI counting both; what the attack dialog says a capture costs.

**Out:** a region that rebels to join a neighbour (step 3), the size of either factor, the cost of starting a war, an AI that aims at regions of its nation, the reputation a war started takes in the attack dialog.

## Design decisions

- **Own land is the land whose largest nation is the country's (Q1),** by `largestNation`, as the partisans read it (plan 0031). One rule answers three questions: where a country's nation is the largest, no partisans rise against it, its defenders fight at `HOME_STRENGTH`, and taking the region costs no reputation. The first owner decides nothing after the game begins but the report's word for a region partisans win, returned or joined, the owner's choice in plan 0031.
- **The nations are read as the turn began,** as the reputations are: battles and risings come before the turn's culture spreads, so the panel and the attack dialog show exactly what the turn will use.
- **A war still costs its reputation.** Only the conquest's `REPUTATION_CONQUEST_COST` is waived, and such a turn mends nothing, as taking back one's own does today.
- **The attack dialog tells what a capture costs (Q2),** in a line under the defenders: `Capture: reputation −2` / `Захват: репутация −2`, or, where the player's nation is the largest, `Capture: the people support us, no loss of reputation` / `Захват: народ нас поддерживает, репутация не пострадает`. Land another country holds is never called the player's own. The panel keeps `own land ×1.25` / `своя земля ×1,25`, which it shows only for the holder of the region.
- **The state keeps its shape,** so the save stays at version 19 and the record at 4.

## Simulation

The core with the rule patched into a copy (the script is not in the repository), on the seeds of plan 0031: two sets of 16 (bases 1000 and 5000, step 7919) of 120 turns, the world with an idle Iceland, "scripted" and "passive" the two players of eight small countries of plan 0028. The player spends nothing on culture unless the column says so.

| Own land is of                               | Scripted survived of 256, at 0 % / 20 % / 50 % on culture | Passive survived of 256 | Declarations | Countries left of 51 | Largest country | Regions on their holder's own land | Conquests without a cost |
| -------------------------------------------- | --------------------------------------------------------- | ----------------------- | ------------ | -------------------- | --------------- | ---------------------------------- | ------------------------ |
| The first owner (now)                        | 229 / 221 / 196                                           | 23                      | 160          | 20.4                 | 16 %            | 26 %                               | 8.5 %                    |
| The largest nation                           | 229 / 222 / 195                                           | 25                      | 165          | 19.8                 | 16 %            | 29 %                               | 9.3 %                    |
| A nation of more than a half                 | 234 / 221 / 194                                           | 27                      | 163          | 20.1                 | 17 %            | 26 %                               | 8.8 %                    |
| A nation of more than two thirds             | 231 / 221 / —                                             | 24                      | 162          | 19.0                 | 16 %            | 17 %                               | 6.4 %                    |
| The first owner or the largest nation        | 229 / 221 / 194                                           | 27                      | 163          | 19.6                 | 18 %            | 29 %                               | 9.4 %                    |
| Strength by the nation's share of the people | 229 / 223 / —                                             | 23                      | 163          | 19.6                 | 16 %            | —                                  | 10.1 %                   |

Every row is within the noise of the first: the rule leaves the map and the small countries' survival as they were, and the choice is one of sense. By turn 120, with the largest nation as the rule, about 46 of the 277 regions have no nation of more than a half, and in 12 of them the holder's is the largest; about 12 regions are own land of a country that did not hold them as the game began.

As built, the same seeds give the figures of the largest nation's row to the last digit, at each share of culture.

## Open questions

### Q1: Whose own land a region is

The largest nation's, that of a nation of more than a half, or the first owner's together with the largest nation's. Left to this plan by Q5 of plan 0031.

**Decision:** (the owner's) the largest nation's, the rule of the partisans. Rejected: more than a half (two thresholds in one game, and regions with neither partisans nor own land to explain), the first owner's as well (nothing on the screen tells the first owner, and partisans would rise against a country on its own land), two thirds (17 % of the regions left as own land, no gain in survival), a strength by the share of the people (the conquest's cost needs a threshold anyway).

### Q2: What the player sees of the conquest's cost

Nothing new, a line in the attack dialog for every foreign region, or that line only where the conquest costs nothing.

**Decision:** (the owner's) the line for every foreign region, worded as the people's support: land another country holds is not called the player's own. Rejected: nothing (culture's reward stays hidden, as the cost is today), the line only where the conquest is free (a reward without the price it spares).

## Implementation steps

One pull request: checks green, self-review, `/ali-review-pr-duo`, then the owner merges. This plan is committed in it.

### Step 32.1 — Own land by nation in the core

- A pure move first: a soldier's strength, from `fortStrength` to `soldiersWorth`, goes from `game.ts` to a new `strength.ts`, since `game.ts` cannot import `culture.ts` without a cycle.
- Core: `isOwnLand(state, region, country)` in `culture.ts`; `defenderStrength` reads it and loses its `world`; `conquestCost(state, region, country)` in `reputation.ts`, 0 on own land and `REPUTATION_CONQUEST_COST` elsewhere, read by `withReputations` from the state the turn began with.
- Done when: the tests below pass, and the simulation on the built core gives the row of the decision.

### Step 32.2 — The capture's cost in the attack dialog

- Client: the line under the defenders by `conquestCost`, for a foreign target alone, in both languages.
- Done when: the tests below pass, CI is green on every platform, and the owner has seen both forms of the line on the web and on a 320 px screen.

## Testing plan

- **Core (unit):** `isOwnLand` for the largest nation, a nation that is not, and a tie; `defenderStrength` with own land for a conqueror whose nation is the largest and none for a first owner whose nation is not; a battle on each; `conquestCost` and a turn's reputations for a region of the captor's nation, of another, and for a first owner that takes back a region of another nation; the nations read as the turn began when the turn's culture changes the largest; the AI's attacks counting own land by nation.
- **Client (component):** the dialog's line for a region of another nation and of the player's, in both languages, and none for a move within the country; the panel's own land by nation.
- **Smoke, web (Playwright):** the line in the capture test's dialog.

## Risks

- **A region lost for good:** a first owner whose region filled with its conqueror's nation pays to take it back as any conqueror does. Accepted: this is what culture is for.
- **Figures without a cultural conqueror:** neither player of the simulation attacks, so it does not tell what a player gains who fills a neighbour's region with culture and then takes it. The owner's games will.
</content>

</invoke>
<invoke name="Bash">
<parameter name="command">pnpm exec prettier --write .github/tasks/0032-own-land-by-nation.md; git status -s
