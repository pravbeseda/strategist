# 0025 — Reputation

## Goal

Make aggression cost a country more than the relations with its victim. Every country has a reputation, a number that the wars it starts and the regions it conquers lower and that time mends, and a country of ill repute collects less of its taxes: the worse its reputation, the smaller the army it can pay. A country that swallows its neighbours grows poorer for it, the player's own first of all.

This is the second plan of diplomacy, after plan 0024; treaties, whose breach a reputation gives a price, and alliances come after it.

## Scope

**In:** a reputation for every country; the events that move it; the taxes it costs a country, its sanctions; what the player sees of both; the replay telling the reputations.

**Out:** treaties and their breach; a reputation above 0, earned by keeping faith; relations of third countries moved by a war (the friends of a country attacked taking offence); peace that follows reputation; a declaration of war that follows it (Q3); a reputation shown on the map; the AI minding its own reputation before it declares, or declaring war only on a country it can match.

## Design decisions

- **Reputation belongs to a country (Q1).** `CountryState.reputation` is a whole number from −100 to 0, the same for whoever looks at it; every country starts at 0, so a game opens as it does today. The rules live in `reputation.ts`, beside `relations.ts`.
- **Aggression lowers it, a quiet turn mends it (Q2).** A war a country starts, by a declaration of the AI's or by the player's first attack, takes `REPUTATION_WAR_COST = 10` from it. Each region it takes takes `REPUTATION_CONQUEST_COST = 2`, unless the country held that region as the game began: taking back its own costs nothing. A turn in which a country started no war and took no region, its own included, moves its reputation `REPUTATION_HEALING = 1` towards 0.
- **A reputation costs a country its taxes (Q3).** `budget` withholds from a country's taxes the share its reputation is of the worst: at −40 it collects 40 % less, at −100 nothing, and its soldiers then desert as they do from any treasury that cannot pay them. `Budget.sanctions` holds what is withheld, and the income is the taxes less the sanctions and the upkeep; the spies are paid from that income, so their ceiling falls with it. A turn pays by the reputation it began with. The chance of a declaration stays with the relations, as plan 0024 set it.
- **The panel and the statistics tell the reputation, the treasury card what it costs (Q4).** The panel of any country, the player's own too, tells `Reputation: −40` / `Репутация: −40` once it is not 0, under the relations of a foreign country, which stay those of plan 0024. The statistics gain a fifth ranking, by reputation, with its values: a reputation is for everyone to see. Under the taxes the treasury card gains `Sanctions` / `Санкции`, noted `Reputation -40: 40% of the taxes` / `Репутация -40: 40 % налогов` in the card's own numbers, once the player's reputation is not 0.
- **Saves and records.** The save goes to version 16: each country's reputation, a whole number from −100 to 0, and 0 at turn 1. Older saves are dropped. A recorded turn keeps no reputation, since replaying the turns gives it, and the record stays at version 2. Step 25.2 changes the shape of neither.

## Open questions

### Q1: What a reputation is

**Decision:** a number of a country's own, the same for everyone; what it then does is Q3's. Only the country's own acts move it, so nothing chains; it can be shown and ranked; and relations stay the business of two countries while a reputation is what everyone thinks of one. Rejected: a war that lowers the aggressor's relations with every third country (one war would move some 48 pairs, and plan 0024 turned it down as hard to tune), both at once (two brakes to tune together).

### Q2: What moves a reputation

**Decision:** a war started and each region conquered, a region the country held as the game began being free to take back; a quiet turn mends 1. The cost grows with the conquest, which is what the brake is for, and a country that only defends its own pays nothing. Taking a neighbour of six regions in one war leaves −22. Rejected: a war started alone (a whole neighbour swallowed in one long war would cost 10 once), a war started again soon after a peace costing double (it needs the day each pair made peace, which is the truce of the treaties).

### Q3: How a reputation acts

