import { homeward, nearestHome } from './abroad.ts';
import type { Armies } from './abroad.ts';
import {
  aiDeclarations,
  aiFortify,
  aiGivesBack,
  aiMissions,
  aiOrders,
  aiPeace,
  aiRecruits,
  aiShares,
  aiWelfare,
} from './ai.ts';
import type { Declaration, PeaceRoll, WarRoll } from './ai.ts';
import { soldiersFor } from './army.ts';
import { budget, welfarePart } from './budget.ts';
import type { Budget } from './budget.ts';
import { coolTowards, favouriteShifts, spreadCulture, withCulture } from './culture.ts';
import type { FavouriteShift } from './culture.ts';
import { spiedRegions, withEspionage } from './espionage.ts';
import {
  countriesAtWar,
  countryTotals,
  mustered,
  sidesOf,
  TURNS_PER_YEAR,
  withForts,
} from './game.ts';
import type { CountryState, GameState, Order, Shares, Sighting, War } from './game.ts';
import type { CountryId, RegionId, World } from './model.ts';
import { standingMissions } from './missions.ts';
import { PARTISAN_STRENGTH, PARTISAN_TURNS, uprising } from './partisans.ts';
import { Dice, shuffle } from './random.ts';
import { rebellions, rebelsOf } from './rebellions.ts';
import type { Rebellion } from './rebellions.ts';
import { relationsAfter } from './relations.ts';
import { withReputations } from './reputation.ts';
import { unshared, withinBudget, withShare } from './shares.ts';
import { withArmiesHome } from './sightings.ts';
import { attackerStrength, defenderStrength, soldiersWorth } from './strength.ts';
import { levelsSpied, trainingOf, withTraining, withTrainingSeen } from './training.ts';
import { treatiesAfter } from './treaties.ts';
import type { TreatyEvents } from './treaties.ts';
import { warWarnings, withWarnings } from './warnings.ts';
import type { Warning } from './warnings.ts';
import { withWelfare } from './welfare.ts';

// shortcut: one rate for all; once the growth formula exists, rates are computed per country from
// the first turn.
export const ANNUAL_GROWTH = 0.005;

const TURN_GROWTH = (1 + ANNUAL_GROWTH) ** (1 / TURNS_PER_YEAR);

/** The people a turn adds to a population. */
export function growthPerTurn(population: number): number {
  return population * (TURN_GROWTH - 1);
}

/** A fight for `region` between the detachment of `attacker` and the garrison of `defender`. */
export interface Battle {
  readonly region: RegionId;
  readonly attacker: CountryId;
  readonly defender: CountryId;
  /** The soldiers of each side as the battle began. */
  readonly attackers: number;
  readonly defenders: number;
  /** The soldiers of each side after the battle: the winner's only, or none after a tie. */
  readonly attackersLeft: number;
  readonly defendersLeft: number;
  /** Whether the attacker took the region. */
  readonly captured: boolean;
  /** The fort level of the region as the battle began, 0 without a fort. */
  readonly fort: number;
  /** The strength of each side's soldiers, by `attackerStrength` and `defenderStrength`. */
  readonly attackerStrength: number;
  readonly defenderStrength: number;
  /** The level each side's army was trained to; none for partisans and rebels. */
  readonly attackerTraining: number;
  readonly defenderTraining: number;
}

/**
 * The battle that ends the rebellion of `region`: the militia of its people and the part of the
 * garrison that went over, the attackers, against the rest of the garrison.
 */
export interface RebelBattle extends Battle {
  /** The soldiers of the garrison that went over, among the attackers. */
  readonly wentOver: number;
  /** Whether the attacker, having won the region, gave it back to the defender. */
  readonly returned: boolean;
}

