# 0024 — Relations between countries

## Goal

Give wars a reason. Every pair of countries has relations, a number that the wars between them and the enemies they share move, and a country's chance to declare war follows it: a neighbour wronged attacks sooner, one that fights the same enemy holds back. The player reads how each country stands with theirs.

This is the first plan of diplomacy, which plans 0009 to 0016 left for later; treaties, a reputation and alliances build on it.

## Scope

**In:** relations of every pair of countries; the events that move them; the chance of a declaration of war following them; the relations with the player in the panel of a foreign country; the replay telling the relations and the chance beside each war roll.

**Out:** treaties (a truce, a pact of non-aggression), alliances, guarantees and joining a war; a reputation, what third countries think of an attack; gifts or any other action of the player's that moves relations by itself; relations a scenario starts with; the relations of two other countries shown to the player; a map coloured by relations; the AI choosing which enemy to fight.

## Design decisions

- **Relations belong to a pair.** `Relation` holds `sides`, two countries in the order of their ids as a `War` does, and `value`, a whole number from −100 to 100; `GameState.relations` holds the pairs whose value is not 0, which a turn leaves in the order of the pairs, and `relationsBetween(state, one, other)` gives 0 for the rest. Every pair starts at 0, so a game opens as it does today. The pairs of a country destroyed are dropped, the player's kept as their wars are. The rules live in `relations.ts`, beside `espionage.ts`. Rejected: a number each way (the player's side of a pair is the player's own mind, so half the numbers would mean nothing), a number for every pair stored (1,225 pairs of which a game moves a few dozen).
- **Wars spoil relations, a shared enemy mends them (Q1).** A war started, by a declaration of the AI's or by the player's first attack, takes `WAR_GRIEVANCE = 40` from the pair. Each region one of the pair takes from the other takes `CAPTURE_GRIEVANCE = 5`. As a turn ends, after its declarations and its peace: a pair at war keeps its relations; a pair at peace whose countries are both at war with one same country gains `SHARED_ENEMY_GAIN = 3`, once however many enemies they share; every other pair moves `RELATIONS_HEALING = 1` towards 0. Peace moves nothing by itself: the healing starts with it.
- **The chance of a declaration follows the relations (Q2).** A country still draws for each neighbour at peace with it on which its attack finds a target, in the same order. `declarationChance(base, relations)` gives what it draws against, by the relations the turn began with: the base at 0, twice the base at −100 and nothing from `FRIENDLY_RELATIONS = 50` up, in a straight line on each side of 0. A friendly country still draws, so that relations by themselves do not change which number the seed gives a pair; a declaration they bring or prevent does, since a country draws nothing against a neighbour that has just declared war on it. The base stays `WAR_CHANCE` against the player and `AI_WAR_CHANCE` against another country. `WarRoll` gains the chance it drew against. Plans 0011 and 0016 are superseded where every pair draws against one chance; they stay as written.
- **Peace stays with the calm (Q3).** The AI agrees to peace with the player after `PEACE_CALM_TURNS`, and two other countries make it by `AI_PEACE_CHANCE`, whatever their relations: the war left them, and what follows the peace is theirs to decide.
- **The panel tells the relations with the player in a word and a number (Q4).** Above its wars the panel of a foreign country gains `Relations: hostile (−45)` / `Отношения: враждебные (−45)`, at war with the player too, under the turns to peace; a value above 0 comes with its plus, `warm (+25)`. The word follows the value: `hostile` / `враждебные` to −50, `strained` / `натянутые` to −10, `neutral` / `нейтральные` to 9, `warm` / `тёплые` to 49, `friendly` / `дружественные` from `FRIENDLY_RELATIONS`, where a country no longer declares war. The adjective agrees with `Отношения`, not with the country.
- **Saves and records.** The save goes to version 15: relations of two different countries of the world, each pair once, a whole number from −100 to 100 other than 0, and none at turn 1. Older saves are dropped. A recorded turn keeps no relations, since replaying the turns gives them, and the record stays at version 2; a part's start is a save, and carries them as it carries the wars.

## Open questions

### Q1: What moves relations

**Decision:** wars and a shared enemy: a war started and a region taken spoil relations, a shared enemy mends them, and every other pair at peace heals towards 0. The shared enemy is the one source of good relations among the events the game already has, and the player's way to win a neighbour over. Rejected: wars alone (relations never rise above 0, so no country is ever friendly), an attack that also offends the friends of the country attacked (a reputation, with chains of offence that are hard to tune; it comes with its own plan).

### Q2: How the chance of a declaration follows relations

**Decision:** a straight line through today's chance: the base at 0, twice the base at −100, nothing from 50 up. A game opens as it does today, every point of relations counts, and `friendly` is a promise the player can strip a border on. Against the player that is 40 % at −100, 32 % at −60, 20 % at 0, 10 % at 25. Rejected: steps by the word (a point of relations across a threshold doubles the chance), a brake alone (the grievance of a war would change nothing, and wars would still have no reason).

