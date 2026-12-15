# 0034 — The AI decides by chance

## Goal

Keep the AI's empires alive: a country of ill repute starts fewer wars, and a country at peace mans its borders. And make the AI less predictable: its new rules, and its attacks, are chances that grow and fall with the situation, not thresholds, so it errs and surprises.

It answers the owner's game of 422 turns as Russia: the AI's empires conquered their way to a reputation near −100, the sanctions took their taxes, their soldiers deserted, and from about turn 260 nobody in the world could attack anybody.

## Scope

**In:** one source of chances for a turn; the AI's restraint in declaring wars by its reputation; garrisons on its borders at peace; attacks by the odds.

**Out:** an answer to a neighbour's culture and a choice between army and culture (the next plan, see Q3), conquests refused in a war already begun, wars declared on friendly countries, chances in the AI's forts and spies, anything new on the screen.

## Design decisions

- **`Dice` (Q2),** in `random.ts`, is the one source of chances: `new Dice(seed)` gives `roll()`, the next number in [0, 1), and `seed`, the one after every roll so far. `endTurn` makes one for the turn and hands it to whatever rolls: `shuffle`, `aiOrders`, `aiRecruits`, `aiDeclarations`, `aiPeace` and `rebellions`, which no longer take and return seeds. It lives for one call of `endTurn`, which stays pure. Every roll moves the seed one step, so the seed a turn ends with tells how many rolls it took, and a replay stops at the first turn that took another number; a roll that only fell otherwise it sees by what follows. Rejected: numbers hashed from the seed, the turn and the decision's name, which keep the AI's functions pure but leave its rolls out of the seed a record is checked by.
- **`between(value, from, to)`,** beside it, turns a measure into a chance: a straight line from 0 at `from` to 1 at `to`, held to both.
- **Restraint (Q1):** the chance to declare war, which the relations of the pair give, is multiplied by `(1 − |reputation| / 100)²`, but never by less than `AI_RESTRAINT_FLOOR = 0.05`: 49 % of it at −30, 25 % at −50, 9 % at −70 and 5 % from about −78. `WarRoll.chance` is the product. A war already begun is fought as before.
- **Garrisons at peace:** after its guards and its front, a country tops up each of its regions next to a foreign one to `AI_GARRISON_SHARE = 0.004` of the region's people, the share the scenario starts with, with a chance of the share of it that is missing: an empty border region is manned for certain, one at half of it every other turn. It recruits no more than its treasury pays for, and no more than its income of the turn feeds.
- **Attacks by the odds:** what a region may send against what the garrison it takes the target to have is worth. An attack is made with `between(odds, 0.8, 1.25)`: never at 0.8 and below, 44 % at equal forces, for certain from 1.25 and on an empty region. A region picks the weakest of the targets whose roll came up. War is still declared only where an attack `outnumbers`.
- **Culture stays as it is, for now (Q3):** `AI_CULTURE_SHARE` is marked as a shortcut until the AI weighs culture against its army.
- **No change of the save or the record:** their shapes stay. Games go on, by the new rules from the next turn.

## Simulation

A copy of the core with the rules (the script is not in the repository) over 400 turns, since 120 hide the empty empires: two sets of 8 seeds (bases 1000 and 5000, step 7919). The world columns come from games with an idle Iceland. "Peaceful Russia" is the scripted defender of plan 0028, which attacks no one, with 70 % of its income on culture, as the owner played. "Small" is the same script for eight small countries over 120 turns, 128 games, with 20 % on culture; at 0 % it holds 2.3 to 2.5 regions in every variant and survives as often, within the noise.

| Variant                                        | Countries left, turn 120 / 400 | Largest, turn 400 | Regions of 277 under 100 soldiers, turn 200 / 400 | Soldiers, millions, turn 400 | Mean reputation, turn 200 | Peaceful Russia, turn 200 / 400 | Small |
| ---------------------------------------------- | ------------------------------ | ----------------- | ------------------------------------------------- | ---------------------------- | ------------------------- | ------------------------------- | ----- |
| Now                                            | 19.9 / 9.1                     | 81                | 226 / 253                                         | 0.4                          | −82                       | 91 / 123                        | 7.8   |
| No war declared at −50 or worse                | 23.6 / 7.2                     | 96                | 145 / 189                                         | 10.2                         | −44                       | 35 / 74                         | 4.0   |
| Restraint                                      | 25.3 / 6.9                     | 102               | 152 / 183                                         | 10.7                         | −41                       | 35 / 67                         | 3.5   |
| Restraint, garrisons                           | 27.1 / 7.9                     | 94                | 106 / 153                                         | 9.8                          | −41                       | 38 / 68                         | 3.7   |
| **Restraint, garrisons, attacks by the odds**  | 24.2 / 7.6                     | 100               | 106 / 177                                         | 7.7                          | −43                       | 36 / 66                         | 3.6   |
| The same with an answer to culture, up to 50 % | 22.9 / 7.6                     | 96                | 136 / 200                                         | 3.5                          | −52                       | 29 / 53                         | 2.9   |

