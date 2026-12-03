# 0009 — Peace

## Goal

Let the player end a war: a country at war agrees to peace once it has stopped taking the player's regions, so a small country that holds its front is no longer doomed by a war it started.

## Scope

**In:** peace between the player and a country at war, the rule by which the AI agrees, the countdown to it in the region panel.

**Out:** wars declared by the AI, alliances and guarantees, truces, peace terms and ceded regions, peace proposed by the AI, wars between other countries, balance (a defender's advantage, prices).

## Design decisions

- **Peace only, offered by the player.** The player makes peace with a country at war; the AI only agrees or not. Plan 0006 is superseded where a war, once started, never ends; plan 0006 stays as written. Rejected: wars declared by the AI (they make small countries more vulnerable, against the goal), alliances and guarantees (they need wars between other countries, which the core does not have).
- **The AI agrees after two calm turns.** A country at war agrees to peace once it has taken no region of the player's for `PEACE_CALM_TURNS = 2` turns: counted from the turn after the battle that started the war, or the turn after its last capture of a region of the player's. A war started by the player's attack in turn 5 gives the AI turns 6 and 7 to answer, and peace is open from turn 8. `GameState.wars: readonly War[]` replaces the list of countries, with `interface War { readonly country: CountryId; readonly calmSince: number }`, the turn the AI's calm began; `endTurn` sets it to the next turn when the war starts and when the AI takes a region of the player's, a region the player took that turn included. `turnsToPeace(state, country)` is `calmSince + PEACE_CALM_TURNS - turn`, at least 0. The rule rewards a held front and gives the balance plan its target: a small country should be able to hold its front for two turns. Rejected: the balance of forces at the front (one turn of massing the army there buys peace, and Germany's recruits soon outnumber any small neighbour), peace always after a number of turns (take a region and wait).
- **Everyone keeps what they hold.** Regions, garrisons and people stay as they are at peace, so a region held through the calm is the player's. Rejected: returning to the borders before the war (the save keeps every region's owner before each war, and war can no longer enlarge a country).
- **No truce.** The player may attack again at once; the war starts anew, its calm from the next turn. A new war costs the player already: at peace the AI saves its treasury and spends it on recruits once at war again. Rejected: a truce of four turns (a term in the state and the save and a ban in `isOrderRoute`, while it binds only the player, since the AI declares no wars).
- **Peace comes at once, from the region panel.** The panel of a region of a country at war shows, on a line under the country and its `At war` / `Война`, `Turns to peace: 1` / `Ходов до мира: 1`, the count after a label and a colon so that the Russian noun needs no plural form; at 0 the line goes and `Make peace` / `Заключить мир` shows at the foot of the panel. The button opens a confirm dialog, `Make peace with Germany?` / `Заключить мир: Германия?`, which says that each side keeps the regions it holds and, when there are some, that the player's orders against that country are cancelled. `makePeace(state, country)` drops the war and the player's orders into that country's regions, which would otherwise start a new war; the player's recruitment stays. Since the country no longer counts as at war, its AI neither attacks nor recruits at the end of that turn. Rejected: a proposal answered at the end of the turn (a proposal in the state and the save and an order into that country's regions to settle, while the answer is known in advance).
- **Save version 10** keeps the wars as records and checks each: a country of the world other than the player's, once, its `calmSince` a safe integer from 2 to the turn.

## Implementation steps

Each step is one pull request: checks green, self-review, `/ali-review-pr-duo`, then the owner merges. This plan is committed in the first pull request.

### Step 9.1 — The calm

- Core: `War` and `GameState.wars` as records, `newGame` and the save (version 10); `endTurn` setting `calmSince` when a war starts and when the AI takes a region of the player's; `PEACE_CALM_TURNS` and `turnsToPeace`.
- Client: `Turns to peace` under the country at war in the region panel.
- Done when: the tests below pass, CI is green on every platform, and the owner has watched the countdown in a war on the web.

### Step 9.2 — Peace

- Core: `makePeace`.
- Client: `Make peace` in the region panel when `turnsToPeace` is 0, and its confirm dialog.
- Done when: the tests below pass, CI is green on every platform, the owner has made peace on the web and on a 320 px screen, and `PEACE_CALM_TURNS` is tuned if needed.

## Testing plan

- **[9.1] Core (unit):** a war started in a turn, by a repelled attack too, calms from the next one; a capture of a region of the player's by the AI moves the calm to the next turn, while a repelled attack of the AI's and a capture by the player do not; `turnsToPeace` counts down to 0 and stays there; the state round-trips through its save, and a save with an unknown, own or repeated war, or a `calmSince` below 2 or past the turn, does not load.
- **[9.1] Client (component):** the panel of a country at war shows `Turns to peace` with the count in both languages; a country at peace shows neither it nor `At war`.
- **[9.1] Smoke, web (Playwright):** the war test sees `Turns to peace: 2` with `At war` after the first turn.
- **[9.2] Core (unit):** `makePeace` drops the war and the player's orders into that country's regions, keeps the other orders and the recruitment, and throws `RangeError` for a country not at war or one with turns to peace left; the country makes no orders and no recruits at the end of that turn; an attack on it afterwards starts a new war calming from the next turn.
- **[9.2] Client (component):** `Make peace` shows at 0 turns to peace instead of the count; the confirm dialog names the country in both languages and mentions the cancelled orders only when there are some; confirming removes `At war` and the cancelled orders, cancelling changes nothing.
- **[9.2] Smoke, web (Playwright):** from a stored game of Czechoslovakia at turn 4 of a war with Hungary, calm since turn 2, make peace from Central Hungary's panel and see `At war` gone from it; on a 320 px screen the panel with `Make peace` stays 12 px clear of the screen edges.

## Risks

- **Peace out of reach against a large neighbour:** with no defender's advantage, Germany's recruits take a region of Czechoslovakia's nearly every turn, so the calm never comes. Left alone after an attack, every neighbour of Czechoslovakia, Austria too, takes one of its regions within the two turns; recruits at the front hold Hungary off. The smoke test starts from a stored war, so that it does not hang on these numbers, which balance will change. Accepted: balance, with this rule as its target, is the next plan.
- **Peace as a shield for conquest:** the player takes a region, holds it for two turns and keeps it at peace. Accepted: holding a region against a country recruiting at the front is the conquest.
- **The panel on a phone:** `At war`, the countdown and `Make peace` share a 320 px screen. The smoke test is the guard.