/** A turn played: the state it ended in and the battles fought, in the order they were fought. */
export interface Turn extends TreatyEvents {
  readonly state: GameState;
  /**
   * The budget the player's country was paid by, its shares as the turn left them, and its upkeep
   * without what deserters were owed.
   */
  readonly paid: Budget | undefined;
  readonly battles: readonly Battle[];
  /**
   * The risings that followed the battles, in the order of the map: each a battle of the region's
   * partisans, at `PARTISAN_STRENGTH`, for its favourite.
   */
  readonly risings: readonly Battle[];
  /** The battles of the regions up in rebellion as the turn began, in the order of the map. */
  readonly rebelBattles: readonly RebelBattle[];
  /** The regions whose favourite the turn changed, in the order of the map. */
  readonly shifts: readonly FavouriteShift[];
  /** The regions that rebelled as the turn ended, to fight as the next does, in the order rolled. */
  readonly rebellions: readonly Rebellion[];
  /** The declarations of war at the end of the turn, in the order `aiDeclarations` rolls for them. */
  readonly declarations: readonly Declaration[];
  /** The roll of each pair that weighed a declaration, in the order rolled. */
  readonly warRolls: readonly WarRoll[];
  /** What the player's spies warn of as the next turn begins, in the order of the ids. */
  readonly warnings: readonly Warning[];
  /** The wars between two countries the AI plays that ended in peace at the end of the turn. */
  readonly peace: readonly War['sides'][];
  /** The roll of each war that weighed peace, in the order rolled. */
  readonly peaceRolls: readonly PeaceRoll[];
  /** The countries other than the player's that lost their last region, in the order of ids. */
  readonly destroyed: readonly CountryId[];
  /** The player's soldiers who deserted unpaid at the end of the turn. */
  readonly deserters: number;
}

interface CountryOrder extends Order {
  readonly country: CountryId;
}

/**
 * Plays the turn and moves the game one turn on. The player's queue and those the AI plans for
 * every other country at war, in the order of their ids, run slice by slice: the first order of
 * each, in an order the seed decides, then the second, and so on. An order is skipped once its
 * region has changed hands during the turn, even when won back, and takes what is left of the
 * garrison when fewer soldiers stand there than it was given. It goes to its target as it stands by
 * then: into a region of its own country it joins the garrison; into another it fights, the
 * garrison at its `defenderStrength` as the region then stands and the detachment at its
 * `attackerStrength`, by the reputations the turn began with and the training the recruits of the
 * turn leave its country's army: a detachment above what the garrison
 * is worth, as `soldiersWorth` gives it, captures the region with what is left over once it has
 * lost that, rounded up, and a smaller one falls, taking the defenders it is worth, rounded down. A
 * region taken from its garrison loses its fort, and one taken empty hands it to its taker whole. A
 * region taken starts the turns `uprising` counts anew. An order into another country's region is
 * skipped unless the two are at war by then, save the player's into a region still held by whoever
 * held it as the turn began, which starts a war. A war's calm begins with the next turn, and begins
 * anew whenever a side the AI plays takes a region of the other; a country that loses its last
 * region is destroyed, and a war with a country holding none ends. An army abroad that no war keeps
 * there goes `homeward`, before the budgets of the turn and again once its wars have ended. Once the queues have run, the
 * partisans `uprising` raises in each region from the map as the battles left it leave its people
 * and fight its garrison by the same rule, at `PARTISAN_STRENGTH`, taking the region for the
 * country they fight for; a rising starts no war, moves no relations, costs no reputation and
 * leaves every war's calm as it was. So do the rebels of each region up in rebellion that no one
 * has taken during the turn: the militia `rebelsOf` gives, which leaves its people, and a part of
 * the garrison, any from none to all of it by a roll, against the rest of the garrison. A region
 * they win joins their country, or, when `aiGivesBack` decides so for a country the AI plays, stays
 * with its holder, the rebels left its garrison, and its people `coolTowards` that country; one
 * that joins the player waits in `joined` for `giveBack`. Each battle, each rising and each
 * rebellion gives both its sides a sighting of its region's garrison as the battle left it, the
 * last battle for a region deciding; a region taken in any loses the sightings of every other
 * country, a country keeps none of a region it holds, and a country destroyed keeps none, save the
 * player. Before the queues run, the forts the player ordered and those `aiFortify` plans for every
 * other country from the state as the turn began rise a level, paid for; then the soldiers the
 * player disbands go home, and the recruits of the player and of every other country, which
 * `aiRecruits` plans from the state those forts leave, join their garrisons, so they defend but
 * march from the next turn. Once the risings are over,
 * every country adds to its treasury the income `budget` gives for the regions it holds, by the
 * wars as the battles left them, by the relations, the reputation and the welfare the turn began
 * with, and by its shares: those the player set, or those `aiShares` plans from the state as the
 * turn began. Where a treasury cannot pay for shares of more than the budget, the country goes on
 * with what `withinBudget` leaves of them. A treasury this leaves below 0 is cleared by the
 * soldiers it cannot pay, who desert to the people of their regions before the people grow. Then
 * the culture and the welfare the turn began with move the attitudes as `spreadCulture` gives, and
 * `Turn.shifts` lists the regions whose favourite they changed; own land this turn goes by the
 * attitudes it began with. `withWelfare` gives the welfare the regions taken, what was spent on it
 * and the wars fought leave each country, and `withCulture` the culture the regions taken and what
 * was spent on it leave, by the people the deserters leave, `withTraining` the level of their
 * armies, by the soldiers they leave, and `withEspionage` that of their spies, by the people in the
 * regions taken. Then the spies report: each country gets a sighting of the garrison of each of its
 * border regions whose holder is `outspied`, dated by the turn that begins. `seenTraining` goes
 * with both: a battle shows each side the other's level, as it was in it, a rising or a rebellion
 * that of the garrison alone, and the spies that of every country a garrison of which they see.
 * Last, from the state the turn ended in, the countries `aiDeclarations` picks declare war, by the
 * relations the turn began with and the peace up to its end, calm from the next turn, and then the
 * wars `aiPeace` picks end; `relationsAfter` gives the relations all of this leaves, and
 * `withReputations` every country's reputation. From the state this gives, `rebellions` picks the
 * regions that rebel, to be fought for as the next turn ends. A mission is paid for from the income
 * and adds to the relations unless a war or the loss of a border has ended it, and the very last
 * rolls are those by which `aiMissions` sends and recalls missions for the turn that begins, then
 * those by which `aiWelfare` sets the share every other country spends on welfare in it, its other
 * shares making room as `withShare` gives, in the order of the map, and then those of
 * `treatiesAfter`, by which borders open and close. From the state all of this gives, `warWarnings`
 * tells the player of the wars their spies see coming.
 */
