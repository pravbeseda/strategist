# Agent instructions

Strategist: The Art of Governance — a turn-based state-development strategy game built with TypeScript, PixiJS and Angular, wrapped by Electron and Capacitor, in a pnpm workspace.

## Plans and decisions

Design decisions and their rationale live in the task plans under `.github/tasks/`. Read the current plan before changing structure, tools or data formats, and update it in the same pull request when a decision changes.

## Working principles

- **Progressive JPEG:** each step adds one new element to the simplest working game. Build exactly what the agreed step names.
- **Strict architecture:** the import rules in `.dependency-cruiser.js` are the contract. `packages/core` imports nothing outside itself; renderers and apps depend inward on the core.
- **Quality gates:** `pnpm check` runs every gate CI runs except the smoke tests. `pnpm smoke` runs them with Playwright: the web client in Chromium (install it once with `pnpm --filter @strategist/client exec playwright install chromium`), then the desktop app packaged for this OS. Keep both green before every push.

## Conventions

- Everything in the repository is English.
- Workspace packages are consumed as TypeScript source, with no build step: `exports` point at `src/index.ts`, relative imports carry the `.ts` extension, type-only imports use `import type`.
- Tests live in each package's `test/` directory with their own `tsconfig.json`, so library sources compile without test or Node types. The Angular client follows Angular's convention instead: `*.spec.ts` beside the code, run by `ng test`.
- The client's dev server runs on port 4280, away from the 4200 of other Angular projects, and without dependency prebundling (`prebundle: false` in `angular.json`): prebundling would freeze the workspace packages, which are consumed as source. Its `start` and `build` scripts copy `data/` into `public/data/` first, because Angular serves assets only from inside its own workspace. `build` also stamps the commit it builds, which a game record names, and its version, the UTC time of the build as `yymmdd-HHMM`, which the settings show; the dev server and the tests stamp `dev` for both. A push to `main` that passes `checks` deploys the web client to GitHub Pages at `pravbeseda.github.io/strategist`.
- The desktop main process runs as TypeScript through Electron's own type stripping, with no build step. `apps/desktop` scripts: `start` stages the client build and the main process into `build/app` and runs it with the developer tools; `package` packs that into `out/` for this OS. Call the staging script as `pnpm run stage`: a bare `pnpm stage` is a pnpm command.
- `apps/mobile` holds the Capacitor iOS and Android projects, committed as Capacitor generates them, without its example tests; `cap sync` copies the client build into them, and git, Prettier, ESLint and dependency-cruiser skip that copy and the native build output. `pnpm --filter @strategist/mobile build:android` builds a debug APK (JDK 21), `build:ios` an iOS simulator app (Xcode 26+); iOS uses Swift Package Manager, so no CocoaPods. Renovate leaves these projects alone and merges no new `@capacitor/*` by itself: its pull request waits for `pnpm --filter @strategist/mobile build:ios` on a Mac and a commit of what that regenerates, `Package.swift` by `cap sync` and `Package.resolved` by Xcode. The Android build files keep the versions of Capacitor's template until `cap migrate` moves them with a new major.
- A game record, shared from the game's menu, replays turn by turn with `pnpm --filter @strategist/replay start <record.json>`. A record has a part for each build the game was played on; the tool replays the parts of the checkout's commit and names the commit of each other part, to be replayed in a worktree at that commit.
- Map and scenario files in `data/` are generated: change the tables in `tools/map-pipeline/maps/` and run `pnpm --filter @strategist/map-pipeline build`, never edit the output. The first run downloads Natural Earth into an ignored cache, and the countries' round flags from a pinned commit of `pravbeseda/circle-flags` (MIT), which the settings credit; each row of `countries.ts` names its flag there, and the pipeline writes it beside the scenario as `flags/<id>.svg`.
- Icons come from game-icons.net (CC BY 3.0): add each one's single SVG path and author to `apps/client/src/app/icons.ts`, whose `ICON_AUTHORS` the settings credit. The app icon is `ICONS.app`, and the images in `apps/client/public/icons/` are generated from it: run `pnpm --filter @strategist/client icons` after changing it, never edit the output.
- The web client is an installable app: `public/manifest.webmanifest` and Angular's service worker, which every production build emits and which registers only on a page served over the web (`service-worker.ts`), so the desktop and mobile apps leave it unused. The worker serves a new build only from the page load after the one that found it, so the menu there has a check for updates (`app-update.ts`), which asks the worker for the newest build and reloads the page into it.
