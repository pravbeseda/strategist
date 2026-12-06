# 0016 — Wars between countries

## Goal

Let the other countries fight each other as they fight the player: a country that finds a weak region on a neighbour's border may declare war on it, take its regions, make peace or destroy it. The map changes without the player, and a neighbour busy on another front thins the border it shares with the player.

This is the first plan after the test release, from the list for later; diplomacy, which gives wars reasons and sides, comes after it.

## Scope

**In:** wars between any two countries; the AI declaring war on its neighbours and making peace with them; the AI fighting and recruiting against every enemy; what the player learns of these wars.

**Out:** alliances, guarantees and joining a war; peace terms; a truce; peace proposed by the AI to the player; tactics beyond fighting every enemy (one front at a time, guarding the rear); fog for the AI; sightings from battles the player did not fight; a mark on the map for a war.

## Design decisions

- **A war is a pair of countries.** `War` holds `sides`, two countries in the order of their ids, and `calmSince`; `GameState.wars` holds every war, the player's among them. `enemies(state, country)` gives the countries at war with one; `turnsToPeace` and `makePeace` keep the player as one side. The save goes to version 12 and checks each war: two different countries of the world, each pair once. `RecordedTurn.wars` still lists the player's enemies, so the record stays at version 1; it reads only the country, the turn and the seed of a part's start and leaves the rest to the part's replay, so that a record begun before the save's new version still names the commit of each part. Plans 0006 to 0011 are superseded where countries at war fight only the player; they stay as written.
- **The AI fights every enemy.** `aiOrders` and `aiRecruits` treat every region next to an enemy as the front: it attacks the weakest neighbouring region of any enemy that half its garrison outnumbers `DEFENCE_FACTOR` times over, and the regions behind it bring soldiers to the nearest front, whatever enemy it faces. An order goes into a foreign region only while its country is at war with the holder, a war started earlier in the turn included. The player's attack on a region still held by the country it was given against starts a war with that country, as now; once the region has passed during the turn to a country at peace with the player, the order is skipped and its soldiers stay home. Rejected: one front at a time (a choice of enemy is tactics, for later).
- **Declarations: the breach rule for every pair.** At the end of each turn every country draws once for each neighbour at peace with it, the player included, on which its attack rule finds a target, and declares war when the number falls below the chance: `WAR_CHANCE` against the player, `AI_WAR_CHANCE` (Q1) against another country. Pairs draw in the order of the declaring country's id, then the target's. A country at war may declare another war. At the start of the game 23 countries face a breach on 40 neighbours: Germany on Austria, Switzerland, France and the Netherlands, Turkey on five, Poland and Russia on four each. `Turn.declarations` becomes pairs `{ country, enemy }`, and `WarRoll` gains the enemy.
- **Calm and a chance of peace between countries (Q2).** A war between two countries calms from the turn after either takes a region of the other, as a war with the player calms from the turn after the AI takes one of the player's. At the end of each turn, after the declarations, every war between two countries calm for `PEACE_CALM_TURNS` draws a number, in the order of the pairs, and ends in peace below `AI_PEACE_CHANCE`; each keeps the regions it holds. A war declared in the turn draws nothing for peace, and a pair at peace again draws for war from the next turn. `Turn.peace` lists the pairs that made peace, and `Turn.peaceRolls` their rolls for the replay. Peace with the player stays the player's to make.
- **Every country destroyed is reported.** `Turn.destroyed` lists every country that lost its last region, whoever took it; its wars end. The victory stays every other country destroyed.
- **No sightings from others' battles.** A battle between two other countries gives the player no sighting, and a region that changes hands in one loses the sighting the player had, since it was of another country's garrison.
- **The report and the panel tell of every war (Q3).** The report gives each war declared between two other countries as `War: Germany – France` / `Война: Германия — Франция`, the declaring country first, after the declarations on the player, and each peace made as `Peace: Germany – France` / `Мир: Германия — Франция`, after the battles; the names follow a colon, so no word agrees with them. The report opens for them as for any other line. The panel of a foreign country shows its enemies other than the player, in the order of their ids, as `Wars: France, Austria` / `Войны: Франция, Австрия`; a war with the player stays `At war`.

## Open questions

### Q1: How often AI countries declare war on each other

