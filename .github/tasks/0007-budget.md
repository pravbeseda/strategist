# 0007 — Budget

## Goal

Give every country money: a treasury that taxes fill and the army drains each turn, shown to the player in a country bar at the top of the screen beside the country's people and soldiers.

## Scope

**In:** a country bar with the country's population, army and treasury and a card of details for each; the menu behind the country's flag and the settings behind the menu; a treasury for every country, filled by taxes and drained by army upkeep at the end of each turn.

**Out:** spending (recruitment comes in plan 0008), debt and its consequences, tax rates and other policies, per-country rates, the treasuries of other countries on screen, real flags.

## Design decisions

- **Budget before recruitment, in a plan of its own.** Recruitment, its price and what a debt does come in plan 0008; until then the treasury fills with nothing to spend it on. Rejected: one plan with both (the owner chose to settle the budget first).
- **Income per turn: one coin a person, less ten coins a soldier.** Each country earns `TAX_PER_PERSON = 1` coin for every person and pays `SOLDIER_UPKEEP = 10` coins for every soldier in the regions it holds, counted once the turn's battles are over and before the population grows, so the card shows what the next turn brings if no battle changes it. A captured region pays its new owner from the turn it changes hands. At the start, with 0.4 % of the people under arms, the army costs about 4 % of a country's taxes, near the share European budgets give their armies. `shortcut: one tax and one upkeep for every country; per-country rates and a tax policy replace them with the economy.` Rejected: one coin a soldier (the army costs 0.4 % of taxes and its upkeep goes unnoticed), no upkeep until recruitment (the formula changes again in plan 0008).
- **Every country has a treasury.** It starts with one turn's income, collected when the game starts so that turn 1 does not open on an empty treasury, is stored unrounded and shown rounded, as the population is, and may fall below 0; what a debt does comes with plan 0008. Countries at peace fill theirs too, ready for the AI to recruit in plan 0008. Rejected: the player's treasury only (the state and the save change shape again when the AI recruits).
- **A country's changing values live in one record per country.** `GameState.countries: Record<CountryId, CountryState>` with `interface CountryState { readonly treasury: number }`; the economic values to come become fields of `CountryState`, and the save checks the set of countries once. It is an interface, not a class: the state is plain data that the core replaces rather than changes and the save carries through JSON. The regions' values stay records of their own. Save version 7 checks a state for every country of the world and no other, each treasury a finite number within the safe integers.
- **A country bar at the top of the screen.** It starts with the player's country as a round disk of its colour, which opens the menu (☰ before a game), and goes on with the country's numbers, each under its icon: `93 млн`, `16 млн`, `64 тыс.`. A number opens a card of details under the bar; a second click, ✕, Escape or a click elsewhere closes it, and the card lies over the turn report. The bar shows its numbers in compact notation on every screen, to fit three of them on a 320 px phone, and the card shows them whole; plan 0002 rejected compact notation for the region panel because it hid the growth, which the card shows. When the details outgrow a card, it becomes a full-screen window. Rejected: the bar at the bottom with the turn bar (the bottom of a phone fills to about 40 %), a window with tabs (more work before there is much to show in it). The variants were compared on mock-ups at 320 px and on a desktop. In step 7.2 the icons moved above the numbers on every screen: with the treasury, three Russian numbers each after its icon reached 366 px, past the 308 px a 320 px phone allows, and stacked they take 274 px even at `1,6 млрд`. Rejected: a tighter row (a treasury in billions still overflows it), stacking on narrow screens only (two layouts of one bar).
- **The cards.** Population: the total, its growth per turn and every region of the country, largest first. Army: the soldiers of every region, largest first, and from step 7.2 their upkeep per turn. Treasury: the treasury, the taxes (`People: 16,244,861 × 1`), the army upkeep (`Soldiers: 64,495 × 10`) and the income per turn. The count follows a label and a colon, as in the region panel, so that the Russian noun needs no plural form (`Жителей: 16 244 861 × 1`). Rejected: choosing the noun's form with `Intl.PluralRules` (a second way of writing numbers for one line), abbreviations (`солд.` is not one).
- **Icons from Game Icons.** `Credits currency` by Delapouite for the treasury (chosen over `Cash` by Lorc and `Money stack` by Delapouite at the step 7.2 checkpoint), `Person` by Delapouite for the population and `Shield` by Sbed for the army, from game-icons.net under CC BY 3.0, whose authors the settings credit. They are single SVG paths kept in the client and drawn in the text colour, so they look the same on every platform and follow the pressed button and the theme; a set made for games has the castles, crowns and ships later steps need. Chosen from ten open sets compared on mock-ups. Rejected: emoji (each platform draws its own, and they keep their colours on the pressed button), interface sets such as Phosphor or Material Symbols (fewer game objects), icons drawn for the game (they did not look good).
- **The menu and the settings.** The ☰ in the top-left corner becomes the bar's country disk; its menu names the country and offers `My country on the map`, which moves the highlight there from the turn bar's swatch, `New game` and `Settings`. Settings is a dialog in the style of the New game question, with the language and theme switchers that leave the top-right corner and the credit for the icons. Rejected: keeping the switchers on screen (a 320 px screen has no room for them beside the bar).

