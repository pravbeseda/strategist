# 0018 — Country rankings

## Goal

Let the player see where their country stands among the others: a ranking of the countries by treasury, by population and by army, opened from the country bar. More indicators join it later.

## Scope

**In:** the ranking in the core, with values only where the fog of war lets them; a statistics button on the country bar during a game; a dialog with a switcher of the three indicators over the full list of countries.

**Out:** a country's place on the bar's cards, a click on a row (the country on the map, its details), scrolling the list to the player's row, history and charts, indicators beyond the three.

## Design decisions

- **The treasury and the army give places only.** Their rankings order the countries and show no value, the player's own included, which the bar shows; only the population ranking shows its values. A country of one region (8 of the 51) has its whole army in one garrison, so its total is the garrison plan 0012 hides. A treasury gives the army away in turn: it grows each turn by the people, which are public, less the upkeep of the soldiers, and the AI at war spends all of it on recruits, so a foe's treasury is the recruits of its next turn. The order gives away a bound, more or less than the player's, not a count. Rejected: exact totals (the garrison of every one-region country in the open), rounded estimates (the same within a few per cent), the player's value beside `?` for every other country (a column of question marks), foreign treasuries in the open (the army worked out from them), no ranking of the two until scouting comes (not what was asked).
- **The core ranks.** `ranking(state, stat)` returns the countries that hold a region, from the most of `stat`, with their values for the population and without for the treasury and the army; equal values follow the countries' ids. The client cannot sort by a value it is not given, so the rule stays in the core, beside `knownGarrison`. Every treasury is the one the turn began with, the player's too: placed by `freeTreasury`, the player would move their own place by ordering and cancelling recruits, and read a neighbour's treasury to a recruit's price from the order. A country without regions is left out. Rejected: ties by name (the core knows no locale, and the values rarely tie).
- **The bar opens it.** A fourth button stands right of the army while a game is on, the `Progression` icon without a number, named `Statistics` / `Статистика` for a screen reader, and opens a modal dialog the way `Settings` does. To make room for it the bar's buttons keep 5 px at their sides, and the numbers shrink with a screen narrower than 373 px, from 14 px down to 12 px at 320 px. Russian has the widest compact numbers, and Iceland, which begins with thousands in all three, the widest bar: on a 320 px phone it has 31 px to spare in macOS's font, and fits in the Linux runner's, which is a tenth wider. Indicators to come will have no number on the bar. Rejected: a `Statistics` item in the menu (built first; two taps away and out of sight), a place line on each card of the bar (indicators without a card still need a way in), the fourth button between sides of 8 px (16 px too wide for Iceland in macOS's font), numbers of 14 px on every screen (13 px too wide in the runner's font), a narrower menu button and sides of 3 px (smaller touch targets on every screen), the button only on a screen of 360 px or wider (two ways in).
- **One list under a switcher.** The dialog has a button group of the indicators, their icons above their names from the bar, and under it a table of every country: place, flag and name, and the value in compact notation where the ranking gives one, its columns named for a screen reader only. The player's row stands out in bold on a tint. The group follows the settings' switchers (`aria-pressed`); the list scrolls under it, and renders only while the dialog is open. A new indicator is one more button. Rejected: one table with a column per indicator sorted by its header (three numbers and a name crowd a 320 px screen already), the top ten with the player's row below (hides the countries just above and below the player).

## Implementation steps

One pull request: checks green, self-review, `/ali-review-pr-duo`, then the owner merges. This plan is committed in it.

### Step 18.1 — Country rankings

- Core: `RANKED_STATS`, `RankedStat`, `RankingEntry` and `ranking` in `ranking.ts`.
- Client: `StatisticsDialog`; the bar's button; the translations in both languages.
- Smoke: the statistics open from the bar and list the player's country.

## Testing plan

- **Core (unit):** each indicator orders the countries from the most; the recruitment the player orders leaves their place by treasury where it was; a country without regions is left out; equal values follow the ids; the population ranking gives its values, the treasury and the army rankings none.
- **Client (component):** the bar offers the statistics only during a game and opens the dialog, closing its card; the dialog lists the countries by treasury with their flags and the player's row marked; the switcher ranks by population with its values and by army without; the columns are named for a screen reader; the names follow the language.
- **Smoke, web (Playwright):** after picking a country, `Statistics` opens a list of 51 countries with the player's among them, valued for the population only; on a 320 px phone the dialog fits the screen, and so does the bar with Iceland's numbers in Russian.

## Risks

- **The order hints at the size.** A neighbour above the player has more soldiers, or more coins. Accepted: a bound, not a count, and real rankings of military power are public too.
- **The font decides the bar's width.** `system-ui` is another font on each platform, and one wider yet than the Linux runner's could push the fourth button past the edge of a 320 px phone in Russian. Accepted: the smoke test measures the widest start in the widest font at hand, and a country that grows moves to millions, which are narrower.
- **More indicators crowd the switcher.** Three buttons fill a 320 px dialog. Accepted: the switcher becomes a select when the fourth comes.
