# 0026 — One chance of war for every neighbour

## Goal

Let the AI weigh a declaration of war on the player as on any other neighbour, at one chance of 5 % a turn, where the player today faces 20 % and two other countries 5 %. A small country gains the turns it needs to arm: a player of Estonia or Georgia today loses it in most games, and a player of Kazakhstan who does not arm from the first turn loses it by turn 7, since a war once started against a neighbour nearly forty times larger is lost.

This is the first of five balance steps for small countries, agreed after the simulation below. The next ones: the soldier's strength as a formula, its first factors a defence of 1.5 and forts of three levels; motivation; partisans and uprisings; experience.

## Scope

**In:** one chance of a declaration of war for every pair of neighbours.

**Out:** peace, which two other countries still make by `AI_PEACE_CHANCE` and the player by choice; a grace period at the start; a warning of a threatened region; forts and every later step.

## Design decisions

- **One chance for every pair.** `WAR_CHANCE = 0.05` is the chance of a declaration on any neighbour, the player or another country, at relations of 0; relations still move it, to 10 % at the worst and nothing from friendly. `AI_WAR_CHANCE` goes, and `declarationChance(relations)` loses its `base`, which only told the two apart. The owner's rule: the AI treats every neighbour by the same rules. The value holds for now, until the owner's games tune it. Plans 0011 and 0016 are superseded where they set 20 % against the player and a chance of its own between two other countries, and plan 0024 where the base of `declarationChance` differs by the target; they stay as written.
- **From a simulation.** Eight small countries — Kazakhstan, Estonia, Latvia, Lithuania, Georgia, Armenia, Bulgaria, Albania — each played 16 seeds of 120 turns by a scripted player that makes peace as soon as it may and spends its whole treasury on recruits in its border regions; the world columns come from the same seeds with an idle Iceland, played to turn 120 even when Iceland falls. The script is not in the repository, so these figures cannot be reproduced from it.

  | Chance: player / others | Survived of 128 | Kazakhstan of 16 | Estonia of 16 | Georgia of 16 | Declarations on the player a game | Declarations in the world | Countries left of 51 | Largest country |
  | ----------------------- | --------------- | ---------------- | ------------- | ------------- | --------------------------------- | ------------------------- | -------------------- | --------------- |
  | 20 % / 5 %              | 65              | 11               | 3             | 2             | 0.3 to 1.8                        | 145                       | 15.7                 | 19 %            |
  | 10 % / 5 %              | 93              | 13               | 9             | 9             | 0.2 to 1.6                        | 144                       | 15.4                 | 20 %            |
  | 5 % / 5 %               | 104             | 16               | 11            | 9             | 0 to 0.9                          | 145                       | 15.3                 | 20 %            |
  | 7.5 % / 7.5 %           | 98              | 15               | 9             | 10            | 0.1 to 1.1                        | 168                       | 12.6                 | 20 %            |
  | 10 % / 10 %             | 99              | 14               | 10            | 10            | 0.1 to 1.0                        | 196                       | 12.4                 | 21 %            |

  The first three rows share the chance between two other countries, and the world hardly notices the chance against an idle Iceland: their world columns are one row, within the spread between sets of seeds, about ten declarations and a country. At 20 %, a player of Kazakhstan who recruits nothing loses it under every seed, by turn 7 at the median. Rejected: 10 % against the player alone (the AI would weigh the player apart from every other neighbour), 10 % for every pair (196 declarations in the world against 145 at 5 %, and 12 countries left against 15), 7.5 % for every pair (fewer small countries survive than at 5 %, in a world of 168 declarations and 13 countries left), recruits at a quarter of the price for everyone, measured at 20 % / 5 % (84 games, but 168 declarations in the world against 145, and the largest country grows from 19 % to 22 % of the regions), no declaration on the player for the first eight turns (81 games).

- **A smoke test on another seed.** The test of a declaration plays Czechoslovakia under seed 85 instead of 24: under 5 % seed 24 no longer draws Poland's declaration in the first turn, and seed 85 draws it alone, as 24 did. The war between Austria and Yugoslavia under seed 0 is drawn against 5 % as before.

## Implementation steps

One pull request: checks green, self-review, `/ali-review-pr-duo`, then the owner merges. This plan is committed in it.

### Step 26.1 — One chance

- Core: `WAR_CHANCE = 0.05` for every pair, `AI_WAR_CHANCE` gone, `declarationChance` by the relations alone.
- Smoke: the seed of the declaration test.
- Done when: `pnpm check` and `pnpm smoke` pass and CI is green on every platform.

## Testing plan

- **Core (unit):** a country declares war on another neighbour below `WAR_CHANCE`, as on the player; the pairs with a target draw against one chance, in the order of the declaring country, then of the target; each pair's relations move that one base.
- **Client (unit):** the seeds the tests pick still draw a war under 5 %, so they stand as they are.
- **Smoke, web (Playwright):** from Czechoslovakia at turn 1 under seed 85, the first report reads `Poland declares war`, and Czech Silesia, recruited, holds in the next.

## Risks

- **Fewer wars for the player:** a player who leaves a border open waits about twenty turns for the war it brings, and the scripted players met less than one declaration a game. Accepted for now: the steps after this one give wars other reasons, and the owner's games tune the chance.
- **A player who plays worse than the script:** the scripted player knows the AI's hidden rule for a target and recruits just enough to close it, so a real player survives less often than the table says. The analysis of played games shows by how much.
