import { nearestHome, setArmyAbroad, wayOut } from './abroad.ts';
import type { Armies } from './abroad.ts';
import { isOwnLand } from './culture.ts';
import {
  areAllied,
  armiesAbroad,
  fortLevel,
  isFighting,
  isGuarding,
  knownGarrison,
  mustered,
  orderedOut,
  ownSoldiers,
  sidesOf,
} from './game.ts';
import type { GameState } from './game.ts';
import type { CountryId, RegionId, World } from './model.ts';
import { attackerStrength, defenderStrength, guardStrength, soldiersWorth } from './strength.ts';
import { knownTraining, trainingOf } from './training.ts';

/** The part of the mean worth of its two sides that each of them loses in a turn of a battle. */
export const BATTLE_LOSSES = 0.25;

/** How many times its own worth the other side has to be for a side to leave a battle. */
export const BATTLE_ODDS = 3;

/** The army of an ally of the defender in a battle. */
export interface Guard {
  readonly country: CountryId;
  /** Its soldiers as the turn of the battle began, and after it, those who left the region counted. */
  readonly soldiers: number;
  readonly left: number;
  readonly strength: number;
}

/** A fight for `region` between the army of `attacker` and the garrison of `defender`. */
export interface Battle {
  readonly region: RegionId;
  readonly attacker: CountryId;
  readonly defender: CountryId;
  /** The soldiers of each side as the turn of the battle began. */
  readonly attackers: number;
  readonly defenders: number;
  /** The soldiers of each side after it, those who left the region for another counted. */
  readonly attackersLeft: number;
  readonly defendersLeft: number;
  /** Whether the attacker took the region. */
  readonly captured: boolean;
  /** Whether both stay in the region, to fight on in the next turn. */
  readonly goesOn: boolean;
  /** The fort level of the region as the battle began, 0 without a fort. */
  readonly fort: number;
  /** The strength of each side's soldiers, by `attackerStrength` and `defenderStrength`. */
  readonly attackerStrength: number;
  readonly defenderStrength: number;
  /** The level each side's army was trained to; none for partisans and rebels. */
  readonly attackerTraining: number;
  readonly defenderTraining: number;
  /** The allies of the defender that fought beside its garrison; left out without any. */
  readonly guards?: readonly Guard[];
}

/** The soldiers in the region of `battle` once it is over for the turn, but for armies abroad. */
export function garrisonAfter({
  captured,
  attackersLeft,
  defendersLeft,
}: Pick<Battle, 'captured' | 'attackersLeft' | 'defendersLeft'>): number {
  return captured ? attackersLeft : defendersLeft;
}

/** Soldiers of one strength. */
interface Force {
  readonly soldiers: number;
  readonly strength: number;
}

/**
 * What a turn of a battle leaves of its two sides: each loses the same worth, `BATTLE_LOSSES` of the
 * mean of the two and no more than the weaker has, its armies in proportion to theirs, the soldiers
 * lost rounded up; and the side the other is worth `BATTLE_ODDS` times by then, if any.
 */
export function battleTurn(
  attackers: readonly Force[],
  defenders: readonly Force[],
): {
  readonly attackersLeft: readonly number[];
  readonly defendersLeft: readonly number[];
  readonly outweighed: 'attackers' | 'defenders' | undefined;
} {
  const attacking = worthOf(attackers);
  const defending = worthOf(defenders);
  const lost = Math.min(attacking, defending, (BATTLE_LOSSES * (attacking + defending)) / 2);
  const leftOf = (forces: readonly Force[], side: number) =>
    forces.map(({ soldiers, strength }) => {
      const share = side > 0 ? (soldiers * strength) / side : 0;
      return Math.max(0, soldiers - Math.ceil(soldiersWorth(lost * share, 1, strength)));
    });
  const worthLeft = (forces: readonly Force[], left: readonly number[]) =>
    worthOf(forces.map(({ strength }, index) => ({ soldiers: left[index] ?? 0, strength })));
  const attackersLeft = leftOf(attackers, attacking);
  const defendersLeft = leftOf(defenders, defending);
  const attackersWorth = worthLeft(attackers, attackersLeft);
  const defendersWorth = worthLeft(defenders, defendersLeft);
  return {
    attackersLeft,
    defendersLeft,
    outweighed:
      attackersWorth > 0 && attackersWorth >= BATTLE_ODDS * defendersWorth
        ? 'defenders'
        : defendersWorth > 0 && defendersWorth >= BATTLE_ODDS * attackersWorth
          ? 'attackers'
          : undefined,
  };
}

