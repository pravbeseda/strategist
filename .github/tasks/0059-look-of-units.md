# 0059 — The look of military units

**Goal:** an army on the map is a unit: a flag, a soldier and a number in the colour of its side. Step 1 of plan 0058.

## Scope

**In:** the plates of the armies, the tower beside them, the arrows of the orders.

**Out:** every rule of the game, the core, the save and the record, so a game under way goes on; several armies in a region and the mark of a battle (step 2 of plan 0058); commanders and their stars (step 3); the green of an ally (step 4).

## Decisions

The first four are the owner's, 2026-12-31, chosen on pages of the real map.

- **The soldier** crouches forward with a submachine gun, 18 px high, and faces right; an enemy's is mirrored. It is the second figure of "Plastic soldiers" (openclipart.org/detail/220204, CC0), baked into one path on the 512 × 512 grid of the other icons. No icon of game-icons.net shows a soldier advancing, so the icon rule in `AGENTS.md` names this exception. The public domain asks for no credit in the settings; the README names the source.
- **The colour of a plate is the side,** not the country: the player's blue, an enemy's red, everyone else's grey. The player's army that has an order to march is light blue.
- **The round flag of the country** sits on the edge of the plate as a medal, at the soldier's end, on every army. The files are those of the scenario.
- **The fort is a tower with its level,** attached to the other edge. Rejected: all of it inside the plate; a wall around the defenders; small marks at the corners.
- **An arrow goes by where it leads:** red into a region to attack, blue into one of the player's own. The owner asked for red attacks and was unsure of green or blue for marches; green is kept for the land of an ally. Until now an arrow took a light shade of its country's colour.
- **Where the plate does not fit, a short one stands in for it:** the number alone in the colour of the side, after the tower if there is a fort, as large as the plate of today. Without it the overview would lose the numbers of a hundred regions, see the figures. Where that does not fit either, nothing shows, as today. A tower alone keeps the size of today's plate too.
- **What is not known stays as it was:** a sighting of an earlier turn keeps its tilde; a foreign region nobody has seen shows its tower alone or nothing; one known to be empty shows its flag and 0 without a soldier; an own empty region shows its tower or nothing.
- **The renderer stays free of rules and languages.** A marker carries its label, its side, its flag and its tower; the colours of the sides are the map theme's.

## Figures

Regions of 277 with room for a plate that reads `12 тыс.`, by the room the renderer reckons with, at three zooms in CSS pixels a kilometre.

| Plate               | Size, px | 0.5 | 0.85 | 1.35 |
| ------------------- | -------- | --- | ---- | ---- |
| Today               | 54 × 19  | 241 | 270  | 275  |
| Today, with a fort  | 86 × 19  | 157 | 246  | 270  |
| The new one         | 92 × 22  | 141 | 241  | 268  |
| The new one, a fort | 118 × 22 | 83  | 203  | 253  |

## Steps

One pull request: the renderer, the client and the icon rule.

## Testing plan

- **Map render (unit):** which of the two plates a region has room for, and none.
- **Client (component):** the side of the player's army, of one with an order, of an enemy's and of a neutral one, and its change with a war and a peace; the flag; the tower with an army, with an empty garrison and with an unseen one; the tilde; the kind of the arrows.
- **Smoke:** the regions whose plates show, in the overview and zoomed in, as today.

## Risks

- **Red and grey plates by the hundred** may be louder than the white ones of today. The owner looks at the whole map before the merge.
- **Colour-blind players** tell the sides by lightness, by the mirrored soldier and by the flag; the short plate has the lightness alone, and grey and red are close in it.
- **Some 250 flags at once** on a phone: one texture a country, and the map draws only when it changes. Ending a turn blocks the page for some 260 ms against 215 before, in a development build with software graphics.
