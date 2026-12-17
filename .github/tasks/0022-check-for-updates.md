# 0022 — Check for updates

## Goal

Let the player bring the installed web app up to the newest build from the menu.

Plan 0015 left the update to the service worker: it looks for a build when the page loads and serves it from the load after. An installed app on a phone comes back from the background without loading the page, so the worker neither looks for a build nor serves the one it holds: the owner's phone ran a build several deploys old.

## Scope

**In:** a `Check for updates` item in the menu of the web client, which reloads the page into a newer build or tells that there is none, or that the check failed.

**Out:** a check when the app comes back from the background, a mark on the menu button for a build that is ready, a reload without the player's word; updates of the desktop and mobile apps, which their installers and stores bring; a smoke test.

## Design decisions

- **The check is the player's, from the menu.** The owner deploys and knows when a build is out. Rejected: a check on every return to the app with a mark on the menu button (more code and a request on every return; it can come later on top of the same service), a reload on its own (in the middle of a turn it closes an open dialog and the turn report, and starts a part of the record at an arbitrary point).
- **A newer build reloads the page at once.** The player asked for it, and the game is saved after every change; a game played across builds gains a record part of its own (plan 0014). Rejected: a dialog to confirm (a second tap for what the first one asked).
- **The item tells the outcome.** It reads `Checking for updates…`, then `Updating to <version>` while the worker downloads a newer build, and is disabled while either runs; unless the page reloads into a newer build, it then reads `The latest version is installed` or, when the check or the download failed, `Could not check for updates`; the menu stays open to show it, and a menu opened anew offers the check again. Rejected: a dialog (a component for one line), a line in the settings beside the version (the owner asked for a menu item).
- **`activateUpdate` tells whether the page is behind, not `checkForUpdate`.** Angular's worker answers a check with `false` when the server has nothing newer than the worker holds. That is also the case once the worker has downloaded the newer build at a page load while the page still runs the one before, which is how an installed app usually stands. So `AppUpdate` runs the check for its download only, then asks the worker to move the page to the newest build it holds: `true` means the page was behind, and it reloads.
- **Only the worker's `NO_NEW_VERSION_DETECTED` means the latest build.** The worker answers `false` as well when the server did not answer or the download failed. It sends that event only after the server answered with a build it holds; without it the check failed.
- **The worker's manifest names the version of its build.** The page that downloads a build runs an older one, so the number must come from the server: `scripts/build.ts` adds it to the built `ngsw.json` as `appData`, which the worker hands on with `VERSION_DETECTED`, just before the download. A build the worker holds already downloads nothing, so the page reloads without naming it. Rejected: a version file of its own (one more request, which may answer for another build than the worker's).
- **The item shows only where a worker serves the page.** `SwUpdate.isEnabled` follows the registration of plan 0015: the web, and neither the desktop and mobile apps nor the development server. It tells only that a worker may be registered, so the page must also have one as its controller. A page loaded past the worker, as a forced reload does, has none, and Angular would keep its check waiting for a worker without end; that page came from the server, so it is the newest build already. Rejected: telling such a check failed (the network is fine, and the item would never work there), a limit on the wait (a slow download would be told as a failure).

## Implementation steps

One pull request: checks green, self-review, `/ali-review-pr-duo`, then the owner merges. This plan is committed in it.

### Step 22.1 — Check for updates

- Client: `AppUpdate` over `SwUpdate`, with the page's reload behind `RELOAD_PAGE`; the item in `GameMenu`; the strings in both languages.
- Docs: `AGENTS.md` names the check.
- Owner checkpoint: after the merge, bring the phone to this build the old way (close the app fully, open it, close it and open it again); after the next deploy, update it from the menu.

## Testing plan

- **Client (unit):** the page reloads into a newer build from the server, and into one the worker holds already, with or without a network; the latest build is told, without a reload; a check fails when the server does not answer, when the download fails and when the worker refuses; the newer build is named while it downloads, unless its manifest names no version; the outcome of a finished check is forgotten, a check or a download in flight is not; no check without a registered worker, nor on a page loaded past it.
- **Client (component):** the menu has no item without a worker; the item tells the outcome and keeps the menu open; it names a check in flight, and the version while that downloads, and is disabled until it ends; it tells a failed check; a menu opened anew offers the check again.
- **Manual, before the PR:** three production builds served locally in turn to Chromium with the real worker: the latest build is told; a newer build on the server reloads the page into it; a build the worker downloaded at a page load reloads the page into it; a stopped server is told as a failed check; a page reloaded past the worker has no item, and has it again once reloaded as usual.
- **Smoke:** none added. The smoke tests run on the development server, which has no worker.

## Risks

- **A check on a first visit reloads the page once for nothing.** That page came from the network before the worker took control, so the worker does not know its build and moves it. Accepted: it reloads into the same build, the game is saved, and an installed app always starts from the worker.
- **The item reaches a phone the old way.** The build that brings it is served only after the app was closed fully and opened twice.
- **Not tried on a phone before the merge.** Chromium on a computer stood in for it; the owner checkpoint covers iOS and Android.
