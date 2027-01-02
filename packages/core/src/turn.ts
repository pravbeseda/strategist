import { homeward, leftOnGuard, nearestHome, setArmyAbroad } from './abroad.ts';
import type { Armies } from './abroad.ts';
import {
  aiDeclarations,
  aiFortify,
  aiGivesBack,
  aiHandsOver,
  aiMissions,
  aiOrders,
  aiPeace,
  aiRecruits,
  aiShares,
  aiWelfare,
} from './ai.ts';
import type { PeaceRoll, WarRoll } from './ai.ts';
import { alliancesAfter } from './alliances.ts';
import type { AllianceEvents } from './alliances.ts';
import { soldiersFor } from './army.ts';
import { fightOn, garrisonAfter, sideBySide } from './battles.ts';
import type { Battle } from './battles.ts';
import { budget, welfarePart } from './budget.ts';
import type { Budget } from './budget.ts';
import { callsAfter, relationsOnCalls } from './calls.ts';
import type { CallEvents } from './calls.ts';
import { coolTowards, favourite, favouriteShifts, spreadCulture, withCulture } from './culture.ts';
import type { FavouriteShift } from './culture.ts';
import { peopleAfter } from './demography.ts';
import { spiedRegions, withEspionage } from './espionage.ts';
import {
  areAllied,
  countriesAtWar,
  countryTotals,
  isContested,
  isGuarding,
  mustered,
  opponentsIn,
  sidesOf,
  withForts,
} from './game.ts';
import type { CountryState, Declaration, GameState, Order, Shares, Sighting, War } from './game.ts';
import { goalsAfter } from './goals.ts';
import { joiningsAfter } from './joining.ts';
import type { JoiningEvents } from './joining.ts';
import type { CountryId, RegionId, World } from './model.ts';
import { standingMissions } from './missions.ts';
import { PARTISAN_STRENGTH, PARTISAN_TURNS, uprising } from './partisans.ts';
import { standingPetitions } from './petitions.ts';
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
export interface Turn extends TreatyEvents, AllianceEvents, CallEvents, JoiningEvents {
  readonly state: GameState;
  /**
   * The budget the player's country was paid by, its shares as the turn left them, and its upkeep
   * without what deserters were owed.
   */
  readonly paid: Budget | undefined;
  readonly battles: readonly Battle[];
  /** The wars the orders of the turn began, the player's and those on the guards of a region. */
  readonly warsBegun: readonly Declaration[];
  /**
   * The player's orders dropped because an army of `country` came into the region first, at peace
   * with them or where theirs may not follow.
   */
  readonly forestalled: readonly (Order & { readonly country: CountryId })[];
  /**
   * The regions a country the AI plays won whose people like an ally of it best, `given` to that
   * ally or kept.
   */
  readonly freed: readonly {
    readonly region: RegionId;
    readonly country: CountryId;
    readonly ally: CountryId;
    readonly given: boolean;
  }[];
  /**
   * The regions a country the AI plays took from another and handed over to their first owner, `to`,
   * each with the `soldiers` that went with it.
   */
  readonly handed: readonly {
    readonly region: RegionId;
    readonly country: CountryId;
    readonly to: CountryId;
    readonly soldiers: number;
  }[];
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
  /** The countries that held no region as the turn began and hold one again, in the order of ids. */
  readonly revived: readonly CountryId[];
  /** The player's soldiers who deserted unpaid at the end of the turn. */
  readonly deserters: number;
  /** The births less the deaths of the turn in each region. */
  readonly growth: Readonly<Record<RegionId, number>>;
}

interface CountryOrder extends Order {
  readonly country: CountryId;
}

