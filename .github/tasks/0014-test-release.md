# 0014 — Test release

## Goal

Put the game where the owner can play it on any device, and let every game played there come back as a record that replays turn by turn, so that the computer opponents are tuned from real games.

This is the last of the plans to the first test release, after plan 0013. The owner is the only tester for now, so a How to play page is left for much later.

## Scope

**In:** the web client deployed to GitHub Pages from `main`; the game record, kept beside the save; sharing or downloading it from the menu and from the game-over dialog; the war rolls in `Turn`; a replay tool in `tools/replay`; a lint rule that keeps every chance on the seed.

**Out:** How to play, releases of the desktop and mobile apps, sharing the record from the mobile apps, records of earlier games, sending a record anywhere automatically, a version shown in the settings.

## Design decisions

- **GitHub Pages, from `main`.** A `pages` job in `ci.yml` runs on a push to `main` once `checks` has passed, builds the client with `--base-href /strategist/` and deploys it to `pravbeseda.github.io/strategist`. The repository is public, so this needs no account or secret; the client already loads its data by relative paths. The job names its artifact after the attempt of the run: a deploy that fails after the upload leaves that artifact in the run, and under one name a re-run found two and failed every time (issue #65). The deploy can miss an artifact uploaded up to a minute before, at times on every push for hours (actions/deploy-pages#451), so a failed deploy waits 60 s and tries again, three attempts in all; a new push to `main` cancels the run, waits included. Rejected: the desktop and mobile apps only (no way to play on an iPhone, and installing a CI artifact by hand), Pages and an APK in GitHub Releases (two channels for one tester).
- **The record holds the start, the player's input and the seed of each turn.** A `GameRecord` in `packages/core/src/record.ts` holds its version and its parts. A part holds the commit it was played on, the save of the turn it began on, and one entry per turn played: the countries still at war with the player as they ended it, the orders, the recruits, and the seed the turn ended with. Every chance in a turn comes from the seed in the state, so the seed a turn begins with, the one the turn before ended with or the start's, stands for all its rolls, however many later rules add; a replay of a part at its commit rebuilds every state, every AI decision and every roll, and stops at the first turn that ends on another seed. A game that started before this release starts its record from the turn it resumes on, so the save stays at version 11 and no game in progress is lost. About 25 KB for each start and 0.5–2 KB a turn keeps a long game well under the 5 MB of `localStorage`. Rejected: a snapshot of every turn (25 KB a turn, past `localStorage` within 200 turns, and no AI decision inside a turn), every roll logged by the core (hundreds a turn once battles roll too, and each new chance must remember to log), the start and input with the turn reports (a copy of what the replay gives).
- **A part for each build the game is played on.** `main` deploys often, and a game goes on across deploys, so the turns played after one follow other rules. A record is of the game it is resumed with when its last part is of the game's country and ends on the game's turn with the game's seed, which two games share by chance once in four billion. `resumeRecord` then goes on with it as it is on the same commit, and in a new part from the save on another; each part replays on its own at its own commit, and nothing is lost. Any other record gives way to a new one. Rejected: the commit of each turn alone (the turns after a deploy replay only from the state at the deploy, which only the older commit rebuilds), a record that restarts whenever the rules change (a long game, the one most worth analysing, would lose its start at every deploy), a record trusted by its country and turn alone (a stale record could pass for another game's), a replay of the last part on resuming (a wait that grows with the game, and no check at all on another commit, whose rules are not at hand).
- **Every chance stays on the seed.** ESLint forbids `Math.random` in `packages/core`; the client draws the first seed of a game, which the record keeps in its start.
- **The turn tells its war rolls.** `aiDeclarations` returns the roll each country drew against `WAR_CHANCE`, and `Turn.warRolls` carries them, so a replay shows each roll beside what it decided. A roll added to a later rule goes into the outcome it decides, as a battle's would go into its `Battle`.
- **The client stamps its commit.** The build records `git rev-parse HEAD`; the dev server and the tests record `dev`.
- **The record is shared, or downloaded where it cannot be.** `Share game record` / `Поделиться записью партии` in the menu works at any turn; it shares the file through the system share sheet where `navigator.canShare` accepts a file (a chat or AirDrop from a phone), and downloads it elsewhere or where the sheet refuses it. The shared file is `strategist-CSK-turn-148.txt` in `text/plain`, the downloaded one `strategist-CSK-turn-148.json`. Rejected: a download only (more steps from a phone), the clipboard (too long to paste into a chat), a shared `.json` (Chromium's share sheet refuses it with `NotAllowedError`, though `canShare` accepts it). `shortcut: the mobile apps can neither share nor download the record; add the Capacitor Share plugin once testers play there.`
- **A finished game is shared from the game-over dialog.** The dialog is modal and hides the menu, so it gains `Share game record` beside `New game`. The confirmation of a new game reads `The current game and its record will be lost.` / `Текущая партия и её запись будут потеряны.`. One record is kept: a new game replaces it once its country is chosen. Rejected: the menu only (a finished game, the one most worth analysing, could not be shared), a share button in the confirmation as well (a third button in the dialog that peace shares).
- **A replay tool reads the record.** `tools/replay` (`@strategist/replay`) loads the world from `data/`, replays a record through the same core functions the client calls (`makePeace`, `giveOrder`, `setRecruitment`, `endTurn`) and prints, turn by turn, the player's input, the war rolls, the battles in the order fought, the declarations, the countries destroyed and the deserters, then the player's country and every country at war with them. It replays the parts played on the checkout's commit, leaves each other part to a worktree at its own commit, warns about a part of a development build, and stops a part at the first turn whose seed differs from the recorded one. Its import rule allows the core only.

## Implementation steps

One pull request, at the owner's word: checks green, self-review, `/ali-review-pr-duo`, then the owner merges. This plan is committed in it.

### Step 14.1 — Game record and the web release

- Core: `record.ts` with the record, its parts, its resumption, its validation and its replay; `Turn.warRolls`; the lint rule against `Math.random`.
- Client: the commit stamp; the record kept beside the save under its own key and started or resumed with the game; the share or download in the menu and in the game-over dialog; the new confirmation text.
- Tool: `tools/replay`, its import rule and its tests.
- CI: the `pages` job.
- Owner checkpoint: Pages enabled with GitHub Actions as its source (Settings → Pages), or by `gh api` at the owner's word.
- Done when: the tests below pass, CI is green on every platform, and after the merge the owner has played on Pages from a phone, shared a record in the middle of a game, and the replay tool has replayed it to the end.

## Testing plan

- **Core (unit):** a record of a few scripted turns replays to the very state the game reached; a replay whose seed differs stops at that turn; a resumed record goes on when it ends on the game's turn and seed, the turn's input aside, goes on in a new part on another commit, and gives way to a new record for another country, turn or seed, on any commit; a record with no part, a start that does not fit, or an entry of the wrong shape, is refused; `Turn.warRolls` lists the roll of each country that drew, and only of those.
- **Client (component):** a new game starts a record from its first turn; each turn adds an entry; a resumed game goes on with a record that ends on its turn and seed, in a new part on another build, and starts one from its turn otherwise; sharing passes a text file named after the country and the turn where a file can be shared, and downloads it where not or where the sheet refuses it; the game-over dialog shares; the confirmation text in both languages.
- **Tool (unit):** the printout of a turn and of a part's heading; a part of another commit left to a worktree, and one of a development build replayed with a warning.
- **Smoke, web (Playwright):** from a stored game, `Share game record` in the menu downloads a JSON file whose record replays in the test; the victory test shares from the game-over dialog.

## Risks

- **Safari clears the storage of a site not visited for 7 days**, and the game and its record go with it. Accepted: share the record before a break; Capacitor storage comes with the mobile release.
- **A replay on another commit diverges.** Each part names its commit, the tool replays only the parts of the checkout's, and stops at the first turn whose seed differs; replay each other part in a worktree at its commit.
- **A full `localStorage`** leaves the game unsaved, as now. Accepted: a 1000-turn record stays near 2 MB.