/** What `forces` are worth together. */
function worthOf(forces: readonly Force[]): number {
  return forces.reduce((sum, { soldiers, strength }) => sum + soldiers * strength, 0);
}

/** An army in a battle. */
interface Army extends Force {
  readonly country: CountryId;
}

/** What the battle of a region needs to know. */
type Field = Pick<
  GameState,
  'ownership' | 'army' | 'abroad' | 'wars' | 'relations' | 'forts' | 'countries' | 'attitudes'
>;

/** What a turn of the battle for a region did. */
export interface BattleReport {
  /**
   * A battle for each country that fights the garrison, the one of the captor last; each tells the
   * whole garrison and its guards and all of their losses.
   */
  readonly battles: readonly Battle[];
  /** The armies everywhere after it, those who left the region among them. */
  readonly armies: Armies;
  /** The country that took the region, if one did. */
  readonly captor: CountryId | undefined;
  /** Whether the battle goes on with the attackers worth more than the garrison. */
  readonly assault: boolean;
}

/**
 * A turn of the battle for `region` between its garrison with the allies that guard it and every army
 * abroad there that `isFighting`, by `battleTurn`. An outweighed side leaves: each attacker by its
 * `wayOut`, and fights on where there is none; the defenders once the garrison has a `wayOut`, or is
 * gone, and the guards with it by theirs or to their `nearestHome`. The region goes to the `winner`
 * among the attackers once none of its defenders is left in it; the others stay there. An army none
 * is left of is gone.
 */
export function fightOn(state: Field, world: World, region: RegionId): BattleReport {
  const holder = state.ownership[region];
  if (holder === undefined) throw new RangeError(`Nobody holds "${region}"`);
  const army = { ...state.army };
  const abroad: Armies['abroad'] = { ...state.abroad };
  const defenders = army[region] ?? 0;
  const defending = defenderStrength(state, region).total;
  const others = Object.entries(armiesAbroad(state, region));
  const attackers = others
    .filter(([country]) => isFighting(state, region, country))
    .map(([country, soldiers]): Army => ({
      country,
      soldiers,
      strength: attackerStrength(state, country),
    }));
  const guards = others
    .filter(([country]) => isGuarding(state, region, country))
    .map(([country, soldiers]): Army => ({
      country,
      soldiers,
      strength: guardStrength(state, region, country),
    }));
  const turn = battleTurn(attackers, [{ soldiers: defenders, strength: defending }, ...guards]);
  const [garrisonLeft = 0, ...guardsLeft] = turn.defendersLeft;
  const left = attackers.map((force, index) => ({
    ...force,
    soldiers: turn.attackersLeft[index] ?? 0,
  }));
  const standingBy = guards.map((force, index) => ({ ...force, soldiers: guardsLeft[index] ?? 0 }));
  const goTo = (home: RegionId | undefined, soldiers: number): boolean => {
    if (home === undefined) return false;
    army[home] = (army[home] ?? 0) + soldiers;
    return true;
  };
  const wayOutOf = (country: CountryId) =>
    wayOut({ ...state, army, abroad }, world, region, country);

  const defendersLeft = garrisonLeft + standingBy.reduce((sum, { soldiers }) => sum + soldiers, 0);
  const fled =
    turn.outweighed === 'defenders' &&
    defendersLeft > 0 &&
    (garrisonLeft === 0 || goTo(wayOutOf(holder), garrisonLeft));
  for (const { country, soldiers } of standingBy) {
    setArmyAbroad(abroad, region, country, fled ? 0 : soldiers);
    if (!fled || soldiers === 0) continue;
    goTo(
      wayOutOf(country) ?? nearestHome({ ...state, army, abroad }, world, region, country),
      soldiers,
    );
  }
  const standing = left.filter(({ soldiers }) => soldiers > 0);
  const captor =
    standing.length > 0 && (defendersLeft === 0 || fled)
      ? winner(state, region, standing)
      : undefined;
  const staying = new Set<CountryId>();
  for (const { country, soldiers } of left) {
    const leaves =
      soldiers > 0 && turn.outweighed === 'attackers' && goTo(wayOutOf(country), soldiers);
    const stays = soldiers > 0 && !leaves && country !== captor;
    if (stays) staying.add(country);
    setArmyAbroad(abroad, region, country, stays ? soldiers : 0);
  }
  army[region] =
    captor === undefined
      ? garrisonLeft
      : (left.find(({ country }) => country === captor)?.soldiers ?? 0);

  const battles = left.map(({ country, soldiers, strength }, index): Battle => ({
    region,
    attacker: country,
    defender: holder,
    attackers: attackers[index]?.soldiers ?? 0,
    defenders,
    attackersLeft: soldiers,
    defendersLeft: garrisonLeft,
    captured: country === captor,
    goesOn: captor === undefined && staying.has(country),
    fort: fortLevel(state, region),
    attackerStrength: strength,
    defenderStrength: defending,
    attackerTraining: trainingOf(state, country),
    defenderTraining: trainingOf(state, holder),
    ...(guards.length > 0 && {
      guards: guards.map((guard, at) => ({ ...guard, left: guardsLeft[at] ?? 0 })),
    }),
  }));
  return {
    // The captor's last, so that it tells what stands there in the end.
    battles: battles.sort((one, other) => Number(one.captured) - Number(other.captured)),
    armies: { army, abroad },
    captor,
    assault:
      captor === undefined &&
      staying.size > 0 &&
      worthOf(left) > garrisonLeft * defending + worthOf(standingBy),
  };
}

