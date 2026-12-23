# 0023 — Turn report

## Goal

Let the player read the turn report at a glance: flags, marks and numbers in fixed places instead of sentences with a small second line under each battle.

## Scope

**In:** the layout of the report card: the deserters, the wars declared on the player, the battles grouped by region with a bar of forces, the news of the other countries; eight new icons; a colour for what goes the player's way; a card taller than the room over the bottom panels scrolls.

**Out:** new facts in the report (the enemy's survivors, the wars the player starts), a bar that weighs the defence, the game-over dialog.

## Design decisions

The owner chose each of these from mock-ups in the browser, three rounds of them.

- **The order follows whose news it is.** The deserters first, then the wars declared on the player, the battles, and last the other countries: their wars, their peace, the countries destroyed. Today the deserters come last, under everything.
- **The deserters take one centred line.** The word, a running man in a disk of the war colour, the number with a minus: `Deserters · −1 200`.
- **A war declared on the player is a row with no verb.** Crossed sabres in a disk filled with the war colour, the flag, the country's name in bold, and `war on you` / `война с вами` in the war colour at the right edge. A Russian verb would have to agree with the country's gender and number (`Иран`, `Нидерланды`); the two words do not. Rejected: a banner filled with the war colour, the two countries either side of the mark.
- **The battles of a region stand under one head.** The head is the mark of what the battles came to, the region's name, and the army's shield with the garrison the turn left the player there, the number the map shows: not the survivors of the last battle, as a detachment may march in or out after it and deserters leave. After a defeat it is 0. What they came to follows from whose the region was before the first battle and after the last:

  | Before       | After        | Outcome         | Mark             | Colour |
  | ------------ | ------------ | --------------- | ---------------- | ------ |
  | the enemy's  | the player's | captured        | flying flag      | good   |
  | the enemy's  | the enemy's  | attack repelled | fragmented sword | war    |
  | the player's | the player's | held            | stone tower      | good   |
  | the player's | the enemy's  | lost            | cracked shield   | war    |

  So a region lost and retaken within a turn is held, and one taken and lost again is an attack repelled.

- **Each battle is one thick bar.** Under the head, a line for each battle in the order fought: the player's flag, the bar, the enemy's flag. The bar has two parts as wide as the soldiers each side began with, the player's from the left in the good colour and the enemy's from the right in the war colour, each with its number inside. The winner's part is filled, the loser's pale. A part is never narrower than its number. Rejected: a thin bar with the numbers at its ends and the survivors shaded, a line of `ours → left` without the enemy's number, a table of three numbers (a region's name and three numbers do not fit 360 px: the names have words of 13 letters), a bar that counts a defender twice as the rules do (the owner chose soldiers as they are).
- **The other countries are chips with names.** A war is `flag name · sabres · flag name`, the declaring country first; a peace the same with a dove; a country destroyed is a skull, its flag in grey and its name struck through. The chips wrap, one or two to a line. Rejected: flags alone (the owner wants the names), centred rows.
- **The icons are from game-icons.net.** `crossed-sabres`, `dove`, `flying-flag`, `fragmented-sword`, `stone-tower`, `run` and `cracked-shield` by Lorc, `death-skull` by Sbed; the soldiers left use the army's shield the country bar has. The settings credit Lorc beside the authors they name today.
- **A colour for what goes the player's way.** `--good` and `--on-good` in both themes, beside `--war`. No outcome is told by colour alone: each has its own drawing, and the winner's part of a bar is filled.
- **Every row keeps its sentence, out of sight.** The card is a live region, so each row carries the sentence the report shows today for a screen reader, and the flags, marks and bars are hidden from it. A region's head tells the outcome and the garrison, a battle's line tells both sides and the survivors.
- **A region named in the report is a button that shows it on the map.** The head of a region's battles, the region of a rebellion and the chip of a region whose favourite changed: a tap closes the report, ends a move in the making, and highlights the region and centres the map on it, as `My country on the map` does for the country. A region already selected stays selected, and the next pick on the map, a move's target included, ends the highlight. Added at the owner's word after the first release of the report, which left it out.
- **A tall card scrolls.** The page itself does not scroll, so the report and the bottom panels stand in one column: the report takes the room they leave it and scrolls inside, and the next turn stays within reach. Rejected: a card down to the screen's bottom edge, as the country card goes (its last rows would lie under the bottom panels).

## Implementation steps

One pull request, at the owner's word: checks green, self-review, `/ali-review-pr-duo`, then the owner merges. This plan is committed in it.

### Step 23.1 — Icons and colours

- Client: the eight icons in `icons.ts`; `--good` and `--on-good` in `styles.css`.

### Step 23.2 — The report

- Client: `TurnReport` groups the player's battles by region and tells each group's outcome; the new template and styles; the strings `Deserters` / `Дезертиры` and `war on you` / `война с вами`, with the sentences of today kept for the screen reader, in `unseen.css` with the statistics; the column of the report and the bottom panels in `App`.

## Testing plan

- **Client (unit):** the parts come in the new order; the deserters' line; a war on the player shows the country's flag and name; two battles for a region stand under one head with the outcome of the last, for each of the four outcomes; the head tells the garrison the game holds, whatever the last battle left, and none after a defeat; a bar's parts are as wide as the two sides and the winner's is filled; each battle shows its enemy's flag; a war, a peace and a country destroyed are chips with names; both languages; every row has its sentence; the card closes and hides as before; the settings credit Lorc.
- **Smoke, web (Playwright):** the sentences the tests read today are still found; the attack on Saxony shows a bar with both numbers.

## Risks

- **The card is taller for a turn of many battles.** A head and a bar for each region is about a fifth more than the two lines of today. Accepted: it scrolls, and a region's battles now share a head.
- **A lopsided battle bends the bar.** 12 000 against 500 would leave no room for the smaller number, so the bar is no longer to scale there. Accepted: the numbers are exact, and the bar only has to show who was more.
- **The enemy of a battle is a flag without a name.** Accepted: the player is at war with it, the region is on the map beside the card, and a screen reader is told the name.
