# 0013 — A goal and an end of the game

## Goal

Give the game a goal and an end: a military victory, every other country destroyed, beside the defeat that already ends it. The turn report marks each country the player destroys, and the victory dialog says how many turns it took.

This is the fourth of the plans to the first test release, after plan 0012. More kinds of victory come later; with alliances, the military victory asks for every country outside the player's alliance.

## Scope

**In:** sea crossings to every island; the countries destroyed in a turn and the report's line for each; the victory, its dialog and the turn bar after it.

**Out:** other kinds of victory, a last turn or a time limit, a score, a counter of the countries left, a crossing that costs more than a land border, crossings drawn on the game map, alliances.

## Design decisions

- **A military victory: every other country destroyed.** The player wins once they hold every region, which is the same as every other country having lost its last one. Defeat stays as plan 0006 made it. Rejected: a result at a fixed last turn (the owner wants a victory to aim for; a score can come with other kinds of victory), a target such as half of Europe's people (unbalanced between countries while the balance is not tuned), a victory over the mainland only (an island country could never win).
- **Sea crossings reach every island.** The map has 13 land masses: the mainland, Great Britain, Ireland with Northern Ireland, and ten single islands. The straits of Gibraltar and the Bosporus already join the mainland through the simplified coasts. A table in `tools/map-pipeline/maps/europe/crossings.ts` links each island land mass to the land nearest it, and the pipeline merges its pairs into `neighbours` of `map.json`, so the core, the AI and the client treat a crossing as a land border. The pairs, for the owner to approve on the preview:
  - Great Britain and Ireland: `south-east-england`–`picardy` (Dover), `scottish-lowlands`–`northern-ireland` (the North Channel), `wales`–`leinster` (the Irish Sea);
  - the western Mediterranean: `corsica`–`sardinia` (Bonifacio), `corsica`–`provence`, `corsica`–`tuscany`, `sicily`–`calabria` (Messina), `balearic-islands`–`valencia`;
  - the eastern Mediterranean: `crete`–`peloponnese`, `aegean-islands`–`central-greece`, `aegean-islands`–`ionia`, `cyprus`–`cilicia`;
  - the north: `zealand`–`jutland` (the Great Belt), `zealand`–`scania` (the Øresund), `faroe-islands`–`scottish-highlands`, `iceland`–`faroe-islands`.

  The country colouring keeps to land borders, so no colour changes. The pipeline rejects a pair of an unknown region, a pair already neighbours and a repeated pair, and the preview draws each crossing as a dashed line. `shortcut: a crossing costs no more than a land border; a naval step makes it dearer.` Plan 0004 is superseded where island regions have no neighbours; plan 0004 stays as written. Rejected: a victory over the countries the player can reach (an island keeps a country alive, and four countries could not be chosen), the mainland as the victory, crossings found by coast distance (a threshold to tune, and Iceland lies beyond any sensible one).

- **No last turn.** A game ends in victory or defeat only; the game record of plan 0014 shows how far a tester got. Rejected: a fixed last turn (without a score it tells almost every tester only that they failed), a length chosen before the game (a setting, a field in the state and a save version). A time limit may come later as a kind of victory of its own.
- **The report names each country destroyed.** `Turn.destroyed` lists the countries that held a region as the turn began and hold none as it ends, the player's excluded, in the order of their ids. Since countries at war fight only the player, they are always the player's work. Each comes after the battles in the report, as `Poland is destroyed` / `Страна уничтожена: Польша`: the Russian line names the country after a colon, as the fallen dialog does, so no word agrees with it. A destroyed country's war ends with it. Rejected: nothing new (a country vanishes from the map unremarked), a counter of the countries left in the country bar (a fourth stat that may not fit 320 px, and a number a tester far from victory gains little from).
- **The victory dialog mirrors the fallen one.** Once the player has closed the report of the turn that won, it reads `Czechoslovakia is victorious` / `Победа: Чехословакия` and `Every other country is destroyed in 148 turns.` / `Все остальные страны уничтожены. Ходов: 148.`, the turns played to win, with `New game`; `Next turn` leaves the turn bar. A victory takes far more than one turn, so the English line needs no singular. Rejected: the dialog without the turns (the same cost, no number to compare), a `Close` button to look at the map (a dismissed flag the fallen dialog does not need).
- **The save stays at version 11.** Crossings only widen the routes a saved order may take, and the victory and the countries destroyed follow from the state.

## Implementation steps

One pull request, at the owner's word: checks green, self-review, `/ali-review-pr-duo`, then the owner merges. This plan is committed in it.

### Step 13.1 — Sea crossings and victory

- Pipeline: the crossings table, merged into `neighbours` after the colouring, its checks, the dashed lines on the preview; the map regenerated.
- Core: the doc of `MapData.neighbours` says a land border or a sea crossing; `Turn.destroyed` and the wars it ends in `endTurn`; `isVictorious`.
- Client: the report's line for each country destroyed; the fallen dialog becoming the game-over dialog, one for both ends; the turn bar without `Next turn` after victory.
- Smoke: the seed of the stored games re-picked if the new breaches across the straits move the declarations the smoke tests expect; the victory test below.
- Owner checkpoint: the preview with the crossings in the pull request; the list is tuned here.
- Done when: the tests below pass, CI is green on every platform, and the owner has approved the crossings, sent a detachment across one, destroyed a country and seen the victory on the web and on a 320 px screen.

## Testing plan

- **Pipeline (unit):** the crossings join their regions both ways and leave the colouring alone; a pair of an unknown region, a pair already neighbours and a repeated pair are rejected.
- **Pipeline (contract, on the committed output):** every region reaches every other over `neighbours`; Sicily neighbours Calabria.
- **Core (unit):** a country that loses its last region in the turn is in `Turn.destroyed` and its war ends; one that loses some is not; the player losing their last region is not; several are listed in the order of ids; `isVictorious` once the player holds every region, and not while another country holds one.
- **Client (component):** the report's line for a country destroyed, after the battles, in both languages; the victory dialog after the report closes, with the turns, in both languages, starting a new game; the turn bar without `Next turn` after victory.
- **Smoke, web (Playwright):** from a stored game of Czechoslovakia that holds every region but one, the player takes the last; the report reads `… is destroyed`, and once it is closed the victory dialog shows and `Next turn` is gone.

## Risks

- **A victory out of reach:** destroying fifty countries takes far longer than a test session. Accepted: the owner's choice; more kinds of victory come later, and the game record shows how far a tester got.
- **New fronts across the straits:** the AI declares war and attacks across them, and the declarations at the start change: 25 of the 51 countries face a neighbour with a breach instead of 23, since Cyprus faces Turkey, Denmark faces Iceland and Britain, and France faces Britain as well. Accepted: the analysis of played games tunes the AI; a dearer crossing comes with a naval step.
- **Crossings no one sees:** a player learns of a crossing only from the targets a detachment lights up. Accepted: drawing them on the game map comes if testers miss them.
