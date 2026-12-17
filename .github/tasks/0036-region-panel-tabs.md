# 0036 — The region panel in tabs

## Goal

Make the region panel quick to read, and leave the map more room on a phone.

Until now the panel told everything in up to sixteen lines of text of one weight, labels and numbers together, and covered three quarters of a 360 × 720 px phone at its longest.

## Scope

**In:** the layout of the region panel: four tabs named by their numbers, the facts of the open one as labels and values, the warning of partisans or a rebellion, the orders with their ✕ and the actions.

**Out:** new facts or rules, the attack dialog, the country bar, the turn report.

## Design decisions

The owner chose the layout on 2026-12-17 among four live mockups over the real map: a table in sections, tiles with a bar of nations, a summary that unfolds, and rows with icons.

- **Four tabs, each showing its number:** the country (the flag with its relations with the player, or the reputation of the player's own), the people (the population), the army (the garrison) and the defence (a defender's strength, with the fort's level as three marks). Rejected: the table (as tall as the lines, and a third taller for a foreign region), the tiles and the rows with icons (nations and enemies by flag alone, and at best a quarter lower).
- **One tab is always open, the country at first (the owner's).** The mockup could fold all four away. With the country open the panel of a region with orders, a fort and partisans still takes 265 px of a 360 px wide phone instead of 552, and of a region at war 242 instead of 313. The open tab stays open from region to region, so that neighbours compare by one number's details without a tap for each, and returns to the country with a new game or a restart.
- **The details unfold above the tabs.** The panel stands on the bottom of the screen, so the tabs and the actions stay under the finger when the open tab changes its height.
- **A label and its value stand at the two edges of a row,** as in the cards of the country bar. The nations have a bar each, in the colour of their country, beside the name and the share.
- **What presses stays out of the tabs:** `At war` beside the region's name, the partisans or the chance of a rebellion above the tabs, in the colour of war in a region of the player's and plain in any other, where they are no threat to the player.
- **An order shows on its tab.** A badge counts what can be called back there: the detachments and the recruitment on the army, the fort's next level on the defence.
- **`Fortify` carries the price of the next level and the strength it gives,** `2M → ×2.35`, in place of a line of its own.
- **The reputation shows also when it is clean,** superseding plan 0025, since the tab names it. It no longer tells its soldiers' strength, superseding plan 0028: the same number stands among the factors of the defence.
- **The factors of the strength are always listed,** the fort's alone too, superseding plan 0028.
- **The panel is 360 px wide,** or as wide as a narrower screen leaves it, so that it keeps its width from region to region and tab to tab.

## Implementation steps

One pull request: checks green, self-review, `/ali-review-pr-duo`, then the owner merges. This plan is committed in it.

### Step 36.1 — The tabs

- Client: the new template and styles of `RegionPanel`; the labels in both languages in place of the lines; `Army: N` of the turn report under a key of its own.

## Testing plan

- **Client (component):** the country open at first; the open tab kept from region to region; the number of each tab; every fact under its tab in both languages; the badges; the warning's tone; the orders, the recruitment and the fort called back from their tabs; `Fortify` with its price and strength.
- **Smoke, web (Playwright):** the tests that read the panel open the tab first; on a 320 px screen the panel keeps its width with each of its tabs open.
