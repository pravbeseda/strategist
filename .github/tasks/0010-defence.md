# 0010 — Defence

## Goal

Make defence cheaper than attack: a defender is worth two attackers, so a small country that holds its front reaches the peace of plan 0009, while a country that masses its army still takes regions. The turn report shows both sides of every battle and how many of the player's soldiers survived it.

This plan opens the way to the first test release, which aims at a game that is minimally playable rather than balanced: every system to come will shift the balance again. The release follows in four more plans: the AI declaring wars (0011), hidden foreign garrisons, known from battles (0012), a goal and an end of the game (0013), and the release itself, with the web deployment, a How to play screen and an export of a game's record for analysis (0014).

## Scope

**In:** the defender's factor in battles, the AI's attacks counting it, the survivors of each battle in the core and in the turn report.

**Out:** showing the factor to the player, fortifications and terrain, the AI sending more than half a garrison or declaring wars (plan 0011), hidden garrisons (plan 0012), a balance test on the real map, chance in battle.

## Design decisions

- **A defender is worth two attackers.** With `DEFENCE_FACTOR = 2`, attackers capture a region when they outnumber twice its defenders, and the attackers less twice the defenders stay as its garrison. Otherwise all the attackers fall, and the defenders lose half as many soldiers as attacked, rounded down, so an odd attacker wounds no one. Exactly twice the defenders leave the region empty with its owner, as a tie did. Plan 0005 is superseded where a battle is plain subtraction; plan 0005 stays as written. Fortifications and terrain join later as further factors on the defender's side; an integer factor keeps every count whole. Rejected: entrenchment, a bonus only for the soldiers who stood in the region as the turn began (arrivals tracked inside the queue, and an outcome harder to foresee), cheaper upkeep for an army at home (a large neighbour's army still rolls over the small one).
- **Two, from a simulation.** Czechoslovakia attacks Saxony, Central Hungary or Lower Austria with half of a border garrison, Western Slovakia's against Hungary and Bohemia's otherwise, and then defends naively: each turn it recruits all it can in its regions on that front, the most populous first, and moves nothing. The last column is apart from the wars: the battle of the capture smoke test, half of Bohemia's garrison (13,251) against Upper Austria (6,270).

  | Factor | Germany         | Hungary                         | Austria                          | Bohemia's half against Upper Austria |
  | ------ | --------------- | ------------------------------- | -------------------------------- | ------------------------------------ |
  | 1      | falls in turn 8 | loses 1 region, peace in turn 6 | loses 2 regions, peace in turn 8 | captures, 6,981 left                 |
  | 1.5    | falls in turn 8 | peace in turn 4                 | peace in turn 4                  | captures, 3,846 left                 |
  | 2      | peace in turn 4 | peace in turn 4                 | peace in turn 4                  | captures, 711 left                   |
  | 3      | peace in turn 4 | peace in turn 4                 | peace in turn 4                  | repelled                             |

  Whatever the factor, Germany recruiting in Bavaria for one turn takes Bohemia (122,435 against 26,501), and Poland takes four regions from the naive defence: half of Silesia (23,312) beats Czech Silesia (5,730) in the first turn, which a player recruiting there holds. Rejected: 1.5 (Germany still takes the whole country), 3 (the player's first attacks fail, and the AI of plan 0011 would seldom find a target).

- **The AI counts the factor.** A region of a country at war next to the player still sends half its garrison, rounded up, now at the weakest neighbouring region of the player's that this half outnumbers twice over, and otherwise stays. Rejected: sending as many as a capture needs (a change of the AI's tactics, for plan 0011 and the analysis of played games).
- **The core counts the survivors.** `Battle` gains `attackersLeft` and `defendersLeft`, the soldiers of each side after the battle, so the client no longer repeats the battle rule, as the turn report did by subtracting the defenders from the attackers, and never learns the factor. The battles are not saved, so the save stays at version 10.
- **The player does not see the factor.** The attack dialog keeps `Defenders: 6,270`, and the player learns what defence is worth from the reports. Rejected: `Defenders: 6,270 × 2` and `To capture: more than 12,540` (the owner chose not to show the factor), a forecast under the slider (it misleads at war, where recruits and reinforcements arrive during the turn, and plan 0012 hides the garrison).
- **The report shows both sides.** Each battle keeps its headline, a capture's without its count — `Saxony captured` / `Регион Саксония захвачен` — and gains a muted line under it with the player's side first: `Ours: 13,251 · enemy: 6,270 · survived: 711` / `Наши: 13 251 · противник: 6 270 · уцелело: 711`. The counts follow labels and colons, so that the Russian words need no plural form. A repelled attack and a lost region show `survived: 0`. The line is the player's only look at an enemy garrison as a battle began, which plan 0012 turns into intelligence.

## Implementation steps

One pull request: checks green, self-review, `/ali-review-pr-duo`, then the owner merges. This plan is committed in it.

### Step 10.1 — The defender's factor

- Core: `DEFENCE_FACTOR` and the battle rule in `endTurn`; `Battle.attackersLeft` and `Battle.defendersLeft`; the AI's attacks counting the factor.
- Client: the report's headlines and the line of both sides under each.
- Done when: the tests below pass, CI is green on every platform, and the owner has fought a war on the web and on a 320 px screen and read its reports.

## Testing plan

- **Core (unit):** attackers above twice the defenders capture the region and keep the attackers less twice the defenders there; exactly twice leave it empty with its owner; fewer all fall and take half as many, rounded down, from the defenders; `attackersLeft` and `defendersLeft` match the garrisons after each battle; a country at war attacks with half a garrison only a region of the player's that the half outnumbers twice over, the weakest of them, and otherwise stays.
- **Client (component):** each battle in the report shows its headline and the line with the player's side first and the player's survivors, after an attack and after a defence, won and lost, in both languages.
- **Smoke, web (Playwright):** the capture test leaves 711 soldiers in Upper Austria, half of Bohemia's garrison less twice its defenders; the war test reads the line of both sides under `Attack on Saxony repelled`, sees no report after the quiet second turn, when half of Bavaria (21,314) falls short of twice the 13,250 Bohemia has left, and reads `Bohemia lost to Germany` after the third.

## Risks

- **A repelled attack that looks like a bug:** the player sees the defenders but not the rule, so the first attack repelled by fewer soldiers than attacked may surprise. The report shows the numbers of both sides; whether How to play names the rule is for plan 0014.
- **A quieter AI:** the AI attacks only at more than twice the odds, so the player's wars calm sooner. Accepted: plan 0011 brings the AI's initiative.
- **Slower conquest:** half a garrison seldom takes a region any more, so the player recruits before striking. Accepted: defence is meant to cost less than attack.
