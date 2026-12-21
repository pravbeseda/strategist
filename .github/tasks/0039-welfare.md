# 0039 — Welfare

## Goal

Give every country a welfare of its people, from 1 to 100, which a share of its budget raises, wear and wars lower, and a captured region mixes into. A people that lives well pays more taxes, trades more and draws the regions of its nation over from a poorer neighbour, so that peace has something to build beside the army and the culture.

## Scope

**In:** the welfare of each country and its start by real statistics; the share of the budget for it, the player's by a slider and the AI's by its situation; the taxes and the trade by it; the rebellions by it.

**Out:** the welfare of a single region; the morale of soldiers; the growth of the population by welfare (at 0.5 % a year nobody would notice it); the AI weighing what a war costs its welfare before it declares one.

## Design decisions

- **One number of a country, kept unrounded,** `CountryState.welfare`, beside `welfareShare`, the whole percent of the budget that goes to it.
- **It grows ever more dearly and wears out (Q1, Q6).** A turn changes it by `0.05 × share × (1 − welfare / 100) − 0.1 − 0.25 × enemies`, held to 1 and 100. In peace 5 % of the budget holds 60, 10 % holds 80 and 20 % holds 90: `holdingShare(welfare) = 2 / (1 − welfare / 100)`.
- **The share is of the taxes and the trade less the sanctions,** as a mission's cost is, and is paid before the upkeep. A share of what is left would be free for a country whose army eats all it earns. It is 50 % at most, so that with a mission it never takes all there is.
- **A war costs by the enemies (Q4),** the same for an empire and for a small country.
- **A region brings the welfare of the country it was taken from:** the welfare of a country is the mean of its regions by their people, each at the welfare of whoever held it as the turn began, before the turn's own change. The country that lost the region keeps its welfare. Risings count as battles do.
- **Taxes go by the square of the welfare:** a person pays `(welfare / 63)²` coins a turn. 63 is the mean of the start, `AVERAGE_WELFARE`, so the world's taxes begin as they are now. The trade of a pair takes the taxes of the two in place of their people.
- **The start is the income a person (Q3):** `100 × √(GDP / 100 000)`, held to 100, by the World Bank's GDP per capita at purchasing power parity (`NY.GDP.PCAP.PP.KD`, 2025, Syria 2022). With the square above, the first taxes of a person are in proportion to the real GDP. Yugoslavia, with Kosovo, and Czechoslovakia take the mean of their parts by people. No country lacks data.
- **A country starts with the share that holds its welfare (Q5),** up to 25 %: 3 % in Syria, 6 % in Russia, 10 % in Germany, 25 % in Norway. The player's slider starts there too.
- **The AI holds what it has and invests by its situation (Q5).** Its aim is `holdingShare + 5 × spared × war`, up to 25 %: `spared` is what the soldiers its borders lack leave of its means, as in `cultureAim`, and `war` is 0.6 at war and 1 at peace. The share goes a fifth of the way to the aim each turn and strays by a roll of up to 3 points either way. It is rolled last, for the turn that begins, so that a budget follows the state alone.
- **A region rebels for the better life (Q2):** `rebelsFor` compares the sum of the welfare and the reputation, in place of the reputation alone. The other conditions stay.
- **The screen.** The treasury card gets a line with a slider, which says what welfare the share holds. The country's tab of the region panel shows the welfare under the reputation, with what the last share and the wars do to it a turn. The statistics rank the countries by it, with values. The attack dialog tells what a capture does to it, since a region less than half as well off lowers the taxes at first.

## Questions

### Q1: How welfare grows

By the share alone, `+0.02 × share`; or ever more dearly, with wear.

