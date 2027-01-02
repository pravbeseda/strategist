# 0040 — The peaceful road: the order of the next steps

## Goal

Give a peaceful country something to do and something to win. In the owner's game of 2026-12-21, 100 turns as Romania, nobody attacked, welfare reached 82, the neighbours' regions rebelled for Romania again and again and always in vain, and there was little to decide.

This is a roadmap, not a plan of one step. It orders the owner's ideas and a few taken from other games. Each step gets a plan of its own, with its questions decided one at a time and its mechanic simulated first, and this file is updated when the order changes.

## Order

Decided by the owner, 2026-12-21: the peaceful stages first. Rejected: war first (the largest rework of the state, and peace stays as empty as it is), the economy first (it needs data for every region, and relations between countries stay as they are).

### Stage 1 — Influence

1. **Influence apart from nationality.** The people of a region hold a goodwill towards countries. Culture raises it, in the next region and beyond, less with distance. Abroad, culture no longer turns the people of a region into another nation.
2. **Regions leave by influence.** A region goes over to the country it favours. That country takes it in, which its former holder resents, or gives it back, which improves their relations. This replaces the rebellions of plan 0033.

### Stage 2 — Treaties

3. **Open borders,** a treaty of two countries, and a mode of the map that colours each region by its people's goodwill towards the player, so that the reach of influence shows at a glance. Trade reaches beyond the neighbours, with or without a treaty, and relations warm faster under one. A screen of diplomacy is put off (plan 0043).
4. **Investments** in the economy of another country: a poor one pays more, at a higher risk.
5. **Migration** across open borders to a better life, gradual. From then on it is the main thing that changes the nations of a region.

### Stage 3 — Alliances and a peaceful victory

6. **The AI weighs the strength of whole countries** before it declares a war, the allies of its target included. Today it looks for one weak garrison across its border. An alliance deters nobody without it.
7. **Defensive alliances,** and **a guarantee of independence** a strong country gives a small one (after Europa Universalis IV).
8. **Economic unions,** a deeper form of open borders.
9. **Coalitions** of the countries that fear an aggressor (after Europa Universalis IV).
10. **A peaceful victory** (after Civilization). Today a game is won only by holding every region. Regions may join without a war, but to win every last one of them that way is no goal a peaceful player can set. The military victory then asks for every country outside the alliance, as plan 0013 foresaw.

### Stage 4 — War

11. **Armies of several countries in one region.** A region keeps one number of soldiers today, all of them its holder's. The three steps after this one stand on this rework.
12. **Passage of troops** through the land of another country.
13. **Battles longer than a turn,** with losses on both sides.
14. **What to do with a captured region:** occupy it, give it back to its former holder, or plunder it and leave.
15. **Training, and a surcharge for a large army** (plan 0048), taken before the investments of step 4 by the owner's decision of 2026-12-25. Plan 0030 (pull request #73, closed) simulated training alone and found no gain, since recruits buy more strength for a coin; it pays once it is paid for each soldier and a large army costs more for each.

Steps 6, 7 and 11 to 13 are taken before the investments of step 4 by the owner's decision of 2026-12-31, in the order of plan 0058: the look of units, battles longer than a turn, alliances, then commanders. Only an ally lets troops through, so the passage comes with the alliance.

### Stage 5 — Economy

16. **Industry.**
17. **Resources** of some regions.

### Between the stages

**Events with a choice** (after Crusader Kings) give a quiet turn a decision. They depend on no stage and can follow any.

**Rich countries dare more** (plan 0051), taken before the investments of step 4 by the owner's decision of 2026-12-27: in the owner's game of 1714 turns more than half of them told nothing and asked for nothing, since the AI hoarded and never declared a war.

**The level of the spies** (plan 0052), and the chance of an attack they tell, taken before the investments too by the owner's decision of 2026-12-27: spies whose coins count for one turn gave a peaceful country nothing.