export function endTurn(state: GameState, world: World): Turn {
  const dice = new Dice(state.seed);
  const player = state.country;
  const fighters = countriesAtWar(state).filter((country) => country !== player);
  const queues = [
    state.orders.map((order) => ({ ...order, country: player })),
    ...fighters.map((country) =>
      aiOrders(state, world, country, dice).map((order) => ({ ...order, country })),
    ),
  ];
  const fortified = withForts(state, [
    ...state.fortifying,
    ...[...world.countries.keys()].flatMap((country) =>
      country === player ? [] : (aiFortify(state, world, country) ?? []),
    ),
  ]);
  const recruiters = [...world.countries.keys()].filter((country) => country !== player);
  const recruits = recruiters.reduce(
    (all, country) => ({ ...all, ...aiRecruits(fortified, world, country, dice) }),
    state.recruits,
  );
  const recruited = mustered(fortified, recruits);
  const army = { ...recruited.army };
  const forts = new Map(Object.entries(recruited.forts));
  const ownership = { ...state.ownership };
  const taken = new Map(Object.entries(state.taken));
  const wars = new Map<string, War>(state.wars.map((war) => [war.sides.join(), war]));
  const battles: Battle[] = [];
  // Whoever took or retook a region this turn did not start it there, so it sends no more orders.
  const changedHands = new Set<RegionId>();

  const run = ({ country, from, to, size: ordered }: CountryOrder) => {
    const holder = ownership[to];
    if (changedHands.has(from) || holder === undefined) return;
    // The player may start a war, but only with the country the order was given against.
    const declares = country === player && holder === state.ownership[to];
    if (holder !== country && !declares && !wars.has(sidesOf(country, holder).join())) return;
    const size = Math.min(ordered, army[from] ?? 0);
    if (size < 1) return;
    army[from] = (army[from] ?? 0) - size;
    const garrison = army[to] ?? 0;
    if (holder === country) {
      army[to] = garrison + size;
      return;
    }
    const fort = forts.get(to) ?? 0;
    const region = { ...recruited, forts: { [to]: fort }, ownership };
    const defending = defenderStrength(region, to).total;
    const attacking = attackerStrength(recruited, country);
    const { captured, attackersLeft, defendersLeft } = fight(size, attacking, garrison, defending);
    army[to] = attackersLeft + defendersLeft;
    if (captured) {
      ownership[to] = country;
      changedHands.add(to);
      if (garrison > 0) forts.delete(to);
      taken.set(to, state.turn);
    }
    battles.push({
      region: to,
      attacker: country,
      defender: holder,
      attackers: size,
      defenders: garrison,
      attackersLeft,
      defendersLeft,
      captured,
      fort,
      attackerStrength: attacking,
      defenderStrength: defending,
      attackerTraining: trainingOf(recruited, country),
      defenderTraining: trainingOf(recruited, holder),
    });
    const sides = sidesOf(country, holder);
    if (!wars.has(sides.join()) || (captured && country !== player)) {
      wars.set(sides.join(), { sides, calmSince: state.turn + 1 });
    }
  };

  const slices = Math.max(0, ...queues.map((queue) => queue.length));
  for (let place = 0; place < slices; place++) {
    const slice = shuffle(
      queues.flatMap((queue) => queue.slice(place, place + 1)),
      dice,
    );
    slice.forEach(run);
  }

  /**
   * The battle of the people of `region` up in arms for `attacker` against the `defenders` of its
   * garrison that stand by `defender`, by the rule of any other; it leaves the winners there.
   */
  const rise = (
    region: RegionId,
    [attacker, attackers]: readonly [CountryId, number],
    [defender, defenders]: readonly [CountryId, number],
  ): Battle => {
    const fort = forts.get(region) ?? 0;
    const held = { ...recruited, forts: { [region]: fort }, ownership };
    const defending = defenderStrength(held, region).total;
    const result = fight(attackers, PARTISAN_STRENGTH, defenders, defending);
    if (result.captured && (army[region] ?? 0) > 0) forts.delete(region);
    army[region] = result.attackersLeft + result.defendersLeft;
    return {
      region,
      attacker,
      defender,
      attackers,
      defenders,
      ...result,
      fort,
      attackerStrength: PARTISAN_STRENGTH,
      defenderStrength: defending,
      attackerTraining: 0,
      defenderTraining: trainingOf(recruited, defender),
    };
  };

  const population = { ...recruited.population };
  const risings: Battle[] = [];
  const rebelBattles: RebelBattle[] = [];
  const joined: Record<RegionId, CountryId> = {};
  // The risings and the rebellions are as one: each reads the map as the battles left it, which none
  // before it changes but in its own region, so the order of the map decides nothing but the rolls.
  const afterBattles = {
    turn: state.turn,
    taken: Object.fromEntries(taken),
    rebelling: Object.fromEntries(
      Object.entries(state.rebelling).filter(([region]) => !changedHands.has(region)),
    ),
    ownership: { ...ownership },
    attitudes: state.attitudes,
  };
  for (const region of world.regions.keys()) {
    const holder = ownership[region];
    if (holder === undefined) continue;
    const garrison = army[region] ?? 0;
    const rising = uprising({ ...afterBattles, population }, region);
    if (rising) {
      const { country, partisans } = rising;
      const battle = rise(region, [country, partisans], [holder, garrison]);
      population[region] = (population[region] ?? 0) - partisans;
      if (battle.captured) {
        ownership[region] = country;
        taken.delete(region);
      }
      risings.push(battle);
      continue;
    }
    const rebels = rebelsOf({ ...afterBattles, population }, region);
    if (!rebels) continue;
    const { country, militia } = rebels;
    const wentOver = Math.round(garrison * dice.roll());
    const battle = rise(region, [country, militia + wentOver], [holder, garrison - wentOver]);
    population[region] = (population[region] ?? 0) - militia;
    const returned =
      battle.captured &&
      country !== player &&
      aiGivesBack({ ...state, wars: [...wars.values()] }, country, holder, dice);
    if (battle.captured && !returned) {
      ownership[region] = country;
      if (country === player) joined[region] = holder;
    }
    rebelBattles.push({ ...battle, wentOver, returned });
  }

  const warsFought = [...wars.values()];
  const armies = homeward({ abroad: state.abroad, army, ownership, wars: warsFought }, world);

  const sightings = new Map<CountryId, Map<RegionId, Sighting>>(
    Object.entries(state.intel).map(([country, seen]) => [country, new Map(Object.entries(seen))]),
  );
  const seenBy = (country: CountryId): Map<RegionId, Sighting> => {
    const seen = sightings.get(country) ?? new Map<RegionId, Sighting>();
    sightings.set(country, seen);
    return seen;
  };
  for (const { region, attacker, defender, attackersLeft, defendersLeft, captured } of [
    ...battles,
    ...risings,
    ...rebelBattles,
  ]) {
    // The garrison a captured region held was another country's, so only its battle tells of it.
    if (captured) for (const seen of sightings.values()) seen.delete(region);
    for (const side of [attacker, defender]) {
      seenBy(side).set(region, { turn: state.turn, soldiers: attackersLeft + defendersLeft });
    }
  }

  const holders = new Set(Object.values(ownership));
  const destroyed = [...new Set(Object.values(state.ownership))]
    .filter((country) => country !== player && !holders.has(country))
    .sort();

  // The budgets of the turn, by the reputations it began with.
  const afterFighting = {
    turn: state.turn,
    wars: warsFought,
    relations: state.relations,
    missions: standingMissions({ missions: state.missions, wars: warsFought, ownership }, world),
    countries: recruited.countries,
    ownership,
    population,
    ...armies,
  };
  const countries: Record<CountryId, CountryState> = {};
  const unpaid: [CountryId, number][] = [];
  let paidByPlayer: Budget | undefined;
  const onCulture = new Map<CountryId, number>();
  const onWelfare = new Map<CountryId, number>();
  const onTraining = new Map<CountryId, number>();
  const onEspionage = new Map<CountryId, number>();
  for (const [country, values] of Object.entries(recruited.countries)) {
    const spending = (shares: Shares) =>
      budget(
        {
          ...afterFighting,
          countries: { ...recruited.countries, [country]: { ...values, shares } },
        },
        world,
        country,
      );
    let shares = country === player ? values.shares : aiShares(state, world, country, dice);
    let paid = spending(shares);
    if (values.treasury + paid.income < 0 && unshared(shares) < 0) {
      shares = withinBudget(shares);
      paid = spending(shares);
    }
    onCulture.set(country, paid.culture);
    onWelfare.set(country, welfarePart(paid));
    onTraining.set(country, paid.training);
    onEspionage.set(country, paid.espionage);
    const treasury = values.treasury + paid.income;
    countries[country] = {
      ...values,
      treasury: Math.max(0, treasury),
      shares,
    };
    if (treasury < 0) {
      const { army: soldiers, population: people } = countryTotals(afterFighting, country);
      unpaid.push([country, soldiers - soldiersFor(paid.upkeep + treasury, people)]);
    }
    if (country === player) {
      const debt = Math.max(0, -treasury);
      paidByPlayer = {
        ...paid,
        upkeep: paid.upkeep - debt,
        disposable: paid.disposable + debt,
        income: paid.income + debt,
      };
    }
  }
  for (const [country, deserters] of unpaid) {
    desert(country, deserters, { ownership, population, wars: warsFought, ...armies }, world);
  }
  const attitudes = rebelBattles
    .filter(({ returned }) => returned)
    .reduce(
      (all, { region, attacker }) => coolTowards(all, region, attacker),
      spreadCulture({ ownership, attitudes: state.attitudes, countries: state.countries }, world),
    );
  const land = { ownership, population };
  const cultured = withCulture(
    withWelfare(countries, state, { ...land, wars: warsFought }, onWelfare),
    state,
    land,
    onCulture,
  );
  const developed = withEspionage(
    withTraining(cultured, { ...land, ...armies }, onTraining),
    state,
    land,
    onEspionage,
  );
  const spied = spiedRegions({ countries: developed, ownership }, world);
  for (const [viewer, regions] of spied) {
    for (const region of regions) {
      seenBy(viewer).set(region, { turn: state.turn + 1, soldiers: armies.army[region] ?? 0 });
    }
  }
  // A country keeps no sighting of a region it holds, and a country destroyed keeps none at all;
  // the player's outlast their fall, as their wars do.
  const intel = Object.fromEntries(
    [...sightings]
      .filter(([country]) => country === player || holders.has(country))
      .map(([country, seen]): [CountryId, Record<RegionId, Sighting>] => [
        country,
        Object.fromEntries([...seen].filter(([region]) => ownership[region] !== country)),
      ])
      .filter(([, seen]) => Object.keys(seen).length > 0),
  );

  const looks = [
    ...battles.flatMap(({ attacker, defender, attackerTraining, defenderTraining }) => [
      { viewer: attacker, country: defender, turn: state.turn, level: defenderTraining },
      { viewer: defender, country: attacker, turn: state.turn, level: attackerTraining },
    ]),
    // The country partisans and rebels fight for sees the garrison they meet, and has none there.
    ...[...risings, ...rebelBattles].map(({ attacker, defender, defenderTraining }) => ({
      viewer: attacker,
      country: defender,
      turn: state.turn,
      level: defenderTraining,
    })),
    ...levelsSpied({ countries: developed, ownership }, spied, state.turn + 1),
  ].filter(({ viewer, country }) => viewer !== country);

  const ended: GameState = {
    ...state,
    turn: state.turn + 1,
    // Not only the countries destroyed this turn: an older save may hold a war with an earlier one.
    // The player's wars outlast their fall, so that the last turn still shows who took them.
    wars: warsFought.filter(({ sides }) =>
      sides.every((side) => side === player || holders.has(side)),
    ),
    missions: afterFighting.missions,
    offers: [],
    offered: [],
    countries: developed,
    ownership,
    population: Object.fromEntries(
      Object.entries(population).map(([region, people]) => [region, people * TURN_GROWTH]),
    ),
    ...armies,
    orders: [],
    recruits: {},
    disbanding: {},
    forts: Object.fromEntries(forts),
    fortifying: [],
    intel,
    seenTraining: withTrainingSeen(state.seenTraining, looks),
    taken: Object.fromEntries(
      [...taken].filter(([, turn]) => turn + PARTISAN_TURNS > state.turn + 1),
    ),
    rebelling: {},
    joined,
    givenBack: [],
    attitudes,
  };
  const declared = aiDeclarations(ended, world, dice);
  const afterDeclarations: GameState = {
    ...ended,
    wars: [
      ...ended.wars,
      ...declared.declarations.map(({ country, enemy }) => ({
        sides: sidesOf(country, enemy),
        calmSince: ended.turn,
      })),
    ],
  };
  const peace = aiPeace(afterDeclarations, dice);
  const ending = new Set(peace.peace.map((sides) => sides.join()));
  const afterPeace = withArmiesHome(
    {
      ...afterDeclarations,
      wars: afterDeclarations.wars.filter(({ sides }) => !ending.has(sides.join())),
    },
    world,
  );
  const events = { battles, declarations: declared.declarations, rebelBattles };
  const settled: GameState = { ...afterPeace, missions: standingMissions(afterPeace, world) };
  const left: GameState = {
    ...settled,
    relations: relationsAfter(state, events, settled),
    countries: withReputations(afterPeace.countries, state, events),
  };
  const rebelled = rebellions(left, world, dice);
  const missions = aiMissions(left, world, dice);
  const planned = Object.fromEntries(
    Object.entries(left.countries).map(([country, values]) => [
      country,
      country === player
        ? values
        : {
            ...values,
            shares: withShare(
              values.shares,
              'welfare',
              aiWelfare({ ...left, missions }, world, country, dice),
            ),
          },
    ]),
  );
  const { relations, offered, ...treaties } = treatiesAfter(state, left, world, dice);
  const next: GameState = {
    ...left,
    relations,
    offered,
    countries: planned,
    missions,
    rebelling: Object.fromEntries(rebelled.map(({ region, country }) => [region, country])),
    seed: dice.seed,
  };
  const warnings = warWarnings(state, next, world);
  return {
    state: { ...next, warned: withWarnings(state, warnings, next.turn) },
    paid: paidByPlayer,
    battles,
    risings,
    rebelBattles,
    shifts: favouriteShifts(state, ended, world),
    rebellions: rebelled,
    declarations: declared.declarations,
    warRolls: declared.rolls,
    warnings,
    peace: peace.peace,
    peaceRolls: peace.rolls,
    ...treaties,
    destroyed,
    deserters: unpaid.find(([country]) => country === player)?.[1] ?? 0,
  };
}

