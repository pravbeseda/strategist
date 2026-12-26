# 0045 — One budget, shared out

## Goal

A country has a few basic expenses, and the player's task is to find their best ratio: citizens who live well, neighbours who want to join, an army that can fight. Today the three sliders of the treasury card measure three different things. Welfare takes a percent of what is collected, the spies take coins for each border, and culture takes a percent of whatever those two and the army leave. In the owner's game as Belarus (build 574473d) the spies' sum was raised on turn 518 and took 173M of an income of 243M; culture rose from 80 to 90 % on its slider and fell from 0.83 to 0.30 coins a person. By turn 600 the regions that liked Belarus best had gone from 39 of 39 to 15.

This is the first of three plans agreed on 2026-12-24: the budget, then an accumulated level of culture, then the statistics window with charts.

## Scope

**In:** what a budget is and how it is shared out; the shares of the player and of the AI; the treasury card; the save and the record.

**Out:** how culture moves the attitudes, which the next plan changes; a share for the army, which comes with a level of the army and a supply limit (plan 0040, step 15).

## Design decisions

- **The army first, then the shares (the owner's, 2026-12-24).** The upkeep and the mission are taken off what is collected, the taxes and the trade less the sanctions. What they leave is the budget, and its 100 % is what the sliders share out. Rejected: a slider for the army that pays its upkeep and recruits, which another slider could push below the upkeep, so that soldiers desert by accident; a level of the army now, which plan 0030 found worth less than recruits until soldiers are dear.
- **Three shares: welfare, spies, culture,** each a whole percent, 100 in all at most. What they leave goes to the treasury, which pays for recruits and forts as before. Rejected: only culture as a share of what is collected; today's rule.
- **Raising a share past 100 % in all lowers the others in proportion; lowering one only grows what is left (the owner's rule).** `withShare` gives it, in whole percents that come to exactly 100. While a slider is held the others are worked out from where they stood, so they come back if it does; once it is let go they stay. (Changed with plan 0049: they come back until another line moves, and a locked one keeps its percent. Dropped for the player with plan 0050: a share moves alone.)
- **The spies' share is split evenly between the borders,** in whole coins a border. New borders no longer raise the spending by themselves; they thin it.
- **Welfare grows by the coins spent, not by the share shown.** The rule of plan 0039 stays as it is, now over the percent of all that is collected that goes to welfare (`welfarePart`). A country whose army eats most of its taxes thus gets little welfare for a high share. Were the growth to follow the share itself, an army would cost welfare nothing.
- **Welfare may take all of the budget.** The limit of 50 % of plan 0039 was there so that welfare and a mission together never took more than was collected, which the shares cannot do.
- **The AI keeps its rules in the new measure.** Its aim for welfare is a part of what is collected, turned into a share by `shareFor`. Its spies start at 1 %, move by a quarter and stop at 5 % at peace and 20 % at war. Culture aims at up to 50 % of the room the other two leave. That is a smaller number than before for the same coins, so a share of it held the AI back from war less; `AI_CULTURE_RESTRAINT` goes from 1.5 to 2 to make up for it.
- **Versions.** `CountryState.shares` replaces `culture`, `espionage` and `welfareShare`, so `SAVE_VERSION` is 26 and `RECORD_VERSION` 9: a game begun before does not load.

## Simulation

48 worlds of 400 turns a column, Romania, Hungary, Czechoslovakia and Austria in turn played by a peaceful script that spends 20 % of what it collects on welfare and 40 % of the rest on culture. (Corrected with plan 0046: the script named Czechoslovakia by an id the scenario does not have, so every fourth world had no player. The figures of the player are means that count those worlds as nothing joined; those of the world stand.) The scripts are not in the repository.

| Over 48 worlds                    | Today      | This plan, `AI_CULTURE_RESTRAINT` 1.5 | **This plan, built, 2** |
| --------------------------------- | ---------- | ------------------------------------- | ----------------------- |
| Countries left at turn 200        | 34.0 ± 0.5 | 32.7 ± 0.5                            | **34.4 ± 0.4**          |
| Countries left at turn 400        | 31.9 ± 0.6 | 29.9 ± 0.6                            | **32.1 ± 0.5**          |
| Largest country at turn 400       | 41.0 ± 1.9 | 39.2 ± 1.0                            | **39.7 ± 1.2**          |
| Wars declared, turns 1 to 200     | 65.8 ± 2.0 | 71.8 ± 2.0                            | **68.5 ± 1.9**          |
| Wars declared, turns 201 to 400   | 10.8 ± 0.7 | 15.3 ± 1.1                            | **13.0 ± 0.9**          |
| Regions that left their holder    | 65.7 ± 4.0 | 65.8 ± 4.0                            | **60.3 ± 4.1**          |
| Joined the player by turn 200     | 3.3 ± 0.7  | 4.7 ± 0.9                             | **3.6 ± 0.8**           |
| Soldiers at turn 400, M           | 36.5 ± 0.9 | 37.9 ± 1.0                            | **39.4 ± 1.2**          |
| Welfare of the people at turn 400 | 74.6 ± 0.6 | 73.5 ± 0.6                            | **74.5 ± 0.7**          |

The world stays as it is within about two errors in every row; the wars of the second half and the soldiers are the two to watch.

## Implementation steps

One pull request: checks green, self-review, `/ali-review-pr-duo`, then the owner merges.

- `shares.ts`: `withShare`, `setShares`, `areShares`. `budget.ts`: the budget with what is collected, the disposable part and each share in coins.
- `ai.ts`: `aiShares`. `turn.ts`: every country pays by its shares.
- Client: the treasury card, the welfare line of the region panel, both languages. `tools/replay`: the shares in the report.

## Testing plan

- **Core:** the proportion and the sum of 100 for any shares; shares refused; the budget's parts, also with an army that leaves nothing; welfare by the coins; the spies' even split; the AI's shares and their room; the save and the record round-trip, a record whose shares would push each other out of place included.
- **Client:** the three sliders, the others following one that moves and coming back with it, the numbers, both languages.
- **Smoke:** the spies' and the welfare sliders by their new names and numbers; the card on a phone 320 px wide.

## Risks

- **Whole percents are coarse for the spies of a large country.** One percent may be more than a neighbour's whole sum. If it gets in the way, the next step is half percents.
- **Welfare may be raised at full tilt from the first turn** at the price of everything else. Plan 0039 found the slope sane at 50 %; watch the next played game.
