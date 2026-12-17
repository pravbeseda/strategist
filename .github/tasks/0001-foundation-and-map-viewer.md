# 0001 — Foundation and map viewer (POC)

## Goal

Set up the development foundation of **Strategist: The Art of Governance** and ship the first, deliberately tiny feature: viewing the Europe map, regions grouped into countries, on web, desktop and mobile. The foundation must carry the game's future growth without a rewrite.

## Vision

- Turn-based game about developing a state on a map. The goal is a developed state, not conquering every neighbour; taking territory is possible, and different development models are viable.
- Map play resembles Age of Conquest, with far more weight on economy, demography, science, sociology and diplomacy.
- Economy and diplomacy are deep; the military side is schematic. No moving of individual units (unlike Civilization).
- Some mechanics resemble Democracy; designed in later steps.
- Many maps eventually; Europe first.
- The map is divided into historical territories (regions); a country is one region or several united regions.
- Targets: web, mobile (iOS, Android), desktop via Steam (Windows, macOS, probably Linux).

## Working principles

- "Progressive JPEG": start very simple (map, then e.g. population growth) and add one new element per step.
- No initiative beyond the agreed step: the simplest working variant first, then improve step by step.
- A POC with sound architecture foundations.
- Strict, explicit architecture over a loosely structured one.
- Automated quality control from the first step: formatting, linting, strict types, tests and architectural boundary checks, locally and in CI.

## Scope

**In:** toolchain and repository; builds for web, desktop (Windows, macOS, Linux) and mobile (iOS, Android); the Europe map viewer.

**Out:** turn logic and RNG, map labels, relief and decorative styling, installers, code signing beyond macOS ad-hoc signing, notarization, store and Steam publishing (they need paid accounts and belong to a release step).

## Design decisions

### Architecture

- **Multiplayer-ready core.** Single-player for now, but the core is a pure module — `state + player orders → new state`, seeded RNG, serializable state — so asynchronous turn-based multiplayer (as in Age of Conquest) can be added without a rewrite. No server or accounts yet; step 1 has no turn logic, this only constrains its future design.
- **Data files.** The map and the scenario are separate, so one map can carry several scenarios, including historical ones, without touching geometry:
  - `data/maps/<id>/map.json` — regions (ID, names per locale); this is the `MapData` the core loads.
  - `data/maps/<id>/geometry.topo.json` — one TopoJSON object per region keyed by `RegionId`, plus a non-playable background land layer; its `bbox` is the map frame; no country data; read only by `map-render`.
  - `data/scenarios/<id>/scenario.json` — countries (ID, names per locale, colour) and region ownership. No start date until turn logic needs one.
- **IDs.** `RegionId` is a lowercase ASCII kebab-case slug without a country prefix (ownership changes across scenarios). `CountryId` is an ISO 3166-1 alpha-3 code: a current one, or the withdrawn alpha-3 code of a historical state.
- **Module layout and allowed imports:**

  ```
  packages/core          pure TS: world model (turn logic later)  → nothing
  packages/map-render    PixiJS map rendering                     → core
  apps/client            Angular: panels, wires it all            → core, map-render
  apps/desktop           Electron, loads the client build         → no source imports
  apps/mobile            Capacitor (ios/, android/)               → no source imports
  tools/map-pipeline     Node: geodata → map and scenario data    → core
  ```

  The core knows nothing about UI or PixiJS; the renderer knows nothing about Angular; Angular is a thin panel layer.

- **Boundary enforcement.**
  - pnpm's strict `node_modules` blocks imports of undeclared workspace packages.
  - dependency-cruiser fails CI on forbidden imports, including `node:*` and npm packages in `core` and `@angular/*` in `map-render`.
  - `packages/core` compiles with a `lib` without DOM and `types: []`, and has no dependencies.
- **Package consumption.** Workspace packages are consumed as TypeScript source through `exports` and `workspace:*`: no build step, no tsconfig `paths`, no hoisted linker (both would silently disable the pnpm boundary). `erasableSyntaxOnly` keeps sources runnable by Node's type stripping. Verified: Node's type stripping runs the pipeline on sources through pnpm symlinks, and the Angular builder compiles them with `rewriteRelativeImportExtensions`; the client's dev server runs with `prebundle: false`, because prebundling would freeze workspace packages consumed as source.
- **Renderer contract.** `map-render` takes the topology, a mutable `RegionId → fill colour` input and a mutable theme input. Country borders are derived at runtime from the topology and the ownership passed in, never stored in the map file, so future territory changes need no map regeneration. It emits `hover` and `select` with a `RegionId`. Selection state lives in a client signal store; the client tells the renderer what to highlight. The renderer never touches Angular; its events land in signals.

