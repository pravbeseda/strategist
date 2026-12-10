# 0027 — A soldier's strength, and forts

## Goal

Let a country build forts that make its defenders stronger, and give battles one measure for it: a soldier's strength, which a battle compares on both sides. Today a defender is worth two attackers by a fixed rule; after this plan a defender's strength comes from the fort of the region it holds, and later steps add motivation and experience to the same measure.

This is the second of five balance steps for small countries (plan 0026 was the first); motivation, partisans and uprisings, and experience follow.

## Scope

**In:** a battle that compares strength, the defender's strength by fort level, forts of three levels built with coins, what happens to a fort when its region is taken, the AI building forts and counting them, what the player sees of forts.

**Out:** motivation, experience and every other factor of strength; terrain; fort upkeep unless Q4 brings it; repairing a fort; forts that recruit, house or feed soldiers.

## Design decisions

- **Strength is computed, never stored** (the owner's, 2026-12-10). Only what changes by itself is stored: here the fort level of each region. Experience, when it comes, is the only stored quality of an army.
- **Three fort levels, each its own strength** (the owner's). Q2 sets the values.
- **A fort changes hands with an empty region and falls with a stormed one** (the owner's). A region taken while no soldier stands in it passes to the taker with its fort whole; a region taken from a garrison loses its fort.
- **A battle compares strength.** Each attacker has strength 1. Attackers capture a region when their number exceeds its garrison times the defenders' strength; the garrison then falls and the attackers lose its strength, rounded up. Otherwise all attackers fall and the defenders lose the attackers' number over their strength, rounded down. At a strength of 2 this is the rule of plan 0010 exactly, so every count stays whole.
- **The AI counts the defenders' strength,** forts included, wherever it now counts `DEFENCE_FACTOR`: in its attacks and in the breach that lets it declare war.
- **A fort ordered in a turn stands from that turn's battles,** as recruits join their garrison before the queues run: the player who sees a declaration can answer it in the next turn with a fort as with recruits.

## Simulation

Eight small countries — Kazakhstan, Estonia, Latvia, Lithuania, Georgia, Armenia, Bulgaria, Albania — each played 16 seeds of 120 turns by a scripted player that makes peace as soon as it may, builds forts in its border regions when the variant has them, and spends the rest of its treasury on recruits there; the world columns come from the same seeds with an idle Iceland, played to turn 120. A fort level costs a million coins times the level unless named otherwise. The AI's policy for building, one level a turn at most: _greedy_ builds the lowest fort on its border whenever it can pay; _breach_ builds where half a neighbour's garrison outnumbers the region's defence; _war_ builds on its fronts only. The AI in the simulation sees real garrisons; the code will give it what it knows. The script is not in the repository.

| Strength by level | AI builds         | Survived of 128 | Declarations | Countries left of 51 | Largest country | Mean fort on borders |
| ----------------- | ----------------- | --------------- | ------------ | -------------------- | --------------- | -------------------- |
| 2, no forts (now) | —                 | 104             | 145          | 15.5                 | 20 %            | —                    |
| 1.5, no forts     | —                 | 85              | 121          | 11.3                 | 21 %            | —                    |
| 1.5 / 2 / 2.5 / 3 | never             | 105             | 121          | 11.3                 | 21 %            | 0                    |
| 1.5 / 2 / 2.5 / 3 | greedy            | 101             | 161          | 20.6                 | 16 %            | 1.67                 |
| 1.5 / 2 / 2.5 / 3 | breach            | 99              | 145          | 17.4                 | 19 %            | 1.01                 |
| 1.5 / 2 / 2.5 / 3 | breach, by people | 97              | 141          | 15.7                 | 20 %            | 0.81                 |
| 1.5 / 2 / 2.5 / 3 | war               | 101             | 157          | 17.1                 | 17 %            | 1.06                 |
| 2 / 2.5 / 3 / 3.5 | breach            | 108             | 154          | 23.4                 | 15 %            | 1.10                 |

Between sets of seeds the world columns move by about ten declarations and a country, and a row of survival by two or three games (104, 102 and 102 today under three sets).

As built, with the AI judging a neighbour by what it knows and passing over a region with no soldiers, the idle Iceland's world under the same seeds ends with 138 declarations, 16.3 countries left and the largest country at 19 % of the regions, and under another set of seeds with 134, 15.1 and 20 %: today's pace, rather than the 17.4 countries of the simulation.

## Open questions

### Q1: Multiply the factors of strength, or add them

This step has two factors at most, a defence and a fort, and both ways give the same numbers; the choice sets how motivation and experience join them. Multiplying: a defender's strength is 1.5 × the fort's factor × motivation × experience, each factor read on its own, and their product grows fast (1.5 × 2 × 1.5 × 1.3 ≈ 5.9). Adding: a defender's strength is 1 + 0.5 for defending + 0.5 for each fort level + the bonuses of motivation and experience, each a share the player reads as `+50 %`, and the sum grows as slowly as the bonuses do.

**Decision:** (the owner's) neither yet. In this step a defender's strength is a value by fort level, and how factors combine is settled with motivation in step 3, the first step with a second factor. Rejected for now: adding and multiplying, either chosen before the factor that tells them apart exists.

### Q2: The defenders' strength without a fort and at each level

1.5 / 2 / 2.5 / 3, as agreed in the roadmap: a region without a fort is easier to take than today, and a fort of the first level restores today's 2. Or 2 / 2.5 / 3 / 3.5: today's rule stays for a region without a fort, and every level adds to it. Lowering the base without forts loses 19 games of 128 and a quarter of the countries left; the forts win them back.

**Decision:** (the owner's) 1.5 / 2 / 2.5 / 3. A region without a fort is easier to take than today and a fort of the first level restores today's 2, so a fort is a choice rather than a bonus; with the AI building at a breach, 99 games of 128 survive against 104 today, and 17.4 countries are left against 15.5. Rejected: 2 / 2.5 / 3 / 3.5 (108 games, but 23.4 countries left: a map that stiffens, and conquest dearer for the player too).

### Q3: When the AI builds a fort

Greedy, breach or war, by the table: the more the AI builds, the fewer countries fall, and the fewer the player can take.

**Decision:** (the owner's) at a breach: a country builds where half the garrison of a foreign neighbour, as far as it knows, outnumbers the region's defence, the same rule by which it finds a target for war, and never over a region with no soldiers, which falls to any attacker whatever its fort and hands the fort over whole. It still raises a fort over a garrison too weak for any level to close the breach: built only where the next level or the third would close it, the same simulation on the code as built leaves 14.4 or 14.1 countries against 16.3 and 95 or 100 small countries' games survived against 100, since a fort over a weak garrison still makes a conquest dearer; the world keeps today's pace, 145 declarations and 17.4 countries left. Rejected: wherever it can pay (161 declarations and 20.6 countries left, its war chest spent without a reason), on its fronts at war only (borders bare at peace, so the first strike wins), never (121 declarations and 11.3 countries left, forts the player's alone, against one rule for every country).

### Q4: The price of a fort, and its pace

A fixed price by level (one, two and three million coins), or a price by the region's people (its taxes of one turn for each level); upkeep or none; one level a turn in a region, or as many as the treasury pays.

**Decision:** (the owner's) a fixed price, one, two and three million coins for the first, second and third level, wherever the region; no upkeep; a region rises one level a turn at most. The price reads at a glance, and the first level costs a small country such as Kazakhstan half a turn of its income; the pace makes a country prepare a border rather than buy its way out the turn a war is declared. With the pace, 97 games of 128 survive and 17.4 countries are left. Rejected: a price by the region's people (97 games and 15.7 countries, fewer forts, a price of its own for every region), as many levels a turn as the treasury pays (99 games, a threat closed by coins on the turn it comes). Upkeep was not simulated and may come later if forts stiffen the map.

### Q5: What the player sees of forts

Whether foreign forts are visible, where the level shows (the region panel, the army marker, the map), how the player orders a level, and what the turn report says of a fort built, taken or lost.

**Decision:** (the owner's) the level and the strength it gives, seen by everyone. Forts are buildings, not garrisons, so every fort is visible to every country, the AI's knowledge alike. The region panel of any region shows `Fort: level 2 · a defender is worth 2.5 attackers` / `Укрепление: 2-й уровень · сила защитника: 2,5`, and of a region without a fort `No fort · a defender is worth 1.5 attackers` / `Укреплений нет · сила защитника: 1,5`; the Russian line puts the number after a label, since `атакующих` would agree with 2 and 3 but not with 1.5 and 2.5. A region of the player's below the third level has `Fortify` beside `Move` and `Recruit`, disabled while the free treasury does not pay, and a line above with the price of the next level and the strength it brings: `Level 1 for 1,000,000: a defender worth 2 attackers` / `1-й уровень за 1 000 000 · сила защитника: 2`; the order is kept like recruitment, its price set aside from the free treasury, its line `Fortifying to level 2` with `✕` to call it back, and the fort rises as the turn ends, before the queues run. The army marker carries a tower with the level where the marker shows. A battle's line in the report names a fort that stood, `Ours: 13,251 · enemy: 6,270 · fort 2 · survived: 711` / `Наши: 13 251 · противник: 6 270 · укрепление: 2 · уцелело: 711`, and its bar carries the tower and the level on the side the fort defended. Plan 0010 is superseded where the player does not see what a defender is worth; it stays as written. Rejected: the level alone (the player would pay for an effect it cannot see).

## Implementation steps

One pull request: checks green, self-review, `/ali-review-pr-duo`, then the owner merges. This plan is committed in it.

### Step 27.1 — Forts

- Core: `GameState.forts`, the level of each region with a fort, and `GameState.fortifying`, the player's regions ordered to rise a level this turn; `FORT_STRENGTH = [1.5, 2, 2.5, 3]`, `fortStrength(level)`, `defenderStrength(state, region)` and `fortPrice(level)`, `FORT_PRICE` times the level, replace `DEFENCE_FACTOR`; `nextFort` gives the level a region of the player's may rise to, its price and strength; `fortify` and `cancelFortify`, refused for a region not the player's, at the third level or beyond the free treasury, which counts the orders as it counts recruits; in `endTurn`, the player's and the AI's forts rise and are paid before the queues run, the battle compares strength, and a fort passes or falls with its region; `aiFortify` builds at a breach, at most one region a turn, the most exposed first, never an empty one, as far as its treasury pays, by the garrisons it knows; `fortifyingCost` gives what the forts ordered cost; the AI's attacks and declarations count the defenders' strength. `Battle` gains the fort that stood. The save goes up a version and checks the forts and the orders; `RecordedTurn` gains `fortifying`, and the record goes up a version.
- Map renderer: a marker may carry an icon, drawn before its label.
- Client: the panel's fort line, the line of the next level and `Fortify`, the line of the order with `✕`; the treasury card's line of the forts ordered with their levels, under the recruitment, since the total in the bar leaves them out; the tower (`white-tower` by Lorc, game-icons.net) and the level before the garrison on the army marker, a region with a fort keeping its plate when empty or unseen; the fort in a battle's line and bar in the report; both languages.
- Replay tool: the player's forts ordered among the input, and the fort that stood in each battle.
- Smoke: under seed 180, Poland alone declares war on Czechoslovakia in the first turn; the player fortifies Czech Silesia and recruits 6,000 there, and the panel shows the strength before and after. The war smoke test meets the fort Germany raises in Saxony, and Germany takes Bohemia a turn sooner, in the second, since half of Bavaria's 42,628 outnumbers 1.5 times the 13,250 left. The capture of Upper Austria leaves the attackers less 1.5 times the defenders, rounded up, and the war between Austria and Yugoslavia comes under seed 37.
- Done when: the tests below pass, CI is green on every platform, and the owner has built a fort and lost one on the web and on a 320 px screen.

## Testing plan

- **Core (unit):** the battle at each strength, the counts whole and today's rule at 2; a fort that passes with a region taken empty and falls with one taken by storm; `fortify` and its refusals, one level a turn, the free treasury counting the orders, the order paid and the fort raised before the queues run; `aiFortify` building at a breach only, the most exposed region, within its treasury, by what it knows; the AI's attacks and declarations counting a fort; the save and the record keeping forts and orders, and refusing a level outside 1 to 3.
- **Client (component):** the fort line at each level and without a fort, in both languages; `Fortify` shown below the third level only, with its price and strength, disabled beyond the free treasury; the order's line and its `✕`; the tower on the marker; the fort in a battle's line.
- **Smoke, web (Playwright):** from Czechoslovakia under seed 180, the first report reads `Poland declares war`; Czech Silesia, fortified and with 6,000 recruits, holds in the next: `Ours: 11,730 · enemy: 23,312 · fort 1 · survived: 74`, where the same recruits without the fort would have lost it. On desktop and phone.

## Risks

- **A frozen map:** the more forts stand on the borders, the fewer regions change hands; the AI's policy (Q3) and the price (Q4) set how far.
- **A slower player:** forts make the player's own conquests dearer, a small country's most of all.