/**
 * Plays the turn and moves the game one turn on. The player's queue and those the AI plans for
 * every other country at war, in the order of their ids, run slice by slice: the first order of
 * each, in an order the seed decides, then the second, and so on. An order goes to its target as
 * it stands by then: into a region of its own country it joins the garrison; into another without
 * a soldier in it, it takes the region; into any other, an ally's among them, it joins the army its
 * country has abroad there. An order out of another country's region takes soldiers of that army
 * on, and is skipped unless it leads into a region of its country or an ally, or from one its army
 * guards into that of an enemy at war with it. Every order is skipped where one of its country's
 * allies is among the `opponentsIn` its target. So is one where any of them is at peace with it, save
 * where that one stood there as the turn began and the order is the player's, or attacks a region
 * another holds that it guards: it starts a war then. Once the queues have run, each army abroad
 * that nothing keeps there goes `homeward`, and then every region that is fought for has a turn of
 * its battle, `fightOn` in the order of the map, the garrison at its `defenderStrength`, its guards
 * at their `guardStrength` and the armies at their `attackerStrength`, by the reputations the turn
 * began with and the training the recruits of the turn leave their countries' armies. A region won
 * with no ally beside whose people like one of its captor best waits in `spoils` for the player's
 * `handOver`; a country the AI plays gives it to that ally where `aiGivesBack` decides so, its army
 * left on guard, and hands any other that was a third country's first over to that one where
 * `aiHandsOver` does, with its garrison, or its army on guard of an ally. A destroyed country lives
 * again by a region it is handed or its partisans or rebels win. A region taken from its garrison
 * loses its fort, and one taken empty hands it to its taker whole. A region taken starts the turns
 * `uprising` counts anew. A war's calm begins with the next turn, and begins anew whenever a side
 * the AI plays takes a region of the other or fights on in one worth more than its garrison; a
 * country that loses its last region is destroyed, and a war with a country holding none ends. The
 * armies abroad go `homeward` again before the budgets of the turn and once its wars have ended.
 * Once the battles are fought, the partisans `uprising` raises in each region from the map as the
 * battles left it leave its people and fight its garrison to the end within the turn, at
 * `PARTISAN_STRENGTH`: more of them than the garrison is worth, as `soldiersWorth` gives it, win
 * with what is left over once they have lost that, rounded up, and fewer fall, taking the
 * defenders they are worth, rounded down. They win the region for the country they fight for; a
 * rising starts no war, moves no relations, costs no reputation and leaves every war's calm as it
 * was. So do the rebels of each region up in rebellion that no one has taken during the turn: the
 * militia `rebelsOf` gives, which leaves its people, and a part of the garrison, any from none to
 * all of it by a roll, against the rest of the garrison. A region they win joins their country,
 * or, when `aiGivesBack` decides so for a country the AI plays, stays with its holder, the rebels
 * left its garrison, and its people `coolTowards` that country; one that joins the player waits in
 * `joined` for `handOver`. Each battle, each rising and each rebellion gives both its sides a
 * sighting of its region's garrison as the battle left it, the last battle for a region deciding;
 * a region taken in any loses the sightings of every other country, a country keeps none of a
 * region it holds, and a country destroyed keeps none, save the player. Before the queues run, the
 * forts the player ordered and those `aiFortify` plans for every other country from the state as
 * the turn began rise a level, paid for; then the soldiers the player disbands go home, and the
 * recruits of the player and of every other country, which `aiRecruits` plans from the state those
 * forts leave, join their garrisons, so they defend but march from the next turn. Once the risings
 * are over, every country adds to its treasury the income `budget` gives for the regions it holds,
 * by the wars as the battles left them, by the relations, the reputation and the welfare the turn
 * began with, and by its shares: those the player set, or those `aiShares` plans from the state as
 * the turn began. Where a treasury cannot pay for shares of more than the budget, the country goes
 * on with what `withinBudget` leaves of them. A treasury this leaves below 0 is cleared by the
 * soldiers it cannot pay, who desert to the people of their regions before `peopleAfter` gives the
 * births and the deaths there, every child of the nation of who holds the region by then. Then
 * the culture and the welfare the turn began with move the attitudes as `spreadCulture` gives, and
 * `Turn.shifts` lists the regions whose favourite they changed; own land this turn goes by the
 * attitudes it began with. `withWelfare` gives the welfare the regions taken, what was spent on it
 * and the wars fought leave each country, and `withCulture` the culture the regions taken and what
 * was spent on it leave, by the people the deserters leave, `withTraining` the level of their
 * armies, by the soldiers they leave, and `withEspionage` that of their spies, by the people in
 * the regions taken. Then the spies report: each country gets a sighting of the garrison of each
 * of its border regions whose holder is `outspied`, dated by the turn that begins. `seenTraining`
 * goes with both: a battle shows each side the other's level, as it was in it, a rising or a
 * rebellion that of the garrison alone, and the spies that of every country a garrison of which
 * they see. Last, from the state the turn ended in, the countries `aiDeclarations` picks declare
 * war, by the relations the turn began with and the peace up to its end, calm from the next turn,
 * `goalsAfter` gives each side the AI plays its goal, and then the wars `aiPeace` picks end;
 * `callsAfter` has those in danger call for help, and who
 * comes joins their wars, and `joiningsAfter` has those about to be lost join a neighbour.
 * `relationsAfter` and `relationsOnCalls` give the relations all of this leaves, and `withReputations` every country's reputation. From the state this gives, `rebellions` picks
 * the regions that rebel, to be fought for as the next turn ends. A mission is paid for from the
 * income and adds to the relations unless a war or the loss of a border has ended it, and the very
 * last rolls are those by which `aiMissions` sends and recalls missions for the turn that begins,
 * then those by which `aiWelfare` sets the share every other country spends on welfare in it, its
 * other shares making room as `withShare` gives, in the order of the map, and then those of
 * `treatiesAfter`, by which borders open and close, and those of `alliancesAfter`, by which
 * countries ally and part. From the state all of this gives,
 * `warWarnings` tells the player of the wars their spies see coming.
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
  let armies: Armies = { army: { ...recruited.army }, abroad: { ...state.abroad } };
  const forts = new Map(Object.entries(recruited.forts));
  const ownership = { ...state.ownership };
  const taken = new Map(Object.entries(state.taken));
  const wars = new Map<string, War>(state.wars.map((war) => [war.sides.join(), war]));
  const battles: Battle[] = [];
  /** The wars the orders of the turn began. */
  const begun: Declaration[] = [];
  const forestalled: (Order & { country: CountryId })[] = [];
  /** The regions taken in the battles of the turn, whose rebellions they end. */
  const changedHands = new Set<RegionId>();

  const run = ({ country, from, to, size: ordered }: CountryOrder) => {
    const { army, abroad } = armies;
    const holder = ownership[to];
    if (holder === undefined) return;
    const atHome = ownership[from] === country;
    const size = Math.min(ordered, (atHome ? army[from] : abroad[from]?.[country]) ?? 0);
    if (size < 1) return;
    const field = { ownership, abroad, wars: [...wars.values()], relations: state.relations };
    const friendly = holder === country || areAllied(state, holder, country);
    const atPeace = opponentsIn(field, to, country).filter(
      (other) => !wars.has(sidesOf(country, other).join()),
    );
    const stoodThere = (other: CountryId) =>
      other === holder ? state.ownership[to] === other : state.abroad[to]?.[other] !== undefined;
    const first = atPeace.find((other) => areAllied(state, country, other) || !stoodThere(other));
    // From the land of others into that of an enemy only on from a guard, and of none but one at war.
    const strays =
      !atHome && !friendly && (atPeace.includes(holder) || !isGuarding(field, from, country));
    if (first !== undefined || strays) {
      if (country === player) {
        forestalled.push({ from, to, size: ordered, country: first ?? holder });
      }
      return;
    }
    // The AI starts a war by an order only with those who guard the region of an enemy.
    if (country !== player && (atPeace.includes(holder) || (friendly && atPeace.length > 0)))
      return;
    for (const enemy of atPeace) {
      wars.set(sidesOf(country, enemy).join(), {
        sides: sidesOf(country, enemy),
        calmSince: state.turn + 1,
        // Who marches into the battle of an ally comes to its help.
        ...(!friendly && { attack: { by: country, turn: state.turn + 1 } }),
      });
      begun.push({ country, enemy });
    }

    if (atHome) army[from] = (army[from] ?? 0) - size;
    else setArmyAbroad(abroad, from, country, (abroad[from]?.[country] ?? 0) - size);
    const garrison = army[to] ?? 0;
    if (holder === country) {
      army[to] = garrison + size;
      return;
    }
    if (friendly || garrison > 0 || abroad[to] !== undefined) {
      setArmyAbroad(abroad, to, country, (abroad[to]?.[country] ?? 0) + size);
      return;
    }
    army[to] = size;
    battles.push({
      region: to,
      attacker: country,
      defender: holder,
      attackers: size,
      defenders: 0,
      attackersLeft: size,
      defendersLeft: 0,
      captured: true,
      goesOn: false,
      fort: forts.get(to) ?? 0,
      attackerStrength: attackerStrength(recruited, country),
      defenderStrength: defenderStrength(
        { ...recruited, forts: Object.fromEntries(forts), ownership },
        to,
      ).total,
      attackerTraining: trainingOf(recruited, country),
      defenderTraining: trainingOf(recruited, holder),
    });
    take(to, country, holder, true);
  };

  /** Hands `region` over to `country`, its fort only where it was `empty`. */
  const take = (region: RegionId, country: CountryId, holder: CountryId, empty: boolean) => {
    ownership[region] = country;
    changedHands.add(region);
    if (!empty) forts.delete(region);
    taken.set(region, state.turn);
    if (country !== player) stir(country, holder);
  };
  /** Has the calm of the war between two countries begin anew. */
  const stir = (one: CountryId, other: CountryId) => {
    const sides = sidesOf(one, other);
    wars.set(sides.join(), { ...wars.get(sides.join()), sides, calmSince: state.turn + 1 });
  };

  const slices = Math.max(0, ...queues.map((queue) => queue.length));
  for (let place = 0; place < slices; place++) {
    const slice = shuffle(
      queues.flatMap((queue) => queue.slice(place, place + 1)),
      dice,
    );
    slice.forEach(run);
  }

  // The armies the player's peace has freed leave before the battles, by their orders or without.
  const posted = (now: Armies) =>
    homeward(
      {
        ...now,
        ownership,
        wars: [...wars.values()],
        country: player,
        relations: state.relations,
      },
      world,
    );
  armies = posted(armies);
  const foughtFor = [...world.regions.keys()].filter((region) => armies.abroad[region]);
  for (const region of foughtFor) {
    const field = {
      ...recruited,
      ...armies,
      ownership,
      forts: Object.fromEntries(forts),
      wars: [...wars.values()],
    };
    if (!isContested(field, region)) continue;
    const { battles: fought, armies: left, captor, assault } = fightOn(field, world, region);
    battles.push(...fought);
    armies = left;
    for (const { attacker, defender, defenders, goesOn, guards } of fought) {
      if (attacker === captor) take(region, attacker, defender, defenders === 0 && !guards);
      else if (goesOn && assault && attacker !== player) stir(attacker, defender);
    }
  }

  const spoils: Record<RegionId, CountryId> = {};
  const freed: Turn['freed'][number][] = [];
  const handed: Turn['handed'][number][] = [];
  /** The regions whose new holder has no garrison there yet, the army that won it left on guard. */
  const guarded = new Set<RegionId>();
  /** Hands `region` over, for which its people rise against no one any more. */
  const pass = (region: RegionId, country: CountryId, to: CountryId) => {
    if (areAllied(state, country, to)) {
      armies = leftOnGuard(armies, region, country);
      guarded.add(region);
    }
    ownership[region] = to;
    taken.delete(region);
  };
  for (const region of world.regions.keys()) {
    const country = ownership[region];
    if (!changedHands.has(region) || country === undefined) continue;
    // Who won it together with an ally that the people like less has settled it with that one.
    const together = battles.some(
      (battle) => battle.region === region && areAllied(state, country, battle.attacker),
    );
    if (together) continue;
    const now = { ...state, ownership, wars: [...wars.values()] };
    const holders = Object.values(ownership);
    const liked = favourite(state, region);
    const ally =
      liked !== undefined && holders.includes(liked) && areAllied(state, country, liked)
        ? liked
        : undefined;
    if (country === player) {
      if (ally !== undefined) spoils[region] = ally;
      continue;
    }
    if (ally !== undefined) {
      const given = aiGivesBack(now, country, ally, dice);
      freed.push({ region, country, ally, given });
      if (given) {
        pass(region, country, ally);
        continue;
      }
    }
    const first = world.ownership.get(region);
    if (first === undefined || [country, ally, state.ownership[region]].includes(first)) continue;
    if (holders.filter((holder) => holder === country).length < 2) continue;
    if (!aiHandsOver(now, country, first, dice)) continue;
    pass(region, country, first);
    handed.push({ region, country, to: first, soldiers: armies.army[region] ?? 0 });
  }

  /**
   * The battle of the people of `region` up in arms for `attacker` against the `defenders` of its
   * garrison that stand by `defender`, a `fight` to the end; it leaves the winners there.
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
    if (result.captured && (armies.army[region] ?? 0) > 0) forts.delete(region);
    armies.army[region] = garrisonAfter(result);
    return {
      region,
      attacker,
      defender,
      attackers,
      defenders,
      ...result,
      goesOn: false,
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
    nations: state.nations,
  };
  const inGame = new Set(Object.values(afterBattles.ownership));
  for (const region of world.regions.keys()) {
    const holder = ownership[region];
    if (holder === undefined) continue;
    const garrison = armies.army[region] ?? 0;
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
      // One its rebels have just brought back has nothing else to live by.
      inGame.has(country) &&
      aiGivesBack({ ...state, wars: [...wars.values()] }, country, holder, dice);
    if (battle.captured && !returned) {
      ownership[region] = country;
      if (country === player) joined[region] = holder;
    }
    rebelBattles.push({ ...battle, wentOver, returned });
  }

  // One the partisans of its people have won for the ally since is not kept from it.
  const freedForGood = freed.filter(
    ({ region, country, given }) => given || ownership[region] === country,
  );
  const warsFought = [...wars.values()];
  armies = posted(armies);

  const sightings = new Map<CountryId, Map<RegionId, Sighting>>(
    Object.entries(state.intel).map(([country, seen]) => [country, new Map(Object.entries(seen))]),
  );
  const seenBy = (country: CountryId): Map<RegionId, Sighting> => {
    const seen = sightings.get(country) ?? new Map<RegionId, Sighting>();
    sightings.set(country, seen);
    return seen;
  };
  for (const battle of [...battles, ...risings, ...rebelBattles]) {
    const { region, attacker, defender, captured } = battle;
    // The garrison a captured region held was another country's, so only its battle tells of it.
    if (captured) for (const seen of sightings.values()) seen.delete(region);
    for (const side of [attacker, defender, ...guardsIn(battle)]) {
      seenBy(side).set(region, { turn: state.turn, soldiers: garrisonAfter(battle) });
    }
  }
  // Who gave a region away took its garrison out of it, to guard it.
  for (const region of guarded) {
    for (const seen of sightings.values()) {
      if (seen.has(region)) seen.set(region, { turn: state.turn, soldiers: 0 });
    }
  }

  const holders = new Set(Object.values(ownership));
  const destroyed = [...new Set(Object.values(state.ownership))]
    .filter((country) => country !== player && !holders.has(country))
    .sort();
  const held = new Set(Object.values(state.ownership));
  const revived = [...holders].filter((country) => !held.has(country)).sort();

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
    ...battles.flatMap((battle) => {
      const { attacker, defender, attackerTraining, defenderTraining } = battle;
      return [
        { viewer: attacker, country: defender, turn: state.turn, level: defenderTraining },
        ...[defender, ...guardsIn(battle)].map((viewer) => ({
          viewer,
          country: attacker,
          turn: state.turn,
          level: attackerTraining,
        })),
      ];
    }),
    // The country partisans and rebels fight for sees the garrison they meet, and has none there.
    ...[...risings, ...rebelBattles].map(({ attacker, defender, defenderTraining }) => ({
      viewer: attacker,
      country: defender,
      turn: state.turn,
      level: defenderTraining,
    })),
    ...levelsSpied({ countries: developed, ownership }, spied, state.turn + 1),
  ].filter(({ viewer, country }) => viewer !== country);

  const { growth, ...people } = peopleAfter(
    { ownership, population, nations: state.nations },
    world,
    dice,
  );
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
    allianceOffers: [],
    allianceOffered: [],
    asked: [],
    answered: [],
    countries: developed,
    ownership,
    ...people,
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
    spoils: Object.fromEntries(
      Object.entries(spoils).filter(([region]) => ownership[region] === player),
    ),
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
        attack: { by: country, turn: ended.turn },
      })),
    ],
  };
  const attacks = [...begun, ...declared.declarations];
  const aimed = {
    ...afterDeclarations,
    wars: goalsAfter(state, afterDeclarations, world, dice, attacks),
  };
  const peace = aiPeace(aimed, dice);
  const ending = new Set(peace.peace.map((sides) => sides.join()));
  const calmed = {
    ...aimed,
    wars: aimed.wars.filter(({ sides }) => !ending.has(sides.join())),
  };
  const {
    wars: warsNow,
    relations: standing,
    calls,
    pledges,
    ...help
  } = callsAfter(state, calmed, world, dice, attacks, peace.peace);
  const {
    state: together,
    joinings,
    postponed,
    ...passed
  } = joiningsAfter(
    state,
    { ...calmed, wars: warsNow, relations: standing, calls, pledges },
    world,
    dice,
  );
  const called = { ...help, unanswered: [...help.unanswered, ...passed.unanswered] };
  const takenOver = joinings.flatMap(({ to, enemies }) =>
    enemies.map((enemy) => ({ country: to, enemy })),
  );
  const afterPeace = withArmiesHome(together, world);
  const events = {
    battles,
    declarations: attacks,
    rebelBattles,
    comrades: sideBySide(battles),
    freed: [
      // An ally that did not get it resents that, whoever holds the region now.
      ...freed.filter(({ region, ally, given }) => given || ownership[region] !== ally),
      ...handed.map(({ country, to }) => ({ country, ally: to, given: true })),
    ],
  };
  const settled: GameState = { ...afterPeace, missions: standingMissions(afterPeace, world) };
  const left: GameState = {
    ...settled,
    // Who comes to the help of another, or takes one in, breaks no peace in the eyes of the rest.
    relations: relationsOnCalls(
      relationsAfter(
        state,
        { ...events, declarations: [...attacks, ...called.joined, ...takenOver] },
        settled,
      ),
      called,
      settled,
    ),
    countries: withReputations(afterPeace.countries, state, events, world),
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
  const { relations: signed, offered, ...treaties } = treatiesAfter(state, left, world, dice);
  const { relations, allianceOffered, ...alliances } = alliancesAfter(
    state,
    { ...left, relations: signed },
    world,
    dice,
  );
  const next: GameState = {
    ...(alliances.departures.length > 0 || called.failures.length > 0
      ? withArmiesHome({ ...left, relations }, world)
      : left),
    relations,
    offered,
    allianceOffered,
    petitions: standingPetitions({ ...left, relations }),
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
    warsBegun: begun,
    forestalled,
    freed: freedForGood,
    handed,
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
    ...alliances,
    ...called,
    joinings,
    postponed,
    destroyed,
    revived,
    deserters: unpaid.find(([country]) => country === player)?.[1] ?? 0,
    growth,
  };
}

/** The countries that guarded the region of `battle`. */
const guardsIn = ({ guards = [] }: Battle): CountryId[] => guards.map(({ country }) => country);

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
    else setArmyAbroad(abroad, region, country, soldiers - lost);
  }
}

/**
 * A fight to the end of partisans or rebels, `attackers` at strength `attacking`, against `garrison`
 * at strength `defending`, as `endTurn` gives it.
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