### Technology stack

| Concern            | Choice                                                                                                                       | Why                                                                                                                                                                                           | Rejected                                                                                                                                           |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Language           | TypeScript                                                                                                                   | The game is mostly UI and simulation; web is a first-class target; one language for the map pipeline, core, UI and a future server. Accepted downside: consoles are practically out of reach. | Godot (manual data-heavy UI, core tied to the engine), Unity (heavy, slow iteration, heavy web builds), Flutter + Flame (Steam path barely proven) |
| TypeScript version | One version for the whole workspace via a pnpm catalog, within the range Angular and typescript-eslint support (6.0.x today) | TypeScript 7 is not yet supported by Angular 22 or typescript-eslint                                                                                                                          | `typescript@latest`                                                                                                                                |
| Map rendering      | PixiJS 8 (WebGL)                                                                                                             | Fast 2D rendering of a few hundred polygons, including on mobile                                                                                                                              | —                                                                                                                                                  |
| Pan and zoom       | pixi-viewport                                                                                                                | Mouse and touch (pinch) handling without hand-written gesture code                                                                                                                            | Hand-written pan/zoom                                                                                                                              |
| UI framework       | Angular: standalone components, signals, zoneless                                                                            | Strict structure and explicit dependencies (DI); the owner can review it                                                                                                                      | React (structure only by discipline; unfamiliar to the owner)                                                                                      |
| Mobile UI kit      | none — **no Ionic Framework**                                                                                                | The game UI is custom, not native-looking widgets                                                                                                                                             | Ionic Framework                                                                                                                                    |
| Desktop wrapper    | Electron                                                                                                                     | Ships its own Chromium: one engine on all desktops; most proven path to Steam (steamworks.js)                                                                                                 | Tauri 2 (system WebViews, WebKitGTK on Linux is a WebGL weak spot)                                                                                 |
| Desktop packaging  | `@electron/packager`                                                                                                         | Produces an unpacked application directory per OS, which is what Steam needs                                                                                                                  | Installers (not needed before release)                                                                                                             |
| Mobile wrapper     | Capacitor 8                                                                                                                  | The most mature WebView wrapper                                                                                                                                                               | Tauri 2 mobile (younger)                                                                                                                           |
| Map tooling        | mapshaper as a Node library (no published types: a local declaration file)                                                   | Selection, dissolve, projection, simplification and TopoJSON/SVG output in one tool                                                                                                           | —                                                                                                                                                  |
| Monorepo           | pnpm workspaces + dependency-cruiser                                                                                         | Standard tools, no extra layer. The layout follows Nx conventions, so `nx init` later is an incremental change.                                                                               | Nx (own concepts and migrations, its speed-ups unneeded at this size)                                                                              |
| UI translations    | Transloco                                                                                                                    | Runtime language switching, which Angular's compile-time i18n lacks                                                                                                                           | Angular built-in i18n                                                                                                                              |

### Repository and quality