**Decision:** (the owner's, 2026-12-21) with wear. Rejected: the share alone (69 % of the countries stand at 99 or more by turn 200, and the slider may then go to 0 for free).

### Q2: What welfare gives

The economy; the economy and the rebellions; these and the morale of soldiers.

**Decision:** (the owner's, 2026-12-21) the economy and the rebellions, a pull request each. The owner's condition: investing in welfare has to pay in the long run. Hence the square. In proportion to welfare, 20 % of the budget never earns more than 10 %; by the square it does after 98 turns from a welfare of 74 and after 228 from 85, at the pace of Q6, and 19 % is the best share in the long run.

### Q3: The scale of the start

The UN human development index; the income a person.

**Decision:** (the owner's, 2026-12-21) the income. Rejected: the index (23 of 51 countries start at 90 or more, and the world grows poorer from the first turn), the index stretched from 30 (the same, more slowly).

### Q4: What a war costs

By the enemies; by the soldiers lost.

**Decision:** (2026-12-21) by the enemies, the owner's first rule. By the losses, a turn of war costs the largest country 0.24 and the others 0.71; by the enemies 0.63 and 0.59, all before Q6 halved the toll.

### Q5: How the AI spends

Always 10 %; by its situation.

**Decision:** (the owner's, 2026-12-21) by its situation, a country better off at the start spending more from the start. Rejected: one aim of 20 % for all (the difference is gone in 15 turns), an aim the army and a war cut as a whole (a poor country falls below what holds its welfare and never recovers: 23 countries are left at turn 400).

### Q6: How fast welfare moves

Raised by the review of step 39.1: a poor country that spends all the slider lets it pays its investment back in 6 turns, far from the long run the owner asked for. The growth, the wear and the toll of a war as they were, half of them, or a quarter; the shares that hold a welfare stay the same.

**Decision:** (the owner's, 2026-12-21) half. Rejected: as they were, a quarter (the slider would show next to nothing in a game).

|                                                | As they were | **Half** | A quarter |
| ---------------------------------------------- | ------------ | -------- | --------- |
| Syria at 50 % of the budget pays it back after | 6 turns      | **11**   | 20        |
| Syria goes from 21 to 80 in                    | 31 turns     | **62**   | 123       |
| Russia at 20 % pays it back after              | 27 turns     | **53**   | 105       |
| Ten turns of a war take from the taxes         | 10 %         | **5 %**  | 3 %       |

## Simulation

Seeds from 1000, 5000, 9000 and 13000 in steps of 7919: 40 worlds of 400 turns with an idle Iceland, each step on the built core, that of step 39.2 with its one change of `rebelsFor` on a copy (the scripts are not in the repository). The small countries are eight, over 120 turns, 128 games, defending by a script.

| Turn 400                                         | Before | Step 39.1 | Step 39.2 |
| ------------------------------------------------ | ------ | --------- | --------- |
| Countries left                                   | 29.0   | 26.0      | 27.4      |
| Largest country, regions                         | 55     | 60        | 57        |
| Regions of 277 under 100 soldiers                | 61     | 63        | 56        |
| Soldiers, millions                               | 39     | 31        | 31        |
| Wars declared, turns 201 to 400                  | 18     | 20        | 15        |
| Taxes a person, the start at 100                 | 100    | 119       | 127       |
| Rebellions, turns 201 to 400                     | 256    | 279       | 1064      |
| Welfare, the median country                      | —      | 75        | 77        |
| Share of the poorest and the richest third, %    | —      | 10 / 20   | 10 / 22   |
| Small countries that live, the slider left alone | 120    | 110       | 116       |
| Small countries that live, 15 % for welfare      | 120    | 111       | 112       |

The mean of 40 worlds errs by about 0.6 countries and 1.5 million soldiers.

## Implementation steps

Each step is one pull request: checks green, self-review, `/ali-review-pr-duo`, then the owner merges. This plan is committed in the first one.

### Step 39.1 — Welfare and the economy

- Pipeline: the GDP of each country in `maps/europe/welfare.ts`; `Scenario.welfare` by it; `loadWorld` checks it.
- Core: `welfare.ts` with the growth, the mixing, `holdingShare` and `setWelfareShare`; `Budget.welfare`; the taxes and the trade by welfare; `aiWelfare`, sharing `spared` with `cultureAim`; `newGame` with the first shares; the ranking; the save at version 22 and the record at version 6.
- Client: the slider, the panel, the statistics and the attack dialog, in both languages; the credit of the World Bank in the settings and `README.md`.
- Replay tool: the welfare and its share in the standing, the player's share in the turn.

### Step 39.2 — Rebellions by welfare

- Core: `rebelsFor` by the sum.
- Client: the texts of the panel, where they name the reason.
- The simulation on the built core, for both steps.

## Testing plan

- **[39.1] Core (unit):** the growth at a few welfares and shares, the share that holds each; the enemies; both bounds; a region taken from a richer and from a poorer country, by battle and by a rising; the budget of a country whose army eats its income; the taxes at 63 and at others; the trade of a rich and a poor country, the same for both; the AI's aim with borders manned and bare, at war, at its limit, and its step and stray; the save and the record and what they refuse.
- **[39.1] Pipeline (unit):** a welfare from 1 to 100 for every country; the world's first taxes within 1 % of its people.
- **[39.1] Client (component):** the slider and what it holds, the panel, the ranking, the attack dialog, both languages.
- **[39.1] Smoke, web (Playwright):** the slider moved, the turn ended, the welfare changed.
- **[39.2] Core (unit):** a region that rebels for a better life at equal reputations, and one held by a worse reputation outweighed by its welfare.

## Risks

- **A poorer late game after step 39.1.** A part of every budget goes to the people, so there are a fifth fewer soldiers and three fewer countries. `AI_WELFARE_GROWTH` is the knob.
- **Four times the rebellions.** If games show too much noise, `REBELLION_CHANCE` is the first knob.
- **A small country has it a little harder:** 110 to 116 of 128 live against 120.
- **Poor countries start poor.** The army takes about 30 % of what Syria and Palestine earn at first; none starts in debt.
- **Older saves and records dropped,** in step 39.1.
