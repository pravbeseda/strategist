# 0018 — Country rankings

## Goal

Let the player see where their country stands among the others: a ranking of the countries by treasury, by population and by army, opened from the game's menu. More indicators join it later.

## Scope

**In:** the ranking in the core, with the fog of war applied; a `Statistics` item in the menu during a game; a dialog with a switcher of the three indicators over the full list of countries.

**Out:** a country's place on the bar's cards, a click on a row (the country on the map, its details), scrolling the list to the player's row, history and charts, indicators beyond the three.

## Design decisions

- **The army keeps the fog of war.** The army ranking orders the countries by their soldiers but shows the number of the player's only; every other country reads `?`. A country of one region (8 of the 51) has its whole army in one garrison, so its total is the garrison plan 0012 hides. The order gives away a bound, more or fewer soldiers than the player's, not a count. Rejected: exact totals (the garrison of every one-region country in the open), rounded estimates (the same within a few per cent), no army ranking until scouting comes (not what was asked). Treasuries and populations are not hidden, as plan 0012 says, so their rankings show every value.
- **The core ranks.** `ranking(state, stat)` returns the countries that hold a region, from the most of `stat`, each with its value or none where the fog hides it; equal values follow the countries' ids. The client cannot sort by a value it is not given, so the rule stays beside `knownGarrison`. The player's treasury is `freeTreasury`, the number the bar shows. A country without regions is left out. Rejected: ties by name (the core knows no locale, and the values rarely tie).
- **The menu opens it.** `Statistics` / `Статистика` stands under `My country on the map` while a game is on, and opens a modal dialog the way `Settings` does. Indicators to come will have no number on the bar, which holds only three on a 320 px phone. Rejected: a place line on each card of the bar (indicators without a card still need the menu), a fourth button on the bar (no room).
- **One list under a switcher.** The dialog has a button group of the indicators, their icons above their names from the bar, and under it a table of every country: place, flag and name, value in compact notation. The player's row stands out in bold on a tint. The group follows the settings' switchers (`aria-pressed`); the list scrolls under it, and renders only while the dialog is open. A new indicator is one more button. Rejected: one table with a column per indicator sorted by its header (three numbers and a name crowd a 320 px screen already), the top ten with the player's row below (hides the countries just above and below the player).

## Implementation steps

One pull request: checks green, self-review, `/ali-review-pr-duo`, then the owner merges. This plan is committed in it.

### Step 18.1 — Country rankings

- Core: `RANKED_STATS`, `RankedStat`, `RankingEntry` and `ranking` in `ranking.ts`.
- Client: `StatisticsDialog`; the menu item; the translations in both languages.
- Smoke: the statistics open from the menu and list the player's country.

## Testing plan

- **Core (unit):** each indicator orders the countries from the most; the player's treasury counts the recruitment ordered; a country without regions is left out; equal values follow the ids; the army ranking gives the player's value and no other.
- **Client (component):** the menu offers `Statistics` only during a game and opens the dialog; the dialog lists the countries by treasury with their flags and the player's row marked; the switcher ranks by population and by army, foreign armies reading `?`; the names follow the language.
- **Smoke, web (Playwright):** after picking a country, `Statistics` opens a list of 51 countries with the player's among them.

## Risks

- **The order of armies hints at their size.** A neighbour above the player has more soldiers. Accepted: a bound, not a count, and real rankings of military power are public too.
- **More indicators crowd the switcher.** Three buttons fill a 320 px dialog. Accepted: the switcher becomes a select when the fourth comes.