### Q3: Whether peace follows relations

**Decision:** no: the calm decides, as today. A war spoils relations by itself, so a peace that followed them would be furthest from whoever is winning, and relations already decide what follows the peace. Rejected: more calm turns for a hostile country (each region the player takes would push the peace away, though a beaten country should want it more), a smaller chance of peace between two hostile countries (longer wars feed the big countries, a risk plan 0016 names). The terms of a peace come with the treaties.

### Q4: What the player sees of relations

**Decision:** a line in the panel of a foreign country, the word and the number. The number tells how far a country is from friendly and how fast a grievance heals, and the chance is counted from it. Rejected: the word alone (`strained` hides −10 from −49), a fifth ranking in the statistics by the relations with the player (the rankings order every country, the player's among them, by a value of its own; an overview comes once a played game shows what is missing), a chip in the turn report when a country's word changes (the report would open more often, a risk plan 0016 names).

## Implementation steps

Each step is one pull request: checks green, self-review, `/ali-review-pr-duo`, then the owner merges. This plan is committed in the first pull request.

### Step 24.1 — Relations kept and shown

- Core: `Relation` beside `War`, and `GameState.relations`; `relations.ts` with `relationsBetween`, `relationsLevel` and `relationsAfter`, which gives the relations a turn leaves; `endTurn` calling it; the save at version 15.
- Client: the line in the panel; the translations.
- Replay: the player's relations that moved in a turn, each country with its new value; those of two other countries come beside their war rolls in step 24.2.
- The AI still draws against one chance.
- Done when: the tests below pass, CI is green on every platform, and the owner has seen the relations with a neighbour fall with a war and heal after it, on the web and on a 320 px screen.

### Step 24.2 — The chance of war follows them

- Core: `declarationChance`; `aiDeclarations` drawing against it; `WarRoll.chance`.
- Replay: beside each war roll, the pair's relations and the chance it drew against.
- Smoke: unchanged. The games the tests play give the same declarations under the seeds they had.
- Done when: the tests below pass, CI is green on every platform, and the owner has watched a country grow friendly over a shared enemy and leave a breach in the player's border alone.

## Testing plan

- **[24.1] Core (unit):** a pair that never met is at 0; the player's first attack and a declaration of the AI's each take `WAR_GRIEVANCE`, once for a war; a region taken takes `CAPTURE_GRIEVANCE`, whoever of the two took it, and a repelled attack takes nothing; a pair at war keeps its relations as the turn ends; two countries at war with one same country gain `SHARED_ENEMY_GAIN`, once with two shared enemies, and nothing while at war with each other; any other pair heals by `RELATIONS_HEALING` from either side and stops at 0; a value stays within −100 and 100; the pairs of a country destroyed are dropped and the player's kept; the state round-trips through its save, and a save with relations of a country with itself, of an unknown country, of a pair given twice, at 0, past the limits, not whole or at turn 1 does not load; the same state gives the same turn.
- **[24.1] Client (component):** the panel's line for each of the five words at its bounds, with the number and its sign, in both languages; `neutral (0)` for a country nothing moved them with; the line under the turns to peace of a country at war with the player; none for a region of the player's.
- **[24.1] Smoke, web (Playwright):** Saxony's panel reads neutral relations, 0, before the attack on it, and strained ones, −40, after the turn.
- **[24.1] Replay (unit):** the player's relations that moved, each country with its new value and a plus above 0; none that stayed, and none of a country that holds no region.
- **[24.2] Core (unit):** `declarationChance` gives the base at 0, twice the base at −100, half at 25 and nothing at 50 and above; a country draws against it for the player and for another country, each with its own base; a friendly country with a breach draws and never declares; `WarRoll` carries the chance; a pair without a breach or at war still draws nothing.
- **[24.2] Replay (unit):** a war roll tells the pair's relations and its chance.

## Risks

- **A feud that feeds itself.** A pair that fought is likelier to fight again, and each region taken deepens it. Accepted: the healing ends it, and the sizes are tuned from played games.
- **A war kept for its friends.** The player may stay at war with a country that cannot reach them, to stay friendly with its enemies. Accepted: it lasts only while those enemies fight it too, and a war between two other countries ends by chance within a few turns of its calm.
- **A hostile neighbour is twice as dangerous.** A country the player took regions from declares on a breach at up to 40 % a turn. Accepted: this is the reason the plan gives wars, and the panel names it.
- **Sizes chosen before a game was played with them.** Accepted: they are constants, and the replay tells each roll's relations and chance.
- **Older saves dropped.** A game in progress ends with step 24.1. Accepted: the owner is the only tester.
