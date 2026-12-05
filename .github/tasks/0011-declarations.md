# 0011 — Declarations of war

## Goal

Let the AI start wars: a neighbour at peace that finds a weak region on the player's border may declare war at the end of a turn and strike there in the next, so a player who leaves a border open pays for it, and the turn report says who declared.

This is the second of the plans to the first test release, after plan 0010; the AI's wars with each other come after it, with diplomacy.

## Scope

**In:** the AI declaring war on the player, the chance of it, the declarations returned by a turn, the report's line for each.

**Out:** wars between AI countries, a truce after peace, a grace period at the start of a game, naming the threatened region, a dialog for a declaration, the AI recruiting or moving soldiers at peace, a change of the AI's tactics at war.

## Design decisions

- **The AI declares war on the player only.** Countries at war still fight only the player. Plan 0009 is superseded where the AI declares no wars; plan 0009 stays as written. Rejected: wars between AI countries (they need diplomacy, which comes after the test release).
- **A breach and a chance.** At the end of each turn, every country at peace with the player whose attack rule of plan 0010 finds a target — a region of the player's that half of a neighbouring garrison of its, rounded up, outnumbers more than `DEFENCE_FACTOR` times over — declares war with the chance `WAR_CHANCE`. A country with no breach never declares, so a player who holds every border stays at peace, and one who strips a border to attack elsewhere opens it. At the start of the game 23 of the 51 countries face a neighbour with a breach: Czechoslovakia faces Poland at Czech Silesia, France faces Germany at Alsace and Italy and Switzerland at Savoy, Germany, Poland, Hungary and Italy face none. Rejected: a chance alone (wars with no target, which calm into peace two turns later), the ratio of the armies (a country declares on a target its soldiers do not reach).
- **A chance of 20 % a turn.** `WAR_CHANCE = 0.2`: an open border brings a war in about five turns, three open borders in about two. The analysis of played games tunes it. Rejected: 10 % (a tester may play ten turns and see no declaration), 50 % (peace becomes a pause between wars).
- **The seed decides.** The countries with a breach draw in the order of their ids, one number each from the game's seed, which the slices of the queues have advanced, and declare when it falls below `WAR_CHANCE`; countries without one draw nothing. `random.ts` exports its generator for this as `draw`.
- **A turn's warning.** The breach is looked for in the state the turn ends in, after the battles, the recruits and the deserters, which is the state the AI plans its next turn from; a declared war calms from the next turn, as one started by a battle does. The AI strikes in that next turn if the breach is still there, and the player who recruits in the threatened region holds it, since recruits join their garrison before the queues run. Rejected: declaring and striking in the same turn (the player cannot answer, and once plan 0012 hides foreign garrisons the loss looks like chance).
- **No truce.** A country may declare again as soon as the player has made peace with it, and the save stays at version 10, since wars are already saved. Rejected: a truce of five turns after peace (a term per country in the state and the save, version 11), a grace period at the start (the warning already gives the player a turn, and a breach closed by recruiting in the first turn gives no declaration at all).
- **The report names who declared.** `Turn.declarations` lists the countries that declared war at the end of the turn, in the order of their ids. The report opens for a declaration as for a battle, and each declaration comes first in it, as `Poland declares war` / `Польша: мы объявляем вам войну`: the Russian line speaks for the country, so no word has to agree with its name in gender or number (`Нидерланды` is plural). Rejected: naming the threatened region (the player always knows where to recruit, and plan 0012 loses its point), a dialog for each declaration (an extra click for what the report already shows).

## Implementation steps

One pull request: checks green, self-review, `/ali-review-pr-duo`, then the owner merges. This plan is committed in it.

### Step 11.1 — Declarations of war

- Core: `draw` in `random.ts`; `WAR_CHANCE` and the declarations at the end of `endTurn`, the breach found by the attack rule of `aiOrders`; `Turn.declarations`.
- Client: the report's line for each declaration, and the report opening for one.
- Smoke: a fixed seed for the games of the smoke tests, so that no declaration comes where a test expects none.
- Done when: the tests below pass, CI is green on every platform, and the owner has had a war declared on the web and on a 320 px screen.

## Testing plan

- **Core (unit):** a country at peace with a breach declares war when its draw falls below `WAR_CHANCE` and not when it does not; the war calms from the next turn, and the country attacks the breach in it; a country without a breach and a country already at war draw nothing, leaving the seed as the queues left it; the breach is looked for after the battles, so a border region the player emptied that turn opens one; countries draw in the order of their ids; the same state gives the same declarations.
- **Client (component):** a declaration opens the report on a turn with no battle and comes first, before the battles, in both languages.
- **Smoke, web (Playwright):** from a stored game of Czechoslovakia at turn 1 with a seed under which Poland declares, the first turn's report reads `Poland declares war`; the player recruits in Czech Silesia, and the next report reads `Czech Silesia held`.

## Risks

- **A fake peace:** without a truce, a strong neighbour whose front grew during the war declares again a few turns after peace. Accepted: the analysis of played games shows whether testers meet it; a truce is a term in the state and a save version.
- **A quiet game for a strong country:** a country with no breach meets no declaration until it opens one. Accepted: the AI's tactics and wars between AI countries come later.
- **Smoke tests on chance:** a game with a random seed may now bring a declaration into any smoke test. The fixed seed guards them; a change of the rules that moves the draws is caught by the tests that read the declaration.