/**
 * Which of the `armies` that have won `region` takes it: the one worth the most, the first among
 * equals, or the ally of it among them whose own land it is.
 */
function winner(
  state: Pick<GameState, 'relations' | 'attitudes'>,
  region: RegionId,
  armies: readonly Army[],
): CountryId | undefined {
  const strongest = armies.reduce<Army | undefined>(
    (best, army) => (best && worthOf([army]) <= worthOf([best]) ? best : army),
    undefined,
  )?.country;
  const freed = armies.find(
    ({ country }) =>
      isOwnLand(state, region, country) &&
      strongest !== undefined &&
      areAllied(state, strongest, country),
  );
  return freed?.country ?? strongest;
}

/** The pairs of countries that fought on one side in the `battles` of a turn, each once. */
export function sideBySide(battles: readonly Battle[]): (readonly [CountryId, CountryId])[] {
  const sides = new Map<string, Set<CountryId>>();
  for (const { region, attacker, defender, attackers, defenders, guards = [] } of battles) {
    const defending = [
      ...(defenders > 0 ? [defender] : []),
      ...guards.map(({ country }) => country),
    ];
    if (attackers === 0 || defending.length === 0) continue;
    const add = (side: string, countries: readonly CountryId[]) => {
      const key = `${region} ${side}`;
      sides.set(key, new Set([...(sides.get(key) ?? []), ...countries]));
    };
    add('attacks', [attacker]);
    add('defends', defending);
  }
  const pairs = [...sides.values()].flatMap((side) =>
    [...side].flatMap((one, index) =>
      [...side].slice(index + 1).map((other) => sidesOf(one, other)),
    ),
  );
  return [...new Map(pairs.map((pair) => [pair.join(), pair])).values()];
}

/**
 * How many times what the other side is worth the player's is, in the battle for `region` as the
 * turn ends by the orders given and with `joining` more of their soldiers: the garrison with its
 * guards against the armies that fight for the region, the player's among either. `undefined` where
 * they do not see it all, and where one side has nobody.
 */
export function battleOdds(state: GameState, region: RegionId, joining = 0): number | undefined {
  const { country: player } = state;
  const holder = state.ownership[region];
  const known = knownGarrison(state, region);
  if (holder === undefined || !known || known.turn !== undefined) return undefined;
  const recruited = mustered(state);
  const trained = (country: CountryId) => knownTraining(recruited, country)?.level ?? 0;
  const coming = state.orders.reduce((sum, { to, size }) => sum + (to === region ? size : 0), 0);
  const ours = ownSoldiers(recruited, region) - orderedOut(state, region) + coming + joining;
  const armies = Object.entries(armiesAbroad(state, region)).filter(
    ([country]) => country !== player,
  );
  const fighting = armies
    .filter(([country]) => isFighting(state, region, country))
    .reduce(
      (sum, [country, soldiers]) =>
        sum + soldiers * attackerStrength(recruited, country, trained(country)),
      0,
    );
  const guarding = armies
    .filter(([country]) => isGuarding(state, region, country))
    .reduce(
      (sum, [country, soldiers]) =>
        sum + soldiers * guardStrength(recruited, region, country, trained(country)),
      0,
    );
  const each = defenderStrength(recruited, region, undefined, trained(holder)).total;
  const garrison = known.soldiers * each;
  const defends = holder === player || areAllied(state, holder, player);
  const [us, them] =
    holder === player
      ? [ours * each + guarding, fighting]
      : defends
        ? [ours * guardStrength(recruited, region, player) + garrison + guarding, fighting]
        : [ours * attackerStrength(recruited, player) + fighting, garrison + guarding];
  return us > 0 && them > 0 ? us / them : undefined;
}
