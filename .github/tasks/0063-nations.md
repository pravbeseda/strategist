# 0063 — Nations of the regions

**Goal:** the people of a region are of several nations again, and the longer a country holds a region, the larger the part of its own nation there.

## Scope

**In:** the nations of each region as a game begins, births and deaths, the nations in the people's tab of the region panel, the save.

**Out:** any effect of the nations on partisans, rebellions, attitudes, taxes or the AI, which go on by the favourite of plan 0041; migration (step 5 of plan 0040); a line in the turn report; a mode of the map.

## Decisions

The owner's, 2027-01-02:

- **A game begins with a mix.** For each neighbour region of another country, a region gets from 1 to 9 % of the nation of that country, by chance: three German neighbours give from 3 to 27 % of Germans. The rest are of the nation of its own country.
- **Births and deaths in place of bare growth.** The deaths take every nation alike, so the parts stay as they are. Every child is of the nation of the country that holds the region.
- **3 % of the people die in a year,** and 0.5 % more are born, so the population grows as before. Left: 1 %, close to real, where a captured region of 95 % others takes 171 turns to be half the holder's; 6 %, where it takes 39 and the mix is nearly gone by the middle of a game. At 3 % it takes 73 turns to a half and 257 to nine tenths.
- **Small fluctuations** of the births by chance.

What follows from it, decided here:

- **A sea crossing makes a neighbour,** as everywhere in the rules.
- **The state keeps parts of the whole, not people:** `GameState.nations`, for each region the part of each nation, 1 in all. Recruits, soldiers sent home, deserters and partisans then leave the parts as they are without a rule of their own.
- **The births of a region stray by up to 10 % of their mean** each turn, so its growth is from 0.15 to 0.85 % a year and never below 0. The card of the population names the mean.
- **The child's nation is that of the holder after the battles of the turn,** before a country that joins another hands its regions over.
- **The panel lists the three largest nations,** then the player's where it lives there and is not among them, then the others as one. A nation below 0.05 % is left out.
- **Earlier saves go on.** One without nations gets the mix of a new game by its own seed, from the first owners of the regions: nobody knows any more who held what for how long.

## Figures

On the map of today, 277 regions, 2,000 draws: 77 regions border on no other country and begin with one nation; the median region has 93 % of its own, the most mixed about 60 %. The most foreign neighbours are 7, so others are 63 % at most.

## Implementation steps

One pull request, tests first:

1. **Core.** `demography.ts` with the rates, the mix of a new game and the births and deaths of a turn; `Turn.growth`, by which the turn report tells the growth; the state, the save.
2. **Client.** The nations in the people's tab, the mean in the card of the population, both languages.

## Testing plan

- Core: the bounds of the mix and no other nation inland, the same seed the same mix; the parts after a turn at hand-made values, in a captured region too; the growth within its bounds and at its mean over many turns; recruits leave the parts as they are; a save round trip, a save without nations, one with parts that do not fit.
- Client: the list with the player's nation and the others, in both languages.

## Risks

- **The nations do nothing yet,** so a player may ask what they are for.
- **The past of a game begun on an earlier build** can no longer be played again for the statistics, as after any change of the rules.
