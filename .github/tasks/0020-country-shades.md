# 0020 — Country shades

## Goal

Keep two countries of one colour apart on the map when a war makes them neighbours: one of them is drawn in a darker shade of the colour they share.

The scenario has 51 countries in 8 colours, six or seven to a colour, and the pipeline keeps only the neighbours of the start apart (plan 0001). 38 of the 51 have a country of their colour one country away, so one conquest is enough for two of them to meet.

## Scope

**In:** a darker shade for a country that shares a land border with a country of its colour, in both themes, for every country but the player's.

**Out:** a change of the scenario's colours or of the palette; a shade for countries that face each other across a sea crossing; a legend; a shade the save remembers.

## Design decisions

- **The country keeps its colour, darker.** A country is still found by the colour it started with, and by its flag (plan 0017). Rejected: another colour of the palette for one of the two (the owner's choice: a country that changes colour is another country to the eye), a colouring in the pipeline that also keeps apart countries one country away (it takes 12 colours and holds only until the second conquest), a colour for each country (plan 0004).
- **The shades are 25 % and 45 % darker.** Each channel goes that share of the way to black: the second country of a colour by 25 %, a third that borders both by 45 %, a fourth by 65 %. The owner chose them on mock-ups of the real map, in both themes and for all eight colours. Rejected: 16 % (lost on a country of one or two regions), 30 % for the second, 40 %, 50 % and 55 % for the third, a lighter shade (the light blue meets the sea, and the arrows of plan 0004 are a light shade already), a richer one (its red comes close to the war border of plan 0019), 16 %, 24 % and 30 % for three (steps too small to tell apart).
- **The player's country never changes; then the one that started larger keeps the colour.** The countries of one colour that border each other take their shades in that order, each the lightest its neighbours have left. The order by the regions at the start never changes, so a shade changes only when a border does. Over 100 simulated games of 400 captures it gave 9.9 changes of shade a game and 42 regions repainted. Rejected: the larger country now (12.9 changes, 58 regions, and 3 swaps of shade a game with no border changed), the order of the names (183 regions repainted: an empire turns dark for a small neighbour).
- **The shades follow the map, and nothing is saved.** `countryColours` in the client works them out from the world, the owners, the land borders and the player each time the owners change, and `MapHost` fills the regions with them; the renderer still takes a fill for each region. A country gets its colour back once it borders no other of that colour. Rejected: a shade the save keeps for the rest of the game (a save version for a matter of drawing).
- **Only a land border counts.** `map-render` gives `landNeighbours`, the regions that share a border in the topology. The world's neighbours also hold the 16 sea crossings of plan 0013, across which no two fills touch. Rejected: the world's neighbours (a country would turn dark for a neighbour beyond the sea).

## Implementation steps

One pull request: checks green, self-review, `/ali-review-pr-duo`, then the owner merges. This plan is committed in it.

### Step 20.1 — Country shades

- Renderer: `landNeighbours`.
- Client: `countryColours`; `MapHost` fills the regions with its colours.
- Done when: the tests below pass, CI is green on every platform, and the owner has seen a country turn darker beside one of its colour and take its colour back, in both themes.

## Testing plan

- **Renderer (unit):** regions that share a border are each other's land neighbours; a region with no border to share has none.
- **Client (unit):** countries keep their colours while no two of a colour share a border; of two that do, the one that started smaller is a quarter darker, whatever they hold now; the player's country keeps its colour; three and four that all border each other take the four shades; a country whose neighbours of its colour are all darker keeps its colour.
- **Client (component):** `MapHost` fills a country that borders one of its colour with the darker shade, and the other one when that country is the player's; a country that faces one of its colour across a sea crossing only keeps its colour.
- **Smoke:** none added. The tests cannot see the canvas, and a shade is left to the owner's eye.

## Risks

- **A country changes shade in the middle of a game:** about ten times a game in the simulation. Accepted: the hue stays, and the flag names the country.
- **A fourth shade is close to the dark theme's sea:** at 65 % a blue or a violet has little contrast with it. Accepted: no simulated game needed a fourth shade, and a third came up in 4 % of them.
- **A fifth neighbour of one colour repeats the fourth shade:** five countries that all border each other cannot lie on a map, but the order of the shades can still reach a fifth. Accepted until a game shows one.