**Disbanding soldiers** (plan 0053), the owner's idea of 2026-12-28: until then an army shrank only in battle or by bankruptcy.

**The budget over the turns** (plan 0054), the owner's request of 2026-12-28: a chart of where the income comes from and where it goes.

**Nations of the regions** (plan 0063), brought back before the migration of step 5 by the owner's decision of 2027-01-02: a region begins with a mix by its neighbours, and its children are of the nation of its holder.

**Handing regions over** (plan 0064), by the owner's decision of 2027-01-02: a region may go to its first owner or to a country whose nation is 30 % of its people, a destroyed country lives again by one, and the region panel tells no attitudes.

## Why this order

- **Influence comes before any repair of the rebellions,** since they go by the largest nation of a region, which step 1 takes away from culture abroad.
- **Investments need no industry.** Taxes go by the square of welfare and welfare grows more dearly the higher it is, so a poor country already gains the most from a coin.
- **Migration follows open borders,** the only way it can go, and step 1, which leaves nations to it.
- **Passage, long battles and occupation come together,** since all three need step 11.

## Figures

By scripts on the core of 4ed9cd8, not in the repository.

**Rebellions.** Romania played by a peaceful script, 25 % of its income on culture and 20 % of its budget on welfare, 32 games of 100 turns a row. At the start of a rebellion the median garrison is worth 67 waves of its partisans, and a rebellion has four. The risings won count those after a capture too, so they can pass the rebellions. When plan 0033 was built, 12 % of the world's rebellions were won; now 3 % at most are.

| Rule                                                                | Rebellions for Romania a game | Risings won for it | Countries left of 51 at turn 100 |
| ------------------------------------------------------------------- | ----------------------------- | ------------------ | -------------------------------- |
| Now                                                                 | 21.1                          | 0.3                | 35.3                             |
| 15 times the partisans                                              | 17.6                          | 2.4                | 31.3                             |
| A quarter of the nation's share of the garrison goes over each turn | 17.7                          | 2.2                | 35.3                             |
| The region leaves without a fight, 1 % a turn                       | 2.3                           | 2.4                | 34.0                             |
| The region leaves without a fight, 3 % a turn                       | 4.1                           | 4.2                | 32.6                             |

**Investments.** What a coin put into a country's welfare adds to its taxes each turn, as the game begins and while that welfare lasts: 0.38 in Syria, 0.06 in Romania, 0.01 in Switzerland. Syria pays it back in 3 turns, so investments need a limit beside the risk.

**Trade beyond the neighbours.** As the game begins, in parts of the taxes:

| Country  | Its neighbours | Their neighbours would add |
| -------- | -------------- | -------------------------- |
| Romania  | 5 %            | 17 %                       |
| Estonia  | 14 %           | 34 %                       |
| Portugal | 4 %            | 6 %                        |
| Germany  | 5 %            | 7 %                        |
| Georgia  | 22 %           | 39 %                       |

## Questions left to the plans of the steps

- **Step 1:** how influence grows and fades with distance; whether a holder's culture still changes the nations of its own regions; whether partisans, own land and the reputation a conquest costs go by the nation or by the influence; what the rebellions go by until step 2 replaces them, so that culture abroad is never without effect.
- **Step 2:** decided in plan 0042: one battle, a turn after the rebellion begins, so that the holder may answer.
- **Step 3:** decided in plan 0043: trade reaches every country, less with distance, and closed borders sour nothing.
- **Step 4:** what an investor risks: a war, a change of the holder, a fall of welfare.
- **Step 10:** what a peaceful victory asks for.
- **Step 12:** decided in plan 0058: an alliance alone.

## Risks

- **Every step needs the AI to play it.** A treaty the AI signs too readily calms the world until nothing happens: with a mission always kept by every country, the world of plan 0038 grew too calm. The AI decides by chance, and each step is simulated over 400 turns.
- **The figures above cover 100 turns at most,** and none covers a player who conquers.