- Public GitHub repository `strategist` (public repos get free standard GitHub Actions runners, macOS included).
- License: all rights reserved — proprietary notice in `LICENSE`, `"license": "UNLICENSED"` and `"private": true` in every `package.json`. The code is visible but not reusable; opening it later stays possible, while an open license could not be withdrawn for released versions.
- Work goes through branches and pull requests. A repository ruleset on `main` requires a pull request and green checks. The only direct commit to `main` is the initial one (`LICENSE`, `.gitignore`), permitted by the owner explicitly in the implementation session.
- App identity: `appId` `dev.kalugaman.strategist` (iOS bundle ID, Android package, macOS bundle ID); display name `Strategist` (home-screen labels truncate long names); the full title goes to store listings at release. The `appId` cannot change after the first store upload.
- Agent instructions live in `AGENTS.md`; `CLAUDE.md` holds the single line `@AGENTS.md`.
- Versions are pinned: `packageManager` and `devEngines.runtime` (Node) in the root `package.json`, which `pnpm/setup` also reads in CI; one TypeScript version through the catalog. Packages that need install scripts are listed in pnpm's `allowBuilds`; the guard is never disabled globally. Electron needs no entry: since version 45 it downloads its binary on first use, not at install.
- Dependencies are updated by Renovate with the shared preset `pravbeseda/renovate-config`: weekly, a release offered once it is 7 days old, minor and patch updates merged once CI is green. pnpm's `minimumReleaseAge` holds every install and Renovate's lock file refresh to the same 7 days. Dependabot only raises the alerts, which Renovate reads. Renovate leaves the Capacitor projects in `apps/mobile` alone. `cap sync` writes the iOS package file from the installed Capacitor before every build, so a pull request that changed it would go green whatever it wrote. The Android Gradle plugin, the Gradle wrapper and `variables.gradle` are those of Capacitor's template, set when the project was created and moved by `cap migrate` with a new major, so they stay as they are through Capacitor 8. The `@capacitor/*` packages are pinned to one version and come as a pull request of their own, merged by hand once a person has run `build:ios`, which syncs and lets Xcode write `Package.resolved`, and committed what it regenerates. Rejected: an Android toolchain that follows Renovate (its builds would be real, unlike the iOS file's, but it would drift from the template `cap migrate` starts from).
- Tooling: TypeScript strict; ESLint flat config with typescript-eslint strict type-checked rules (angular-eslint arrives with the client); Prettier; dependency-cruiser; Husky + lint-staged pre-commit hooks (format, lint, types).
- Tests: plain Vitest for packages, tools and the desktop main process; `ng test` (Angular's Vitest builder) for the client; Playwright smoke tests for web and Electron. Coverage thresholds (90% of lines) apply to `packages/core` and the pure modules of `map-render`, `map-pipeline` and `apps/desktop`; glue code (PixiJS drawing, Angular components, Electron, Capacitor) is excluded.
- CI (GitHub Actions) runs on `pull_request` and on pushes to `main` with a frozen lockfile: all checks and the web smoke test; the Electron build and smoke test on Windows, macOS and Linux; an Android debug build and an iOS simulator build. CI never downloads Natural Earth. The Android build reads Google's mirror of Maven Central, through a Gradle init script that only CI installs, because Central answers the shared runners with 429 Too Many Requests. Rejected: caching Gradle's downloads (the cache is saved only after a green build, so a build that starts without one still meets the 429). The desktop and mobile jobs are required checks in the `main` ruleset next to `checks`.

### Map

- **Data source:** Natural Earth 5.1.2 (tag `v5.1.2` of `nvkelso/natural-earth-vector`), 10m admin-0, admin-1 and disputed areas; public domain, usable in a proprietary commercial game without attribution. Its `name_en` and `name_ru` fields seed the name drafts. Rejected: OpenStreetMap (ODbL share-alike on derived databases), Eurostat GISCO (commercial-use restrictions).
- **Extent — a rectangular frame, filled edge to edge.** The frame is a rectangle in projected coordinates, fitted to the Atlantic coast of Morocco (west), Nordkapp (north), the Absheron peninsula (east) and the tip of Sinai (south), with a margin. All land inside it is playable; countries crossing the edge are clipped and stay playable in part — Russia (with a piece of Western Siberia), Kazakhstan, Iran, Iraq, Saudi Arabia, Egypt, Libya, Algeria, Morocco, Mauritania. The east edge stops short of Kuwait so that no sliver of it shows. Outside the map: the Canaries, Madeira, the Azores, Greenland and the Arctic islands.
- **Non-playable land:** tiny island states (Malta) only — drawn as neutral, non-selectable background.
- **Special entities:** every Natural Earth admin-0 entity in the frame that is not a UN member or observer state gets an explicit row in the overrides. Faroe Islands → Denmark, Åland → Finland, Isle of Man, Jersey and Guernsey → United Kingdom, the UN buffer zone on Cyprus → Cyprus. Gibraltar and the UK sovereign base areas (Akrotiri, Dhekelia) are too small to be regions and are absorbed like microstates: Gibraltar into the neighbouring Spanish region, the base areas into the neighbouring Cypriot regions.
- **Regions:** about 280 recognisable historical lands (e.g. France ~21 provinces, Germany 12, Russia 21, Turkey 14, Czechia 3), built from Natural Earth admin-1 units; a region row selects a whole country, a Natural Earth `region` value, units by name or single units by `adm1_code`. Neighbouring units are merged so that region outlines read well. Historical borders are approximated by modern administrative ones; no hand-drawn borders. A region never mixes owners on the start map. No region's name holds the whole name of another (`Flanders` beside `Picardy and Flanders`), repeats it in another spelling (`Moldova` beside `Moldavia`) or calls a region the proper part of a land (`Finland Proper`); Saxony and Lower Saxony, two states of Germany, are the one exception. The agent drafts the region table, the owner reviews it; the division may be revised after the owner sees the map, which is cheap while nothing depends on region IDs.
- **Generated, not drawn:** `tools/map-pipeline` builds the map from the tables, so changing the extent or the division means editing a table and regenerating; existing region IDs stay stable. Each run also writes an SVG preview of the regions for visual review in pull requests.
- **Projection:** Lambert azimuthal equal-area centred on Europe (cf. EPSG:3035), so region areas are true; Mercator would inflate Scandinavia and Russia.
- **Style:** schematic political map — regions filled with their country's colour (scenario data), thin region borders, thick country borders with constant on-screen width at any zoom, simplified but recognisable coastlines, flat sea, muted background land. Two themes, light and dark: the map theme in `packages/map-render` covers the area beyond the frame, sea, borders, background land and highlight; country colours are the same in both. The sea fills the frame only and a neutral colour lies beyond it; where the frame clips land, no coastline is drawn. Relief, rivers and decoration are later layers.

### Starting scenario

- **A stylised modern map.** It balances historical lands and the modern division; the game does not claim to show the modern political map. Ownership starts from the country codes of the Natural Earth units. The game's era and time span are not decided here: the scenario is replaceable data.
- **Disputed territories** follow UN-recognised borders: Ukraine within its 1991 borders (Crimea and the four oblasts claimed by Russia → Ukraine); a united Cyprus; Transnistria → Moldova; Abkhazia and South Ossetia → Georgia; Golan Heights → Syria; West Bank, Gaza and East Jerusalem → Palestine (UN observer state); Kosovo → Yugoslavia (below). The Golan Heights and East Jerusalem follow from the UN rule; the agent applied it, the owner did not decide them case by case.
- **Merged into larger countries** (deliberate departures from the modern map, chosen by the owner):
  - **Yugoslavia** (`YUG`) = Slovenia, Croatia, Bosnia and Herzegovina, Serbia with Kosovo, Montenegro, North Macedonia;
  - **Czechoslovakia** (`CSK`) = Czechia and Slovakia;
  - Luxembourg → Belgium;
  - the south-west corner of the frame (Mauritania, plus the clipped pieces of Western Sahara and Mali) → Mauritania;
  - the clipped piece of Kazakhstan's Qostanay region, surrounded by Russia → Russia;
  - microstates and tiny UK territories → their neighbours (see Map).
- **Country IDs:** ISO 3166-1 alpha-3; a historical state keeps its withdrawn alpha-3 code (`YUG`, `CSK`). ISO 3166-3 codes are four letters (`YUCS`, `CSHH`) and are not used.
- **Country colours** are computed by the pipeline: greedy colouring of the country adjacency graph from a fixed palette, so neighbours never share a colour.
- Implementation, checked against Natural Earth 5.1.2 attributes:
  - **Ownership overrides** (scenario level), by entity (e.g. `KOS` → `YUG`, `CYN` → `CYP`, `PSX` → `PSE`) and by unit (Crimea and Sevastopol, listed under RUS → `UKR`; Qostanay → `RUS`).
  - **Geometry patches** (map level): the Golan Heights and East Jerusalem, taken from the disputed-areas layer and attached to a Syrian and the Palestinian region; the Cyprus buffer zone (CNM), which has no admin-1 units, taken from admin-0. Each patch is cut out of whatever units it overlapped (Natural Earth draws the Golan Heights inside Israel's Northern District, 1,194 km², and East Jerusalem inside its Jerusalem District, 67 km²).
  - Abkhazia, South Ossetia, Transnistria and the four oblasts are already listed under GEO, MDA and UKR: no override needed.

### Viewer

- Pan and zoom: mouse drag and wheel; touch drag and pinch. The map starts filling the screen (the owner's choice after trying it on a phone); zooming out stops once the whole map fits. The map drags until its edge reaches the middle of the screen, so the middle of the screen reaches every point of the map and never leaves it: the controls cover the screen's edges, and while the map stopped at them the owner could not play Iceland or Saudi Arabia on a phone. Rejected: a margin as wide as the controls, measured by the client (no empty screen beyond need, but it ties the renderer to the panels' layout and moves whenever the region panel grows), and a margin of a fixed number of pixels (a guess that a taller panel breaks). When the screen turns, the centre stays; a map the player has not zoomed fills the new screen again, a zoom the player chose is kept.
- Hover highlight on desktop; click or tap selects a region; a panel shows the region name and its country name. Tap hit-testing has a tolerance for small regions. This exercises the whole chain core → renderer hit-test → client store → Angular panel.
- No labels on the map yet.
- Languages: English and Russian from day one; English is the fallback. UI strings go through Transloco; region and country names live in the map and scenario data per locale, keyed by ID, independent of Angular.
- Themes: light and dark. UI colours are CSS custom properties; the same theme choice drives the map theme.
- Switchers: a language switcher (EN / RU) and a theme switcher (light / dark) in a screen corner. Both apply instantly. On first launch the language follows the system locale and the theme follows the system colour scheme; an explicit choice is remembered on the device. The future settings screen takes them over.
- Preferences live in a client preferences service (signals) backed by `localStorage`. Accepted shortcut: iOS may evict WebView storage, which only resets the choices to the system defaults; move to Capacitor Preferences when settings start to matter.

## Implementation steps

Each step is one pull request: checks green, self-review, `/ali-review-pr-duo`, then the owner merges. The next step starts after the merge. Each step adds only the packages and tools it needs.

### Step 1.1 — Repository, workspace, quality gates, core model

- Bootstrap: `git init`, initial commit on `main` (`LICENSE`, `.gitignore`), public repo on GitHub, ruleset on `main`, working branch. This plan is committed in the first pull request.
- `AGENTS.md` with the working principles; `CLAUDE.md` stub.
- pnpm workspace with root tooling and `packages/core` only: catalog, `packageManager`, `devEngines.runtime`, shared strict `tsconfig`, ESLint, Prettier, Vitest with coverage thresholds, dependency-cruiser rules for the full module graph, Husky + lint-staged.
- `packages/core`: types `RegionId`, `CountryId`, `Region`, `Country`, `MapData`, `Scenario`, `LocalizedNames`; `loadWorld(map, scenario)` validates both and returns a read-only world.
- GitHub Actions: format check, lint, typecheck, tests with coverage, dependency-cruiser.
- Done when: CI is green, the ruleset is active, and the red CI run of a deliberate forbidden import is recorded in the PR description.

### Step 1.2 — Map pipeline and Europe data

- `tools/map-pipeline` runs on Node's type stripping (fallback `tsx`) and downloads Natural Earth `v5.1.2` with checksum verification into an ignored cache; raw geodata is not committed.
- Owner checkpoint 1: the map frame and what lies inside it (done: see Map and Starting scenario).
- Hand-written tables: the frame and non-playable land, regions (`id`, unit selectors, `en`/`ru` names), countries (`id`, `en`/`ru` names), ownership overrides, geometry patches.
- Pipeline: project → cut in the geometry patches → clip to the frame → split off non-playable land → assign units to regions → resolve owners → dissolve into regions → simplify → colour countries → write `map.json`, `geometry.topo.json`, `scenario.json` and the SVG preview. The output is committed.
- Done when: the three test tiers pass and the owner has reviewed the region table against the SVG preview (owner checkpoint 2).

### Step 1.3 — Web map viewer

- The Angular builder compiles workspace packages from source (verified), so no `tsc -b` fallback is needed.
- `packages/map-render` (PixiJS, pixi-viewport) per the renderer contract. Pure, unit-tested functions: hit-testing with tap tolerance, border classification (region border vs country border by ownership). It also exposes `regionScreenPoint(regionId)`, which the map host makes reachable from Playwright through a hook installed only in non-production builds.
- `apps/client` (Angular workspace, angular-eslint): a map host component, a signal store for the selection, the region panel, Transloco with `en` and `ru`, light and dark themes, the preferences service with the language and theme switchers. After the first frame the map host sets `data-map-ready` and `data-region-count`.
- Playwright smoke test with software WebGL flags (`--enable-unsafe-swiftshader`).
- Done when: the smoke test passes; the owner has opened the web build in a phone browser (dev server on the local network; mobile Safari and Chrome use the same engines as the WebViews), which is the first check of the main stack risk; the owner has looked at the map (the region division may be revised here).

### Step 1.4 — Desktop (Electron)

- `apps/desktop`: Electron shell serving the client through a privileged custom scheme (`protocol.handle`), not `file://`, which would break loading the map data and translations. Secure defaults: context isolation, sandbox, no Node integration in the renderer. The main process is TypeScript run by Electron's own type stripping (Electron 45 ships Node 24), with no build step.
- Window: opens maximized, titled Strategist. Packaged builds have no menu bar on Windows and Linux and the standard app, Edit and Window menus on macOS (Cmd+Q, copy and paste), and no developer tools; unpackaged development runs keep Electron's default menu and the developer tools. Fullscreen waits for the settings screen.
- `@electron/packager` produces an unpacked application directory per OS, with the app in an asar archive; macOS builds are ad-hoc signed so they launch on Apple Silicon. Fuses: `RunAsNode`, `NODE_OPTIONS` and extra `file://` privileges off; cookie encryption, embedded asar integrity and asar-only loading on. The `nodeCliInspect` fuse stays enabled so Playwright can attach.
- Playwright Electron smoke test against the packaged app, with software WebGL, in a fresh profile and with Chromium's sandbox on every OS (Playwright turns it off on Linux unless asked); on Linux under `xvfb-run`, with Ubuntu's AppArmor block on unprivileged user namespaces lifted. `pnpm smoke` runs it after the web smoke tests, for the host OS.
- CI matrix builds and smoke-tests on Windows, macOS and Linux runners.
- Done when: CI is green on all three and the app works on macOS locally.

### Step 1.5 — Mobile (Capacitor)

- `apps/mobile`: Capacitor 8 iOS and Android projects using the client build as `webDir`. Prerequisites to check first: Node 22+, JDK 21, Xcode 26+. The native projects are committed as Capacitor generates them, without its example tests (they assert the template's package name and `2 + 2`); `cap sync` copies the client build into them, outside git. iOS uses Swift Package Manager, Capacitor 8's default, so no CocoaPods.
- System bars stay visible: the map runs edge to edge under them, and the UI keeps to the safe area as on the web. An immersive mode waits for the settings screen, like fullscreen on desktop. Both orientations, as on the web. Capacitor's default icons and splash screens stay until a release step brands the app.
- CI: Android debug build on Linux, iOS simulator build on macOS; both jobs are required checks in the `main` ruleset.
- No automated tests in this step beyond the CI builds. The agent verifies rendering by screenshots on the Android emulator (via `with-emulator`) and the iOS simulator, and tap selection on the Android emulator; the iOS simulator takes no injected taps without extra tools, so the owner taps there, verifies pinch zoom and, if a phone is at hand, real-device performance.
- Done when: both builds are green and the checks above pass.

## Testing plan

- **[1.1] Core (unit):** `loadWorld` rejects duplicate IDs, regions without an owner, owners missing from the scenario, and names missing in either locale; accepts a valid world.
- **[1.2] Pipeline, three tiers:**
  - (a) unit tests of unit selection, overrides, geometry patches, merges and validation on a small synthetic fixture;
  - (b) build-time assertions on real data: every playable unit inside the frame belongs to exactly one region; every selector and unit name matches; no region mixes owners; region IDs of `map.json` and `geometry.topo.json` match;
  - (c) contract tests on the committed output, run in CI without network: `loadWorld` passes on `map.json` + `scenario.json`; IDs match across the files.
- **[1.3] Renderer (unit):** hit-testing returns the right region for points inside, near the edge within tolerance, in the sea and on background land; border classification marks country borders by ownership.
- **[1.3] Client (component):** the panel shows the selected region and country names in `en` and `ru`; the preferences service starts from the system language and colour scheme, applies an explicit choice and restores it on the next start.
- **[1.3] Smoke, web (Playwright):** waits for `data-map-ready`, checks `data-region-count`, clicks `regionScreenPoint` of a known region and expects its name in the panel; switches to RU and expects the Russian name; switches the theme and expects the map to be restyled, not recreated (exactly one canvas).
- **[1.4] Desktop (unit):** the app scheme maps a URL to the file under the client build, serves `index.html` for the root, and refuses a path that escapes the build or a malformed escape.
- **[1.4] Smoke, Electron (Playwright):** the packaged app opens and the map becomes ready with every region; the English hint shows, so the map data and the translations both load through the app scheme.
- **[1.5]** CI builds only; manual checks as described in the step.
- **[all]** dependency-cruiser and coverage thresholds on every pull request.

## Risks

- **Mobile WebGL performance** is the main stack risk. First checked in a phone browser in step 1.3, then in the WebViews in step 1.5. The simplification tolerance is the first lever.
- **WebGL in CI without a GPU:** Chromium's automatic software fallback is deprecated, hence the explicit SwiftShader flags. With them the smoke tests pass on GitHub's runners: Playwright Chromium on Linux, Electron on Linux, macOS and Windows. They do not check which renderer PixiJS picked, and PixiJS falls back to its canvas renderer when WebGL is missing, so a green smoke test does not by itself prove WebGL.