/**
 * Sends `deserters` soldiers of `country` home to the people of their regions, those of an army
 * abroad to those of its `nearestHome`: from each garrison and each army in proportion to its size,
 * rounded down, and the rest one from each of the largest, the garrisons in map order first among
 * equals.
 */
function desert(
  country: CountryId,
  deserters: number,
  state: Armies &
    Pick<GameState, 'ownership' | 'wars'> & { readonly population: Record<RegionId, number> },
  world: World,
): void {
  const { ownership, army, abroad, population } = state;
  const garrisons = [...world.regions.keys()]
    .filter((region) => ownership[region] === country)
    .map((region) => ({ region, home: region, soldiers: army[region] ?? 0 }));
  const away = Object.entries(abroad).flatMap(([region, { [country]: soldiers }]) => {
    const home = nearestHome(state, world, region, country);
    return soldiers === undefined || home === undefined ? [] : [{ region, home, soldiers }];
  });
  const all = [...garrisons, ...away].reduce((sum, { soldiers }) => sum + soldiers, 0);
  const posts = [...garrisons, ...away].map((post) => ({
    ...post,
    lost: Math.floor((post.soldiers * deserters) / all),
  }));
  let rest = deserters - posts.reduce((sum, { lost }) => sum + lost, 0);
  // The sort is stable, so equal garrisons keep their order on the map.
  for (const post of [...posts].sort((a, b) => b.soldiers - a.soldiers)) {
    if (rest === 0) break;
    post.lost += 1;
    rest -= 1;
  }
  for (const { region, home, soldiers, lost } of posts) {
    population[home] = (population[home] ?? 0) + lost;
    if (ownership[region] === country) army[region] = soldiers - lost;
    else withArmy(abroad, region, country, soldiers - lost);
  }
}

/** Leaves `soldiers` of `country` in `region` of another, and no trace of an army of none. */
function withArmy(
  abroad: Armies['abroad'],
  region: RegionId,
  country: CountryId,
  soldiers: number,
): void {
  const armies = Object.fromEntries(
    Object.entries({ ...abroad[region], [country]: soldiers }).filter(([, size]) => size > 0),
  );
  if (Object.keys(armies).length > 0) abroad[region] = armies;
  else Reflect.deleteProperty(abroad, region);
}

/**
 * A fight of `attackers` at strength `attacking` against `garrison` at strength `defending`, as
 * `endTurn` gives it.
 */
function fight(
  attackers: number,
  attacking: number,
  garrison: number,
  defending: number,
): Pick<Battle, 'captured' | 'attackersLeft' | 'defendersLeft'> {
  // The attackers the garrison is worth.
  const resistance = soldiersWorth(garrison, defending, attacking);
  const captured = attackers > resistance;
  return {
    captured,
    attackersLeft: captured ? attackers - Math.ceil(resistance) : 0,
    defendersLeft: captured
      ? 0
      : garrison - Math.floor(soldiersWorth(attackers, attacking, defending)),
  };
}
