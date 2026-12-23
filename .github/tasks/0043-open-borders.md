# 0043 — Open borders

## Goal

Step 3 of plan 0040. A country trades with the whole map, less with distance, and two neighbours may sign a treaty of open borders, which pays both and warms their relations. The map shows every open border, and how far the influence of the player reaches.

## Scope

**In:** trade with every country; the treaty, its signing, its end and the price of a betrayal; the AI's part in them; the country's tab, the turn report, the borders on the map and the map's influence mode.

**Out:** the diplomacy screen, which the owner put off (Q5); migration (step 5); passage of troops (step 12); any other treaty.

## Design decisions

- **Trade goes with every country (Q1),** treaty or none. What two neighbours earn stays as it is, and each border of countries on the shortest way beyond the first halves it: a neighbour's neighbour brings a half, the next a quarter. A sea crossing counts as a border, as it does for neighbours now. A hostile country brings nothing and blocks no way. Open borders with a country make the trade with it 1.5 times as large, on top of the friends' double. Rejected: trade through chains of treaties, which the owner found unlike the real world; a trade deal of its own for far countries.
- **Who signs (Q2).** Two neighbours at peace. A country agrees with a chance of `between(relations, 0, FRIENDLY_RELATIONS)` times the square of what the other's reputation leaves: 50 % at relations of 20, and 18 % there for a country with a reputation of −40.
  - **The player offers** from the country's tab, which shows the chance. The offer waits like an order, may be withdrawn, and is answered as the turn ends by the chance the tab showed. A refusal allows another offer after 8 turns. A war or a lost border in that turn drops the offer without a refusal.
  - **An AI offers the player** open borders with 2 % of that chance a turn. The player may accept during the next turn; doing nothing lets the offer lapse.
  - **Two AI countries** sign with a chance of 2 % a turn times the relations' part and what both reputations leave.

  Rejected: relations alone, relations with the partner's gain by trade.

- **What it does to relations (Q3).** A reason of its own, `openBorders`: a point for each year of the treaty, up to 5, on top of the 30 of peace. Closed borders sour nothing. Rejected: a common limit of 30; up to 10, with which 91 % of neighbours are friends by turn 400 and the wars stop; closed borders that halve the warming.
- **How it ends (Q4).**
  - The player closes the borders by a button that acts at once after a confirmation, as making peace does. An AI closes them as a turn ends with a chance of `5 % × (1 − r × between(relations, −40, 0))`, `r` what the partner's reputation leaves, squared: never for a clean partner at relations of 0 or better, 2.5 % at a reputation of −30. The two may sign again after 8 turns.
  - A war ends it, and so does the loss of the last common border, which costs nothing.
  - **A betrayal:** a war on a partner costs its aggressor 30 of reputation in place of `REPUTATION_WAR_COST`, for 4 turns after the borders closed too, whoever closed them, or closing first would dodge the price. The AI weighs its chance to declare by its reputation less the 20 a betrayal costs above another war, whose own 10 it never weighs; so it was simulated.

  Rejected: no special price; no war until the borders have been closed for 4 turns.

