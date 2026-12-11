# 0028 — Motivation

## Goal

Make a soldier's strength depend on why it fights: a defender holding its country's own land fights harder, and the soldiers of a country with a bad reputation fight worse, on either side of a battle. Plan 0027 gave battles one measure, a soldier's strength, with a fort as its only factor; this plan adds the first two factors of motivation and settles how factors combine.

This is the third of five balance steps for small countries (plans 0026 and 0027 came first); partisans and uprisings, and experience follow.

## Scope

**In:** a defender's strength on its own land, a soldier's strength by its country's reputation, the attacker's strength in a battle, how factors combine, the AI counting both, what the player sees of them.

**Out:** liberation (a bonus for retaking one's own land; Q1), the integration of conquered land over time, experience, war weariness and every other factor; the width of a battle's bar, which stays the soldiers of each side.

## Design decisions

- **Own land is the land a country held as the game began,** as `world.ownership` gives it, the same test by which taking a region back costs no reputation (plan 0025). A region lost and retaken is own land again; a region conquered never becomes one.
- **Reputation is read as the turn began,** as the budgets read it: a battle is fought by the reputations the last turn left.
- **Strength is computed, never stored** (plan 0027): both factors come from what the state already holds, the original owners and the reputations.
- **A battle compares the strength of both sides.** An attacker's strength is its reputation's factor; a defender's is the product of its factors (Q2). Attackers capture a region when their number times their strength exceeds the garrison times its strength; the garrison then falls and the attackers lose the garrison's strength over theirs, rounded up, per defender; otherwise all attackers fall and the defenders lose the attackers' strength over theirs, rounded down, per attacker. At an attacker's strength of 1 and a defender's of plan 0027 this is plan 0027's rule exactly.
- **The AI counts both factors** wherever it now counts the defenders' strength: in its attacks, in the breach that lets it declare war, and in the breach that makes it build a fort, its attackers counted at their own strength.

## Simulation

Eight small countries — Kazakhstan, Estonia, Latvia, Lithuania, Georgia, Armenia, Bulgaria, Albania — each played two sets of 16 seeds (bases 1000 and 5000, step 7919) of 120 turns: by a scripted player that makes peace as soon as it may, builds forts in its border regions and spends the rest of its treasury on recruits there, sized by the strength the variant gives; and by a passive player that does nothing. The world columns come from the same seeds with an idle Iceland, played to turn 120. The AI in the simulation counts motivation as the code will. The script is not in the repository.

| Variant (factors multiplied unless named) | Scripted player survived of 256 | Passive player survived of 256 | Declarations | Countries left of 51 | Largest country |
| ----------------------------------------- | ------------------------------- | ------------------------------ | ------------ | -------------------- | --------------- |
| Now (plan 0027)                           | 205                             | 20                             | 138          | 16.0                 | 20 %            |
| Liberation +50 %                          | 197                             | 23                             | 133          | 14.2                 | 20 %            |
| Reputation, −50 % at the worst            | 212                             | 42                             | 141          | 15.7                 | 21 %            |
| Own land +25 %                            | 224                             | 15                             | 144          | 18.1                 | 18 %            |
| Own land +50 %                            | 240                             | 17                             | 151          | 22.1                 | 17 %            |
| Own land +25 %, reputation −50 %          | 229                             | 31                             | 154          | 19.4                 | 17 %            |
| The same, added                           | 213                             | 25                             | 161          | 20.0                 | 16 %            |
| The same with liberation +50 %            | 233                             | 30                             | 154          | 19.0                 | 18 %            |
| Own land +50 %, reputation −50 %          | 234                             | 25                             | 160          | 22.9                 | 16 %            |

One set of 128 games moves a row of survival by up to seven games, so each row pools both sets. By turn 120 only 15 to 19 % of the regions are still held by the country that held them as the game began, and half of the countries left have a reputation below −50.

As built, the same seeds give 229 games of 256 survived by the scripted player and 31 by the passive one, 155 declarations, 20.4 countries left and the largest country at 17 % of the regions: the row of the decision, within the noise.

## Open questions

### Q1: The factors of motivation, and their sizes

Own land, liberation and reputation, each alone and together, at the sizes of the table.

**Decision:** (the owner's) own land +25 % and reputation up to −50 %, without liberation. Own land saves the player who defends (229 games of 256 against 205), reputation the player who attacks no one (31 against 20), and together they leave 19.4 countries against 16.0 and the largest country smaller. Rejected: liberation (no measurable gain beside the other two, and alone it churns the map to 14.2 countries; the return of occupied land belongs to the partisans of step 4), own land +50 % (22.9 countries left, the stiff map rejected with forts of 2 / 2.5 / 3 / 3.5 in plan 0027), reputation alone (the defending player gains little, 212).

### Q2: Multiply the factors of strength, or add them

Deferred here from plan 0027. Multiplying: a defender's strength is the fort's factor × own land × reputation, so +25 % is a quarter of whatever strength the defender has. Adding: 1 + 0.5 for defending + 0.5 for each fort level + 0.25 for own land − the reputation's share, so +25 % is a quarter of one soldier, a twelfth of a defender behind a fort of the third level.

**Decision:** (the owner's) multiply. A share means what it says on every fort level, and small countries fare better: 229 games against 213. Each factor has its bounds (own land ×1.25, reputation ×0.5 to ×1), so the product grows no faster than they allow; a bound for experience comes with step 5. Rejected: adding (a `+25 %` the player reads that gives less behind a fort).

### Q3: What the player sees of motivation

The total alone, the total with its factors, and whether a battle's line in the report shows the strength of each side.

**Decision:** (the owner's) the total and its factors wherever strength shows. The region panel of any region splits plan 0027's line in two: `Fort: level 2` / `Укрепление: 2-й уровень` or `No fort` / `Укреплений нет`, and `A defender's strength: 2.5 · fort ×2.5 · own land ×1.25 · reputation ×0.8` / `Сила защитника: 2,5 · укрепление ×2,5 · своя земля ×1,25 · репутация ×0,8`, its factors other than 1 listed when one of them is, the fort's always among them then (`no fort ×1.5` / `без укрепления ×1,5`), and the total alone otherwise. The reputation line of any country adds its soldiers' strength: `Reputation: −40 · soldiers' strength ×0.8` / `Репутация: −40 · сила солдат ×0,8`. The next fort level's line gives the strength with motivation. A battle's line in the report and its bar carry each side's strength after its number where it is not 1: `Ours: 13,251 ×0.8 · enemy: 6,270 ×2.5 · fort 2 · survived: 711`. A strength and a factor show two decimals at most, since one would show an attacker's 0.95 as 1. Rejected: the total alone (the player sees a strength change and not why), the panel without the report (a battle lost by 13,251 against 6,270 that nothing on the screen explains).

## Implementation steps

One pull request: checks green, self-review, `/ali-review-pr-duo`, then the owner merges. This plan is committed in it.

### Step 28.1 — Motivation

- Core: `HOME_STRENGTH = 1.25` and `REPUTATION_STRENGTH = 0.5`, the share of a soldier's strength the worst reputation takes; `reputationStrength(reputation)`; `defence(level, home, reputation)`, a defender's strength with its factors; `defenderStrength(state, world, region, level?)` gives it for a region by its holder, its fort or the level given, and `attackerStrength(state, country)` for an attacker; the battle in `endTurn` compares both; `aiOrders`, `aiDeclarations` and `aiFortify` count both. `Battle` gains `attackerStrength` and `defenderStrength`. `FortStep` loses its strength, which the panel takes from `defenderStrength` at the next level.
- Client: the panel's fort line and strength line, the soldiers' strength on the reputation line, the next fort level's strength with motivation; each side's strength in a battle's line and bar; both languages.
- Replay tool: the strength of each side in each battle.
- Smoke: the numbers of the war and fort tests as the new strength leaves them.
- Done when: the tests below pass, CI is green on every platform, and the owner has seen the strength line and a battle's strengths on the web and on a 320 px screen.

## Testing plan

- **Core (unit):** `reputationStrength` at 0, −40 and −100; `defence` with and without own land and reputation, its factors and their product; `defenderStrength` by the region's holder against its original owner, at the region's fort and at a level given; a battle won and lost with each factor, the counts whole, plan 0027's numbers at strengths of 1 and of a fort; the AI's attacks, declarations and forts counting both factors.
- **Client (component):** the fort line and the strength line, with and without factors, in both languages; the reputation line's strength; the next fort level's strength; a battle's strengths in its line and bar, and none at 1.
- **Smoke, web (Playwright):** the existing war and fort tests with the numbers this plan leaves, on desktop and phone.

## Risks

- **A stiffer map:** own land makes every first conquest dearer, the player's too; 19.4 countries are left against 16.0.
- **A reputation that cripples:** half of the countries end below −50, and a conqueror at −100 fights at half its strength both ways; the player who conquers feels it most.