## Implementation steps

Each step is one pull request: checks green, self-review, `/ali-review-pr-duo`, then the owner merges. This plan is committed in the first pull request.

### Step 7.1 — The country bar

- Core: `countryTotals` (the people and soldiers of a country's regions) and `growthPerTurn`, with the turn's growth taken from one place.
- Client: the country bar with population and army, their icons and their cards; the menu behind the country disk with `My country on the map` and `Settings`; the settings dialog with the icons' credit; the turn bar without its swatch.
- Done when: the tests below pass, CI is green on every platform, and the owner has opened the cards and the settings on the web and on a 320 px screen.

### Step 7.2 — The treasury

- Core: `CountryState` and `GameState.countries`, `newGame` and the save (version 7); the income in `endTurn`; `budget` (a country's taxes, upkeep and income).
- Client: the treasury first in the bar with its icon, and its card; the army upkeep in the army card.
- Done when: the tests below pass, CI is green on every platform, the owner has watched the treasury grow over a few turns, and `SOLDIER_UPKEEP` is tuned if needed.

## Testing plan

- **[7.1] Core (unit):** `countryTotals` sums the people and soldiers of the country's regions only and follows captures; `growthPerTurn` of a population is what a turn adds to it.
- **[7.1] Client (component):** the bar shows the player's population and army in compact notation and names them whole for assistive technology, each after its icon; a number opens its card with the total, the growth or the regions largest first, and a second click, ✕ or Escape closes it; before a game the bar holds only the menu; the menu's disk takes the country's colour, `My country on the map` highlights the country, and `Settings` opens the dialog, which switches the language and the theme and credits the icons' authors; both languages.
- **[7.1] Smoke, web (Playwright):** the army card lists Bohemia with the garrison the region panel shows; the country is highlighted from the menu wherever the map is; the language and the theme switch from the settings; on a 320 px screen the bar and its card stay 12 px clear of the screen edges, and on a short one the card reaches down to 12 px above the bottom before it scrolls.
- **[7.2] Core (unit):** a new game gives every country one turn's income; a turn adds each country's taxes less its upkeep over the regions it holds after the battles; a region captured this turn pays its new owner; a treasury may fall below 0; the state round-trips through its save, and a save with a missing, unknown or non-finite treasury does not load.
- **[7.2] Client (component):** the treasury in the bar and its card with the taxes, upkeep and income in both languages; the army card's upkeep.
- **[7.2] Smoke, web (Playwright):** end a turn and see the treasury grow by the income the card showed; on a 320 px screen the bar stays 12 px clear of the edges with the treasury of turn 1, and the turn report starts below it.

## Risks

- **Money with nothing to buy:** the treasury only grows until plan 0008. Accepted; the step shows the income the recruitment will be balanced against.
- **The bar on a phone:** three numbers in Russian beside the disk must fit 296 px. Compact notation and the 320 px smoke test are the guard.
- **Icons drawn for larger sizes:** Game Icons are detailed silhouettes, and some blur at 18 px. The owner checkpoint is the guard; another icon of the same set replaces one that does not read.