**Decision:** a chance of its own, `AI_WAR_CHANCE = 0.05` for each pair with a breach, about two new wars a turn at the start; the world comes alive without being redrawn before the player can act, and the analysis of played games tunes it. Rejected: the player's 20 % (about eight wars in the first turn, a map redrawn before the player can act), 10 % (about four).

### Q2: When AI countries make peace

**Decision:** (the owner's) once a war between two countries has been calm for `PEACE_CALM_TURNS`, it draws a number at the end of each turn and ends in peace when it falls below `AI_PEACE_CHANCE = 0.2`, about five turns later on average. Rejected: peace at once after the calm (every war of a settled front ends on the same turn), no peace (every breach in time becomes a war for good), a truce after peace (the player has none; a truce for everyone comes with diplomacy).

### Q3: What the player learns of wars between other countries

**Decision:** every war declared and every peace made between other countries has a line in the turn report, which opens for them, and the panel of a foreign country lists its wars. While the owner is the only tester, the whole picture shows how the chances of Q1 and Q2 play. Rejected: the player's neighbours only (a filter whose neighbours change with conquests; it comes if the report grows noisy), the panel only (a neighbour's war is easily missed).

## Implementation steps

Each step is one pull request: checks green, self-review, `/ali-review-pr-duo`, then the owner merges. This plan is committed in the first pull request.

### Step 16.1 — Wars as pairs

- Core: `War.sides`, `enemies`, the save at version 12; `endTurn`, `aiDeclarations`, `turnsToPeace`, `makePeace` and the record read the player's wars from the pairs; `fromRecord` checks a part's start for its country, turn and seed alone. No change of behaviour: every war still has the player on one side, and the player's wars outlast their fall.
- Replay: the player's wars read from the pairs.
- Done when: the tests below pass and CI is green on every platform.

### Step 16.2 — Wars between countries

- Core: the AI fighting every enemy; declarations and peace between countries with `AI_WAR_CHANCE` and `AI_PEACE_CHANCE`; the sightings; `Turn.declarations` as pairs, `Turn.peace` and `Turn.peaceRolls`.
- Client: the report's lines for a war and a peace between other countries; `Wars` in the panel.
- Replay: the rolls of every pair, for war and for peace, and every country at war in the standing.
- Smoke: the seeds of the stored games re-picked where the new draws move the declarations a test expects.
- Done when: the tests below pass, CI is green on every platform, and the owner has watched two other countries go to war and make peace on the web and on a 320 px screen.

## Testing plan

- **[16.1] Core (unit):** the tests of wars pass with pairs; `enemies` gives both sides of a pair; the state round-trips through its save, and a save with a war of a country with itself, of an unknown country or a pair given twice does not load; a record whose part starts from a save of another version reads, and only its replay refuses that start.
- **[16.2] Core (unit):** a country at war with another attacks the weakest region of it that half a front garrison outnumbers `DEFENCE_FACTOR` times over, brings soldiers to that front and recruits there, fighting the player at the same time; its order into a region that passed during the turn to a country at peace with it is skipped, and into one at war with it fights, the player's alike; a capture by either of two countries moves their calm, a repelled attack does not; a pair with a breach declares below `AI_WAR_CHANCE`, against the player below `WAR_CHANCE`, in the order of pairs, and a pair without one or at war draws nothing; a war calm for `PEACE_CALM_TURNS` ends below `AI_PEACE_CHANCE` and not above, and a war declared in the turn draws nothing for peace; a country destroyed by another is in `Turn.destroyed` and its wars end; a battle between two other countries gives no sighting and drops the sighting of a region that changes hands in it; the same state gives the same turn.
- **[16.2] Client (component):** the lines for a war and a peace between other countries, in their places in the report and in both languages, opening it on a turn with nothing else; `Wars` in the panel of a foreign country at war with others, in both languages, without the player and absent at peace.
- **[16.2] Smoke, web (Playwright):** from a stored game with a seed under which two other countries declare war in the first turn, the report reads `War: … – …`, and the panel of one of them lists the other.

## Risks

- **Big countries swallow their neighbours:** Germany, Russia and Turkey face weak regions on many borders and may grow fast. Accepted: the chances of Q1 and Q2 and the analysis of played games tune it.
- **A report every turn:** with about two wars a turn at the start, the report opens nearly every turn. Accepted: it is a card the map stays usable under; a filter to the player's neighbours comes if it grows noisy.
- **Wars on many fronts:** a country at war with several neighbours spreads its soldiers over every front and may lose on all. Accepted: choosing an enemy is tactics, for later.
