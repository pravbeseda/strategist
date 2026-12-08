# 0025 — Reputation

## Goal

Make aggression cost a country more than the relations with its victim. Every country has a reputation, a number that the wars it starts and the regions it conquers lower and that time mends, and every other country weighs a war on it by its relations with it and its reputation together. A country that swallows its neighbours becomes the one every neighbour is readier to attack, the player's own country first of all.

This is the second plan of diplomacy, after plan 0024; treaties, whose breach a reputation gives a price, and alliances come after it.

## Scope

**In:** a reputation for every country; the events that move it; the attitude of a country towards another, its relations and that country's reputation together, which the chance of a declaration follows; what the player sees of both; the replay telling them.

**Out:** treaties and their breach; a reputation above 0, earned by keeping faith; relations of third countries moved by a war (the friends of a country attacked taking offence); peace that follows reputation; a reputation shown on the map; the AI minding its own reputation before it declares.

## Design decisions

- **Reputation belongs to a country (Q1).** `CountryState.reputation` is a whole number from −100 to 0, the same for whoever looks at it; every country starts at 0, so a game opens as it does today. The rules live in `reputation.ts`, beside `relations.ts`.
- **Aggression lowers it, a quiet turn mends it (Q2).** A war a country starts, by a declaration of the AI's or by the player's first attack, takes `REPUTATION_WAR_COST = 10` from it. Each region it takes takes `REPUTATION_CONQUEST_COST = 2`, unless the country held that region as the game began: taking back its own costs nothing. A turn in which a country started no war and took no region, its own included, moves its reputation `REPUTATION_HEALING = 1` towards 0.
- **A country weighs a declaration by its attitude (Q3).** `attitude(state, country, towards)` is the relations of the two plus the reputation of `towards`, kept within −100 and 100. `aiDeclarations` gives `declarationChance` the attitude of the declaring country towards its target, by the relations and the reputation the turn began with. Plan 0024 is superseded where the chance follows the relations alone; it stays as written.
- **The panel tells the attitude, and each country's reputation (Q4).** The line `Relations` of a foreign country tells its attitude towards the player in the same words and form, so that `friendly` still means that it does not declare war. Under it the panel of any country, the player's own too, tells `Reputation: −40` / `Репутация: −40` once it is not 0. The statistics gain a fifth ranking, by reputation, with its values: a reputation is for everyone to see.
- **Saves and records.** The save goes to version 16: each country's reputation, a whole number from −100 to 0, and 0 at turn 1. Older saves are dropped. A recorded turn keeps no reputation, since replaying the turns gives it, and the record stays at version 2.

## Open questions

### Q1: What a reputation is

**Decision:** a number of a country's own, the same for everyone, added to its relations with whoever weighs a war on it. Only the country's own acts move it, so nothing chains; it can be shown and ranked; and relations stay the business of two countries while a reputation is what everyone thinks of one. Rejected: a war that lowers the aggressor's relations with every third country (one war would move some 48 pairs, and plan 0024 turned it down as hard to tune), both at once (two brakes to tune together).

### Q2: What moves a reputation

**Decision:** a war started and each region conquered, a region the country held as the game began being free to take back; a quiet turn mends 1. The cost grows with the conquest, which is what the brake is for, and a country that only defends its own pays nothing. Taking a neighbour of six regions in one war leaves −22. Rejected: a war started alone (a whole neighbour swallowed in one long war would cost 10 once), a war started again soon after a peace costing double (it needs the day each pair made peace, which is the truce of the treaties).

### Q3: How a reputation acts

**Decision:** it is added to the relations of the two when a country weighs a declaration, the sum kept within −100 and 100. The chance stays on the straight line of plan 0024 and under its ceiling, 40 % a turn against the player; a reputation of −20 takes a neutral neighbour to 24 %, and one of −30 takes a friendly one, at 50, to 12 %: a friend turns from a conqueror. Rejected: a reputation that multiplies the chance (80 % a turn at the worst of both, and friends that mind nothing a country does to others), more calm before peace with a country of ill repute (plan 0024 left peace with the calm, for the reasons that hold here).