As built, the same games leave 24.5 / 7.2 countries, the largest with 94 regions, 110 / 171 regions under 100 soldiers, 9.1 million soldiers, a mean reputation of −42, a peaceful Russia of 37 / 63 regions and a small country of 3.5: the row in bold, within the noise.

- Garrisons alone change nothing (225 and 251 empty regions): a bankrupt country cannot pay them. They need the restraint.
- Restraint on conquests in a war too leaves 30 countries at turn 120 and 15 at turn 400, the stiff map of the variants rejected in plans 0027 to 0029.
- Other curves: a straight line leaves 169 to 179 empty regions at turn 200 and 239 to 243 at turn 400; the third and the fourth power leave 125 to 140 at turn 200 and as many as the square at turn 400.
- Attacks by the odds alone leave the world as it is now.

## Open questions

### Q1: How the AI minds its reputation

Declare no new wars at a bad reputation; also take no foreign land then, in the middle of a war too; or as now.

**Decision:** (the owner's) fewer new wars, by a chance that falls steeply and never to nothing, so that the AI still errs and surprises. Rejected: a threshold (predictable), no conquests either (a stiff map, and culture stops paying), as now (empty empires).

### Q2: Thresholds or chances

**Decision:** (the owner's) chances in place of thresholds in the AI's rules, through one shared helper. This plan does so for its new rules and for attacks.

### Q3: Whether the AI answers a neighbour's culture

Spend 10 % of its income at peace, as now, or up to 50 % with a chance that grows with the foreign people of its most contested region.

**Decision:** (the owner's) as now, as a stopgap only: a fixed 10 % is wrong, and the AI will have to choose a strategy, weighing the growth of its army against that of its culture. That is the next plan. What the simulation gives it: an answer at peace keeps 11 of the 27 regions a Russia at 70 % wins over by turn 15, costs the world half of its soldiers at turn 400, and takes most of what culture still brings a small country; an answer at war too saves little more.

## Implementation steps

One pull request: checks green, self-review, `/ali-review-pr-duo`, then the owner merges. This plan is committed in it.

### Step 34.1 — One source of chances

- Core: `Dice` and `between` in `random.ts`; `shuffle`, `aiDeclarations`, `aiPeace` and `rebellions` roll by it, `endTurn` makes it.
- Done when: no rule has changed, 100 turns of each of several seeds ending in the same states as on `main`, and the tests below pass.

### Step 34.2 — The AI by chance

- Core: the restraint in `aiDeclarations`, the garrisons in `aiRecruits`, the odds in `aiOrders`; the shortcut note at `AI_CULTURE_SHARE`.
- Replay tool: a war roll names the reputation of the country that rolled, when below 0, beside the relations.
- Done when: the tests below pass, the simulation on the built core gives the row in bold within the noise, and CI is green on every platform.

## Testing plan

- **Core (unit):** `Dice` giving the numbers and seeds of `draw` in turn, the same seed the same rolls; `between` at, inside and beyond its ends. Restraint at reputations of 0, −50 and −100, the floor included, with the relations' chance multiplied and a friendly country still never declaring. Garrisons: an empty border region manned for certain, one half manned by its roll, a full one and one behind the border left alone, nothing beyond the treasury or the income, guards and front first. Attacks: never at 0.8, by the roll at equal forces, for certain at 1.25 and on an empty region, the weakest target among those whose roll came up. The same state giving the same turn.
- **Replay (unit):** the line of a war roll.
- **Smoke, web (Playwright):** the existing tests with the numbers the new rolls leave.

## Risks

- **The late game still empties:** at turn 400 171 regions of 277 hold under 100 soldiers against 253 before, and the largest empire grows to 94 regions against 81. Those who err long enough still go bankrupt.
- **Culture pays less:** rebellions need a holder of a worse reputation and a weak garrison, and both grow rarer: a small country at 20 % ends with 3.5 regions and not 7.8. The next plan weighs culture anew.
- **Figures without a conqueror:** the script that attacks goes bankrupt in every variant, so the simulation does not tell how much harder conquest becomes. The owner's next game will.