**Decision:** (the owner's, after the simulation of step 25.2) sanctions: a reputation withholds its share of a country's taxes, all of them at −100. It was first decided as a reputation added to the relations a country weighs a declaration by, and built so. Sixteen games of the real scenario over 120 turns with an idle player then gave the largest country 52 % of the regions against 45 % without it, and between 48 % and 55 % in every size tried: a weak neighbour that declares war on a giant hands it a war the giant wins. Sanctions gave 33 % in a trial patch of the turn's income alone, and 21 % as step 25.2 built them, the spies' ceiling falling too. Rejected: the reputation added to the relations (it feeds the leader), sanctions of half that strength (42 %, within the noise of 45 %), a reputation that multiplies the chance of a declaration, more calm before peace with a country of ill repute (plan 0024 left peace with the calm). A rule that keeps the AI from declaring war on an army much larger than its own gave 33 % too, with 23 countries left against 15: it is the AI's tactics, for a plan of its own.

### Q4: What the player sees

**Decision:** the panel of any country tells its reputation and the statistics gain a fifth ranking, as step 25.1 built; a reputation is for everyone to see. The question was asked while a reputation was to be added to the relations, and chose the line `Relations` to tell that sum; with the answer to Q3 changed, the line stays the relations of the two, and the treasury card tells what a reputation costs, beside the taxes it is taken from.

## Implementation steps

Each step is one pull request: checks green, self-review, `/ali-review-pr-duo`, then the owner merges. This plan is committed in the first pull request.

### Step 25.1 — Reputation kept and shown

- Core: `CountryState.reputation`; `reputation.ts` with `withReputations`, which gives every country the reputation a turn leaves it; `warsStarted` in `relations.ts`, which names who started each war of a turn, for both; `endTurn` calling them; the ranking by reputation; the save at version 16.
- Client: the panel's line `Reputation`; the fifth ranking; the translations.
- Replay: the reputations that fell in a turn, each country with its new value, and in the standing the reputation of each country listed that is not clean; a reputation that mends does so by 1 a turn and is not told.
- The AI still reads the relations alone.
- Done when: the tests below pass, CI is green on every platform, and the owner has seen their reputation fall with a war and a conquest and mend after them, on the web and on a 320 px screen.

### Step 25.2 — Sanctions

- Core: `Budget.sanctions`; `budget` reading the country's reputation, and `REPUTATION_LIMIT` beside the taxes it scales; the turn's income and the spies' ceiling following it.
- Client: the treasury card's line `Sanctions` with its note.
- A simulation of the real scenario with sanctions and without: the declarations, the countries left and the largest country's share of the regions.
- Done when: the tests below pass, CI is green on every platform, and the owner has seen sanctions in the treasury card after a war, on the web and on a 320 px screen.

## Testing plan

- **[25.1] Core (unit):** every country starts at 0; a declaration and the player's first attack each take `REPUTATION_WAR_COST` from whoever started the war, once for a war, and nothing from the country attacked; a region taken takes `REPUTATION_CONQUEST_COST` from its captor, and nothing when the captor held it as the game began; a turn without a war started or a region taken mends `REPUTATION_HEALING` and stops at 0, and a turn with either mends nothing, a region of the country's own taken back included; a reputation stays within −100 and 0; the ranking orders by reputation, with values; the save keeps it and refuses one above 0, below −100, not whole or not 0 at turn 1; the same state gives the same turn.
- **[25.1] Client (component):** the panel's line for a foreign country and for the player's own, absent at 0, in both languages; the fifth ranking with its values.
- **[25.1] Replay (unit):** the reputations that fell, each country with its new value, and none that mended; the reputation in a country's line of the standing, absent when clean.
- **[25.1] Smoke, web (Playwright):** after the attack on Saxony the panel of a region of the player's reads `Reputation: −10`, and Saxony's has no such line.
- **[25.2] Core (unit):** `budget` withholds nothing at a clean reputation, 40 % of the taxes at −40 and all of them at −100, and its income is the taxes less the sanctions and the upkeep; a turn pays by the reputation it began with; a country at the worst reputation collects nothing, and its soldiers desert; the spies' ceiling follows the income left.
- **[25.2] Client (component):** the card's line `Sanctions` with its note under the taxes, in both languages, absent at a clean reputation; the income left.
- **[25.2] Smoke, web (Playwright):** after the attack on Saxony the treasury card reads `Reputation -10: 10% of the taxes` in its line of sanctions.

## Risks

- **A conqueror that cannot pay its army.** At the worst reputation a country collects no taxes, and its soldiers desert until the treasury pays the rest. Accepted: this is the brake the plan is for, and the leading conqueror of the simulation reaches it by turn 40; the sizes are constants, tuned from played games.
- **A defender made infamous.** A country attacked that goes on to take its attacker's land pays for each region as a conqueror. Accepted: taking back its own is free, and land beyond that is conquest whoever began the war.
- **A simulation without a player.** The figures behind Q3 come from games an idle player watched, so they tell how the AI's countries fare and not how sanctions feel in the player's hands. Accepted: the owner's games tell that.
- **Older saves dropped.** A game in progress ends with step 25.1. Accepted: the owner is the only tester.