- **The screen (Q5).** No diplomacy screen for now. The country's tab has the treaty beside the mission and the peace: that the borders are open, or the turns to a new treaty, the reason among those of the relations, and one button to offer with the chance, withdraw, accept or close. The move dialog names the price of an attack on a partner.
- **Every open border is green on the map,** the player's or not, as every war's is red (the owner's addition), and as wide. A war has the border if both could. Neighbours across the sea have no line, so there the tab alone tells.
- **The report** tells the answer to each offer of the player's, an offer to the player with `Accept`, and a partner that closed its borders. Treaties of other countries stay on the map.
- **The influence mode of the map:** a button in the turn bar beside the report's colours each region by its people's attitude to the player, from pale to dark in one hue, with a legend, and outlines the foreign regions that like the player best. The armies, the arrows and the borders stay, the outlines under the borders so that a war and an open border show over them. On a narrow screen the legend gives way to the panel of a region. The app forgets it when it closes.
- **The treasury card** lists the five partners that bring the most and one row for the rest, since a country now trades with about forty.
- **AI missions** still go to neighbours alone, drawn by their trade.
- **The state:** `Relation` gets `borders`: open since a turn, or closed or refused in one, kept for the 8 turns it counts, and left out for the rest; `GameState` gets the player's offers of the turn and the offers made to the player. `SAVE_VERSION` 25.
- **The record** gets the player's offers, the offers accepted and the borders closed in a turn. `RECORD_VERSION` 8.

## Simulation

Scripts on a copy of the core of 574473d, not in the repository. 24 worlds of 400 turns a row, errors about 0.7 of a country and 2 of a region. Romania is played by a peaceful script with 25 % of its income on culture and 20 % of its budget on welfare, and offers a treaty to each neighbour every 8 turns.

| Rule                                              | Countries left | Largest country | Wars, turns 1–200 and 201–400 | Trade in Romania's earnings, turn 100 |
| ------------------------------------------------- | -------------- | --------------- | ----------------------------- | ------------------------------------- |
| Today                                             | 26.9           | 46              | 65 + 24                       | 11 %                                  |
| Q1: trade with everyone, no treaty                | 28.4           | 46              | 68 + 25                       | 25 %                                  |
| The same, missions to neighbours alone, 48 worlds | 29.0           | 42              | 68 + 23                       | 26 %                                  |
| The same, built (step 43.1), 48 worlds            | 29.6           | 41              | 68 + 24                       | 26 %                                  |
| Q1: far countries by a trade deal                 | 27.5           | 45              | 66 + 26                       | 24 %                                  |
| Q2: signing by relations alone                    | 29.7           | 43              | 67 + 24                       | 28 %                                  |
| Q2: by relations and reputation                   | 28.8           | 42              | 66 + 25                       | 29 %                                  |
| Q3: a treaty adds up to 5                         | 29.7           | 41              | 66 + 16                       | 29 %                                  |
| Q3: up to 10                                      | 32.5           | 38              | 62 + 6                        | 28 %                                  |
| Q3: closed borders halve the warming              | 24.8           | 45              | 88 + 25                       | 26 %                                  |
| Q4: a war just ends the treaty                    | 30.1           | 39              | 64 + 15                       | 28 %                                  |
| Q4: a betrayal costs 30                           | 31.3           | 38              | 62 + 11                       | 28 %                                  |
| Q4: 4 turns of notice                             | 34.4           | 34              | 57 + 6                        | 28 %                                  |
| **All of this plan, 48 worlds**                   | **32.8**       | **36**          | **61 + 12**                   | **29 %**                              |
| The same, built (step 43.2), 48 worlds            | 31.7           | 39              | 64 + 13                       | 28 %                                  |

The rows of Q1 to Q4 let the AI draw a far country for its mission, which came to nothing. The rows of 48 worlds do not: the built core of each step is to be compared with them. With all of this plan Romania has 3.4 treaties at turn 50 and 5 at turn 100, relations of 30 with its neighbours at turn 100 and 36 at turn 200. A Romania that never signs has 25 and 30, and trades nearly as much, 26 %. Of all neighbours 36 % have open borders at turn 100, 68 % at turn 200 and 87 % at turn 400; 20 % are friends at turn 400, as today.

## Implementation steps

Three pull requests, each with its checks green, a self-review and `/ali-review-pr-duo`; the owner merges.

### Step 43.1 — Trade with every country

- `trade.ts`: the borders between every two countries, found once for an ownership, since `budget` is asked for hundreds of times a turn; `tradePartners` over every country. `ai.ts`: missions to neighbours alone. The treasury card and the trade line of the country's tab.
- Done when the tests pass, a turn takes no longer than on `main` by more than a tenth, and the built core gives the row of trade with missions to neighbours alone within the noise.

### Step 43.2 — The treaty

- `treaties.ts`: who may sign, the chance, the player's offer, its withdrawal, the acceptance and the closing, the AI's signing and closing. `relations.ts`, `trade.ts`, `reputation.ts`, `ai.ts`, `turn.ts`, `save.ts`, `record.ts`, `tools/replay`.
- `packages/map-render`: a border kind `open` with a green in both themes. The country's tab, the report, the move dialog, in both languages.
- Done when the tests pass, 24 worlds give the last row within the noise, and the screens are checked on the web at a desktop size and at 320 px in both themes.

### Step 43.3 — The influence mode

- The button of the turn bar, the fills, the outlines and the legend. The renderer takes the fills it is given already; it learns to outline a set of regions.
- Done when the tests pass and the screens are checked as in step 43.2.

## Testing plan

- **Core:** trade at one, two and three borders, with a hostile country, with none on the way and with open borders; the chance at relations below 0, between and above 40, and by reputation; an offer agreed to, refused, withdrawn and dropped by a war or a lost border; the 8 turns after a refusal and a closing; an offer to the player accepted and lapsed; the points and their limit; the AI's closing; the price of a betrayal with the borders open, closed for 4 turns and for longer, and the AI's restraint by it; a save and a record round trip and the refusal of broken ones.
- **Renderer and client:** the kind of a border at peace, open and at war; each state of the button; each row of the report; the price in the move dialog; the five partners and the rest; the fills of the influence mode and the way back.
- **Smoke:** a treaty signed from the panel, and the map in the influence mode.

## Risks

- **The world grows calmer:** about 12 wars in turns 201 to 400 against 24 today. If a played game feels still, the first knob is the 2 % at which AI countries sign, then the 5 points of the treaty.
- **Trade more than doubles,** and with it a country earns about 15 % more by turn 100. The knob is the half that each border leaves.
- **Most of the map turns green in a long game:** two thirds of the borders by turn 200. If that is noise, only the player's could be bright.
- **A treaty pays the player little in coins,** 29 % of the earnings against 26 % without one. Its worth is the relations, and migration in step 5.
- **Green and red** look alike to some players: the two must differ in lightness too.
- **The simulation has no player who conquers,** so it does not tell what the price of a betrayal does to one.
