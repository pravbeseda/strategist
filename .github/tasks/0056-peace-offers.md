# 0056 — Offers of peace

**Goal:** the turn report tells the player that an enemy offers peace, what it would give, and lets them accept it there.

## Why

A country agrees to peace after two calm turns, but the game told it only in the panel of a region of that country, once such a region was picked. In the owner's game as Romania peace was open in 202 of the 224 war-turns since turn 897, each war counted apart, and was not made: every war takes 0.25 of welfare a turn, welfare fell from 74 to 45, and the taxes from 1,104M coins a turn to 604M. The idea is issue #112.

## Scope

**In:** the line in the turn report, its button, what peace does to the welfare, both languages.

**Out:** the balance, when the AI agrees to peace and what it does at war; peace between other countries; the treasury card.

## Decisions

The answers are the owner's, 2026-12-29.

- **Told as peace opens, then once in 20 turns** (`PEACE_OFFER_PAUSE`) while the war goes on, the pause of the spies' warnings. Rejected: every turn, which nobody reads after a while, and once, which the game above would have missed just the same. The turn peace opened follows from `War.calmSince`, so the save stays as it is.
- **An offer, not a notice:** `offers peace` / `предлагает заключить мир`, as a neighbour offers open borders.
- **The report has the button,** with the question the region panel asks. One component serves both. Rejected: peace at once by a tap, and the words alone.
- **The gain is told as the change a turn:** `Welfare a turn: now −0.3, after peace 0`, to a tenth, as the tile of the welfare above it. The peace is with that country alone, its trade back: the other wars go on in the second number too. It is left out where the two are the same, as with the welfare at its least. Rejected: the welfare the shares would hold in the end, built first, since `now at 1` beside a welfare of 68 told of a level almost 500 turns away; the welfare in 100 turns and in 20; and a line in the treasury card.
- **A country that attacked in the same turn offers too.** Such an attack has always failed, since a region taken starts the calm again. Rejected: putting the offer off, which needs a field in the save, and starting the calm again on any attack, which makes wars longer.
- **Once peace is made** the line stays in the report without its button and its gain. Between two offers peace is made from the region panel, as before.

## Figures

The owner's game to turn 1029, replayed: 22 offers, 16 as peace opened and 6 again, never two in a turn. On 6 of them the country had attacked in that turn.

## Steps

One pull request: the core, the client, the smoke test.

## Testing plan

- **Core:** the turns on which a country at war offers peace, before the calm and after it, at the pause; none from the player's friends or in others' wars.
- **Client:** the line, the gain, its absence, the button and what is left once peace is made; the region panel as before.
- **Smoke:** a turn ended, the offer read and accepted in the report; the report fits a phone of 320 px with it.

## Risks

- **A war fought on purpose** gets a line every 20 turns. That is the price of not forgetting one.
