# 0055 — What the turn changed

**Goal:** the turn report tells what the turn did to the country, in numbers and by cause, and its events read without knowing the game.

## Why

The report tells events alone, and nothing on a turn without any: 388 of the 1,029 turns of the owner's game as Romania. On 2026-12-29 the owner asked for the change of the treasury, of the people (growth, regions won and lost), of the army (recruited, come over to us, killed, deserted) and of the levels, compact enough to leave room for the events. They also found the chip of a changed favourite, `temple Upper Austria · flag Austria`, "completely unclear to a newcomer": it does not say that the region liked us best until then.

## Scope

**In:** the changes by cause, the tiles, the events in groups, the hearts, the report after every turn, both languages.

**Out:** the changes of earlier turns, which the statistics chart; the levels of espionage and reputation; new events.

## Decisions

The owner chose the look from live pages on the data of that game, in four rounds.

### The numbers

- **Six tiles in two rows.** The treasury, the people and the army, each with its change and what it came to; under them the welfare, the culture and the army's training, each with its level and its change. Rejected: rows with every cause in sight, losses and gains as bars, one table of causes and events, the changes under the numbers of the country bar.
- **A tap on one of the first three opens its causes under them,** one tile at a time, and a cause of nothing is left out:

  | Tile     | Causes                                                                                                                |
  | -------- | --------------------------------------------------------------------------------------------------------------------- |
  | Treasury | the income and its change from the turn before; what the budget left the treasury or took from it; recruits; forts    |
  | People   | growth; regions won; regions lost; into the army, or risen for us, or back from the army; into a rebellion against us |
  | Army     | recruited; came over to us; killed; went over to rebels; deserted; disbanded                                          |

- **The open tile stays open from turn to turn (the owner's),** also after a restart: `Preferences` keeps it, as it keeps the theme.
- **The causes add up to the change.** They run from the state the player ended the turn in to the one it left, so a region given back between two turns is in neither. The turn does not say where its deserters went home, so those of a region just won count among its people.
- **The report opens after every turn (the owner's),** so its button is disabled only before the first. Rejected: staying as the player left it, and opening on events alone. This revises plan 0035.

### The events

- **Groups under headings.** The heading tells the outcome once, with its icon; a row is a region. First what needs no heading (the treasury run out, wars, warnings, treaties), then what changed on the map, then the fights that changed nothing, then what may change next, then the hearts, then the other countries' chips as today.

  | Heading                    | По-русски                   |
  | -------------------------- | --------------------------- |
  | Lost                       | Потеряли                    |
  | Captured                   | Захватили                   |
  | Rose and joined us         | Восстали и перешли к нам    |
  | Partisans won back for us  | Партизаны вернули нам       |
  | Rose, but given back to us | Восстали, но нам их вернули |
  | Rose for us, given back    | Восстали за нас, мы вернули |
  | Attack beaten off          | Отбили атаку                |
  | Rebellion put down         | Подавили восстание          |
  | Our attack failed          | Наша атака не удалась       |
  | Rebellion for us put down  | Восстание за нас подавлено  |
  | Rebellion broken off       | Восстание прервано          |
  | Rose to leave us           | Восстали, хотят уйти от нас |
  | Rose to join us            | Восстали, хотят к нам       |

- **A warning tells the chance that a country declares war,** in the report and in the region panel alike. Both said `may attack` until now, but a country that declares war as a turn ends attacks in a later one.
- **We are on the left of a row, the other country on the right,** each flag in its corner. Beside the right one stands our garrison if we hold the region after a fight, else the country's name.
- **A tap opens the row:** the bar of each fight at full width, the training of both armies under its ends (`rebels` where there is none), the soldiers who went over, `Show on the map`, and for a region that has joined us the button that gives it back. This revises plan 0023, whose rows showed all of it at once and led to the map on a tap.
- **A changed favourite is a row with a heart and no heading.** It stands beside the flag on the left, before the region: in the middle of the row, `Upper Austria (broken heart) Austria` reads as if the region had fallen out with Austria. A whole heart in the good colour when the region now likes us best, a broken one in the war colour when it did until this turn, a whole muted one between two other countries. The other country is the one that liked best before, or does now. The open row says it in words, with what follows: `They like Austria best now, us before`, `They will not rise for us`. That a region may rise is said only where `mayRebel` agrees.
- **No heart where the region rose in the same turn for the country it likes best now:** the rebellion tells it. A fight does not tell whom the people like, so it leaves the heart.
- **The broken heart is `broken-heart` by Lorc;** the whole one is `ICONS.influence`, the button of the influence map. The temple stays the icon of culture.
- **Nothing is cut by a scrollbar.** The list keeps a place for a thin one, and its columns may shrink.

## Steps

A pull request each. The events come first: over today's rows the tiles would push the battles out of sight.

1. **The events.** `TurnReport` with the groups, the rows that open and the hearts; `Report.shifts` already holds `previous`; the icon; the strings. The bars keep their sentences for a screen reader; the headings and the rows are words already.
2. **The numbers.** `turnChanges(played, turn)` in the core, a pure function beside `endTurn`; `reportOf` adds it and always gives a report; the income of the last two turns comes from the history, and what the history lacks is left out; the tiles in a component of their own, `ReportNumbers`, under them `No events` after a turn without any; the tile in `Preferences`.

## Testing plan

- **Core:** for each cause a turn that has it, a region lost and won back within a turn, one that rebels give back; on a game of many turns the causes add up to the change on every turn.
- **Client:** each heading; a row closed and open; the training of two armies and of rebels; the three hearts, and none beside a rebellion of the same region; the button that gives a region back; the tiles, their causes, the tile that stays open; a report after a quiet turn and none before the first.
- **Smoke:** the report of an attack, opened; the tile open over two turns; no row wider than the list at 320 and 360 px with the scrollbar in sight. One helper ends a turn and closes the report, for the tests that go on to the map.

## Figures

The breakdown replayed over the 1,029 turns: the causes missed the change of the army by 0, of the people and of the coins by less than 0.000001. Heights in the built client in Russian at 360 px, of the 587 px a 720 px screen leaves, the rows and the tiles closed: 210 on a quiet turn and 504 on the fullest of the five sampled; an open tile adds 50 to 90. An invented turn with every kind of event takes about 1,000 and scrolls.

## Risks

- **A card over the map every turn,** also when nothing happened. It is the owner's choice; the other two ways are above.
- **The outcome of a fight is in sight, its numbers a tap away.** The garrison stays in the row.
