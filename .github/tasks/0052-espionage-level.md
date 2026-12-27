# 0052 — The level of the spies

## Goal

A country builds up its spies as it builds up its culture and the training of its army. Today the coins spent on them count for one turn: whoever paid more for a border in it sees across it, and the next turn starts from nothing. From now on they feed a level that grows, wears and is thinned by conquest. The player then sees how likely a neighbour is to attack, which gives a peaceful country a reason to pay for spies: in the owner's game as Bulgaria (plan 0051) their share stood at 0 % for all 1338 turns of its last part.

## Scope

**In:** the level, its growth, what a region taken does to it, the comparison by borders; the treasury card, the attack dialog, the ranking, the save, the replay tool. Then the chance of an attack in the neighbour's panel, and a message once it gets serious.

**Out:** what spies do beyond looking (theft, sabotage, unrest), which the owner weighed and left out; the shares the AI gives its spies, whose rule stays that of plan 0021.

## Design decisions

- **A level that follows the spending (the owner's).** `CountryState.espionage` goes a twentieth of the way each turn (`ESPIONAGE_PACE`) to a point for each 10,000 coins (`SPY_PRICE`) spent on the spies that turn, with no upper bound. Less money slows its growth or lets it fall, and no money halves it in 14 turns. The coins are those of the whole country, not of a border.
- **Neighbours compare the level by their borders (the owner's).** Whoever has the higher level over the number of its borders sees the other's garrisons and the level of its army; equal ones show neither side anything. The borders count as they stand, so a region won or lost moves the comparison at once. Rejected: a level for each person, as with culture, by which small rich countries would see the large ones; the borders inside the level, where they would only tell after many turns.
- **A new region has no network (the owner's).** It thins the level by its share of the people, whoever held it, and a region lost leaves the level alone. So a capture costs twice, by the people and by the borders it adds, and a loss may even help.
- **Every country starts with none,** as with culture and training.
- **The level stays secret.** The statistics give the places alone, as before, now by the level.
- **The screen.** The treasury card tells the level, what a turn does to it, what the share holds in the end, and the borders with what falls to each. The attack dialog tells what the capture takes from it, under the culture.
- **Versions.** `SAVE_VERSION` is 29: a game begun before does not load. The record and the history keep their shape and their versions.

### The chance of an attack (the second pull request)

- **The panel of a neighbour the spies see tells the chance that it declares war on the player this turn,** the one its roll would be made against (the owner's).
- **The turn report tells when the chance the player knows of reaches 3 % a turn** (`WARNING_CHANCE`), about 45 % over 20 turns, and for each country once in 20 turns at most (`WARNING_PAUSE`; the owner: only a serious chance, and not often). A chance that stays high is told once. One that the spies see for the first time counts as reached, so the first turn of good spies may tell of several neighbours together.
- **The chance is the one the roll would have now.** `warRisks` gives what a country weighs, for the roll and for the player alike. The turn still to be played moves it: what the panel tells is within half a point of the roll in 93 to 98 % of the turns, and of the chances from 3 % on up to a tenth come to nothing, since the target got away.
- **What was told is saved.** `GameState.warned` keeps the turn each country was told of, for the pause. The save leaves it out while it is empty, so a game begun on version 29 still loads and the version stays. The report of its last turn can be opened again, unless that turn, played by the new rules, gives a warning.

Played by the script of the simulation below, 12 early games of 150 turns and 4 late ones of 200 from the owner's:

| Per 100 turns                      | Early, 5 % on spies | Early, 15 % | Late, 5 % | Late, 15 % |
| ---------------------------------- | ------------------- | ----------- | --------- | ---------- |
| Warnings                           | 0.8                 | 3.4         | 1.1       | 1.1        |
| Wars on the player                 | 1.3                 | 2.3         | 2.4       | 3.2        |
| Wars told of, up to 40 turns ahead | 6 of 23             | 16 of 36    | 3 of 19   | 6 of 26    |

Most wars come from a lower chance, which the panel shows and the report does not. A third to two thirds of the warnings are followed by a war within 40 turns. A lower threshold would tell of more wars, more often.

## Simulation

Scripts on copies of the core, not in the repository. Bulgaria, Czechoslovakia, Austria and Hungary, 8 seeds each, 150 turns, played by a script that mans its borders, makes peace as soon as it may, attacks nobody and spends 5 % on spies. Differences are paired by seed, ± one standard error.

|                                                         | Before | Built | Difference |
| ------------------------------------------------------- | ------ | ----- | ---------- |
| Changes of who sees whom, a pair of sides per 100 turns | 7.6    | 2.4   | −5.2 ± 0.3 |
| The side that sees is the larger, turn 150              | 72 %   | 71 %  | −1 ± 3     |
| Countries left                                          | 33.1   | 33.9  | +0.8 ± 0.6 |
| Wars                                                    | 74.3   | 71.4  | −2.9 ± 2.4 |
| Attacks by the AI                                       | 573    | 509   | −64 ± 30   |
| Regions of the player                                   | 9.5    | 8.2   | −1.4 ± 1.5 |

The world stays as it was, with a calmer picture of who sees whom. The median level is 42 at turn 25 and 93 at turn 150, where a tenth of the countries stand below 25 and a tenth above 400.

## Implementation steps

Each step is one pull request: checks green, self-review, `/ali-review-pr-duo`, then the owner merges.

1. **The level.** `espionage.ts`: the level, `withEspionage`, `captureEspionage`, `outspied`. `mixing.ts`: what a region brings, apart from what its holder has. `turn.ts`, `ai.ts`, `ranking.ts`, `save.ts`; the card, the dialog, both languages; the replay tool. It also corrects the figures of plan 0051, whose script never manned a border.
2. **The chance of an attack.** `ai.ts`: `warRisks` out of `aiDeclarations`. `warnings.ts`: `knownWarChance`, `warWarnings` and the pause. `turn.ts`, `save.ts`; the line of the panel, the message in the turn report, both languages; the replay tool.

## Testing plan

- **Core:** the level a spending holds, the pace, the wear; a region that thins it, and one lost that does not; the comparison by borders, which follows them at once, and equal ones; no level where the army leaves nothing; the sightings; the save's bounds; the ranking.
- **Core, the warnings:** the chance known only of a neighbour the spies see and not at war; a warning as the chance reaches the threshold, none while it stays, the pause; the save with and without what was told.
- **Client:** the note of the card, the dialog's line, the line of the panel, the message of the report, both languages.
- **Smoke:** the share for spies raised, the turn ended, a neighbour's garrison seen, the level risen and the chance of an attack told.

## Risks

- **A look costs patience.** A country that pays for spies only when a war is near sees nothing in time: the level takes 14 turns to go half the way.
- **The card's note is the longest of its lines.** It has to fit a phone 320 px wide.
