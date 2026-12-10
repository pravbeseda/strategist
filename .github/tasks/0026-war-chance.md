# 0026 — A lower chance of war on the player

## Goal

Give a small country the turns it needs to arm: halve the chance that a neighbour which finds a weak region on the player's border declares war, from 20 % a turn to 10 %. A player of Estonia or Georgia today loses it in most games, and a player of Kazakhstan who does not arm from the first turn loses it by turn 7: a war once started against a neighbour nearly forty times larger is lost, and one comes four times as often against the player as between two other countries.

This is the first of five balance steps for small countries, agreed after the simulation below. The next ones: the soldier's strength as a formula, its first factors a defence of 1.5 and forts of three levels; motivation; partisans and uprisings; experience.

## Scope

**In:** `WAR_CHANCE`.

**Out:** the chance between two other countries (`AI_WAR_CHANCE` stays 5 %), a grace period at the start, a warning of a threatened region, forts and every later step.

## Design decisions

- **10 % a turn.** `WAR_CHANCE = 0.1`: an open border brings a war in about ten turns rather than five; relations still move it, from 20 % at the worst to nothing from friendly. Plan 0011 is superseded where it set 20 %; plan 0011 stays as written. Its reason to reject 10 %, that a tester may play ten turns and see no declaration, no longer holds: other countries declare war on each other from the first turn since plan 0016.
- **From a simulation.** Eight small countries — Kazakhstan, Estonia, Latvia, Lithuania, Georgia, Armenia, Bulgaria, Albania — each played 16 seeds of 120 turns by a scripted player that makes peace as soon as it may and spends its whole treasury on recruits in its border regions. The script is not in the repository, so these figures cannot be reproduced from it.

  | Chance | Games survived of 128 | Kazakhstan of 16 | Estonia of 16 | Georgia of 16 | Declarations on the player a game |
  | ------ | --------------------- | ---------------- | ------------- | ------------- | --------------------------------- |
  | 20 %   | 65                    | 11               | 3             | 2             | 0.3 to 1.8                        |
  | 10 %   | 93                    | 13               | 9             | 9             | 0.2 to 1.6                        |
  | 5 %    | 104                   | 16               | 11            | 9             | 0 to 0.9                          |

  At 20 %, a player of Kazakhstan who recruits nothing loses it under every seed, by turn 7 at the median. Rejected: 5 % (none of these players meets even one declaration a game on average, so the AI's initiative of plan 0011 fades), recruits at a quarter of the price for everyone (84 games: more wars, and the largest country grows from 17 % to 21 % of the regions), no declaration on the player for the first eight turns (81 games).

- **A smoke test on another seed.** The test of a declaration plays Czechoslovakia under seed 85 instead of 24, under which Poland no longer declares in the first turn; seed 85 draws Poland's declaration alone, as 24 did.

## Implementation steps

One pull request: checks green, self-review, `/ali-review-pr-duo`, then the owner merges. This plan is committed in it.

### Step 26.1 — The chance halved

- Core: `WAR_CHANCE = 0.1`.
- Smoke: the seed of the declaration test.
- Done when: `pnpm check` and `pnpm smoke` pass and CI is green on every platform.

## Testing plan

- **Core and client (unit):** the tests state the chance as `WAR_CHANCE` rather than its value, and the seeds the client's tests pick still draw a war under 10 %, so they stand as they are.
- **Smoke, web (Playwright):** from Czechoslovakia at turn 1 under seed 85, the first report reads `Poland declares war`, and Czech Silesia, recruited, holds in the next.

## Risks

- **Fewer wars for the player:** a player who leaves a border open waits twice as long for the war it brings. Accepted: the steps after this one give wars other reasons, and the analysis of played games tunes the chance.
- **A player who plays worse than the script:** the scripted player knows the AI's hidden rule for a target and recruits just enough to close it, so a real player survives less often than the table says. The analysis of played games shows by how much.