### Q4: What the player sees

**Decision:** the panel's line `Relations` tells the attitude, the panel of any country tells its reputation, and the statistics gain a fifth ranking. The line stays short and answers whether the country will attack, the reason for a change is one tap away on a region of the player's own, and a reputation is for everyone to see. Rejected: the attitude taken apart in the line (`strained (−30: relations +10, reputation −40)` wraps on a 320 px screen and puts three numbers in a row), the relations as they are with the reputation beside them (`friendly` could then declare war).

## Implementation steps

Each step is one pull request: checks green, self-review, `/ali-review-pr-duo`, then the owner merges. This plan is committed in the first pull request.

### Step 25.1 — Reputation kept and shown

- Core: `CountryState.reputation`; `reputation.ts` with `withReputations`, which gives every country the reputation a turn leaves it; `warsStarted` in `relations.ts`, which names who started each war of a turn, for both; `endTurn` calling them; the ranking by reputation; the save at version 16.
- Client: the panel's line `Reputation`; the fifth ranking; the translations.
- Replay: the reputations that fell in a turn, each country with its new value, and in the standing the reputation of each country listed that is not clean; a reputation that mends does so by 1 a turn and is not told.
- The AI still reads the relations alone.
- Done when: the tests below pass, CI is green on every platform, and the owner has seen their reputation fall with a war and a conquest and mend after them, on the web and on a 320 px screen.

### Step 25.2 — The attitude

- Core: `attitude`; `aiDeclarations` drawing against the chance it gives.
- Client: the panel's line `Relations` telling the attitude.
- Replay: beside each war roll, the attitude and its two parts.
- A simulation of the real scenario with the AI reading reputations and blind to them: the declarations, the countries left and the largest country's share of the regions; the sizes are set from it.
- Done when: the tests below pass, CI is green on every platform, and the owner has seen a neighbour at peace with them turn strained as their reputation fell.

## Testing plan

- **[25.1] Core (unit):** every country starts at 0; a declaration and the player's first attack each take `REPUTATION_WAR_COST` from whoever started the war, once for a war, and nothing from the country attacked; a region taken takes `REPUTATION_CONQUEST_COST` from its captor, and nothing when the captor held it as the game began; a turn without a war started or a region taken mends `REPUTATION_HEALING` and stops at 0, and a turn with either mends nothing, a region of the country's own taken back included; a reputation stays within −100 and 0; the ranking orders by reputation, with values; the save keeps it and refuses one above 0, below −100, not whole or not 0 at turn 1; the same state gives the same turn.
- **[25.1] Client (component):** the panel's line for a foreign country and for the player's own, absent at 0, in both languages; the fifth ranking with its values.
- **[25.1] Replay (unit):** the reputations that fell, each country with its new value, and none that mended; the reputation in a country's line of the standing, absent when clean.
- **[25.1] Smoke, web (Playwright):** after the attack on Saxony the panel of a region of the player's reads `Reputation: −10`, and Saxony's has no such line.
- **[25.2] Core (unit):** `attitude` adds the reputation of the country weighed to the relations of the two, not that of the country weighing, and stays within −100 and 100; a country draws against the chance its attitude gives, for the player and for another country; a friendly country declares once the other's reputation takes its attitude below `FRIENDLY_RELATIONS`.
- **[25.2] Client (component):** the line `Relations` tells the attitude, its word following the sum, in both languages.
- **[25.2] Replay (unit):** a war roll tells the attitude and its parts.

## Risks

- **Everyone on the leader.** The country that conquers most draws a war from every neighbour that finds a breach. Accepted: this is the brake the plan is for, and the simulation sets its strength.
- **A defender made infamous.** A country attacked that goes on to take its attacker's land pays for each region as a conqueror. Accepted: taking back its own is free, and land beyond that is conquest whoever began the war.
- **A small brake between the AI's countries.** Their base chance is 5 % a turn, so the worst reputation takes it to 10 %. Accepted: the simulation shows whether the largest country's share falls; the sizes are constants.
- **Older saves dropped.** A game in progress ends with step 25.1. Accepted: the owner is the only tester.
