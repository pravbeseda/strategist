import { setArmyAbroad, wayOut } from './abroad.ts';
import type { Armies } from './abroad.ts';
import {
  armiesAbroad,
  fortLevel,
  isFighting,
  knownGarrison,
  mustered,
  orderedOut,
  ownSoldiers,
} from './game.ts';
import type { GameState } from './game.ts';
import type { CountryId, RegionId, World } from './model.ts';
import { attackerStrength, defenderStrength, soldiersWorth } from './strength.ts';
import { knownTraining, trainingOf } from './training.ts';

/** The part of the mean worth of its two sides that each of them loses in a turn of a battle. */
export const BATTLE_LOSSES = 0.25;

/** How many times its own worth the other side has to be for a side to leave a battle. */
export const BATTLE_ODDS = 3;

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
 * mean of the two and no more than the weaker has, the attackers in proportion to theirs, the
 * soldiers lost rounded up; and the side the other is worth `BATTLE_ODDS` times by then, if any.
 */
export function battleTurn(
  attackers: readonly Force[],
  defenders: Force,
): {
  readonly attackersLeft: readonly number[];
  readonly defendersLeft: number;
  readonly outweighed: 'attackers' | 'defenders' | undefined;
} {
  const worth = ({ soldiers, strength }: Force) => soldiers * strength;
  const total = (forces: readonly Force[]) => forces.reduce((sum, force) => sum + worth(force), 0);
  const attacking = total(attackers);
  const defending = worth(defenders);
  const lost = Math.min(attacking, defending, (BATTLE_LOSSES * (attacking + defending)) / 2);
  const left = (force: Force, share: number) =>
    Math.max(0, force.soldiers - Math.ceil(soldiersWorth(lost * share, 1, force.strength)));
  const attackersLeft = attackers.map((force) =>
    attacking > 0 ? left(force, worth(force) / attacking) : 0,
  );
  const defendersLeft = left(defenders, 1);
  const attackersWorth = total(
    attackers.map(({ strength }, index) => ({ soldiers: attackersLeft[index] ?? 0, strength })),
  );
  const defendersWorth = defendersLeft * defenders.strength;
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

/** What the battle of a region needs to know. */
type Field = Pick<
  GameState,
  'ownership' | 'army' | 'abroad' | 'wars' | 'forts' | 'countries' | 'attitudes'
>;

/** What a turn of the battle for a region did. */
export interface BattleReport {
  /**
   * A battle for each country that fights the garrison, the one of the captor last; each tells the
   * whole garrison and all of its losses.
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
 * A turn of the battle for `region` between its garrison and every army abroad there that
 * `isFighting`, all on one side, by `battleTurn`. An outweighed side leaves by its `wayOut`, and
 * fights on where there is none. The region goes to the attacker worth the most, the first among
 * equals, once no garrison is left in it; the others stay there. An army none is left of is gone.
 */
export function fightOn(state: Field, world: World, region: RegionId): BattleReport {
  const holder = state.ownership[region];
  if (holder === undefined) throw new RangeError(`Nobody holds "${region}"`);
  const army = { ...state.army };
  const abroad: Armies['abroad'] = { ...state.abroad };
  const defenders = army[region] ?? 0;
  const defending = defenderStrength(state, region).total;
  const attackers = Object.entries(armiesAbroad(state, region))
    .filter(([country]) => isFighting(state, region, country))
    .map(([country, soldiers]) => ({
      country,
      soldiers,
      strength: attackerStrength(state, country),
    }));
  const turn = battleTurn(attackers, { soldiers: defenders, strength: defending });
  const left = attackers.map((force, index) => ({
    ...force,
    soldiers: turn.attackersLeft[index] ?? 0,
  }));
  const homeOf = (country: CountryId) => wayOut({ ...state, army, abroad }, world, region, country);
  const goHome = (country: CountryId, soldiers: number): boolean => {
    const home = homeOf(country);
    if (home === undefined) return false;
    army[home] = (army[home] ?? 0) + soldiers;
    return true;
  };

  const standing = left.filter(({ soldiers }) => soldiers > 0);
  const fled =
    turn.outweighed === 'defenders' && turn.defendersLeft > 0 && goHome(holder, turn.defendersLeft);
  const captor =
    standing.length > 0 && (turn.defendersLeft === 0 || fled)
      ? standing.reduce((best, force) =>
          force.soldiers * force.strength > best.soldiers * best.strength ? force : best,
        ).country
      : undefined;
  const staying = new Set<CountryId>();
  for (const { country, soldiers } of left) {
    const leaves = soldiers > 0 && turn.outweighed === 'attackers' && goHome(country, soldiers);
    const stays = soldiers > 0 && !leaves && country !== captor;
    if (stays) staying.add(country);
    setArmyAbroad(abroad, region, country, stays ? soldiers : 0);
  }
  army[region] =
    captor === undefined
      ? turn.defendersLeft
      : (left.find(({ country }) => country === captor)?.soldiers ?? 0);

  const worth = left.reduce((sum, { soldiers, strength }) => sum + soldiers * strength, 0);
  const battles = left.map(({ country, soldiers, strength }, index): Battle => ({
    region,
    attacker: country,
    defender: holder,
    attackers: attackers[index]?.soldiers ?? 0,
    defenders,
    attackersLeft: soldiers,
    defendersLeft: turn.defendersLeft,
    captured: country === captor,
    goesOn: captor === undefined && staying.has(country),
    fort: fortLevel(state, region),
    attackerStrength: strength,
    defenderStrength: defending,
    attackerTraining: trainingOf(state, country),
    defenderTraining: trainingOf(state, holder),
  }));
  return {
    // The captor's last, so that it tells what stands there in the end.
    battles: battles.sort((one, other) => Number(one.captured) - Number(other.captured)),
    armies: { army, abroad },
    captor,
    assault: captor === undefined && staying.size > 0 && worth > turn.defendersLeft * defending,
  };
}

/**
 * How many times what the other side is worth the player's is, in the battle for `region` as the
 * turn ends by the orders given and with `joining` more of their soldiers: the garrison of a region
 * of theirs against the armies that fight for it, or their army and those that fight beside it
 * against the garrison of another's. `undefined` where they do not see it all, and where one side
 * has nobody.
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
  const others = Object.entries(armiesAbroad(state, region))
    .filter(([country]) => country !== player && isFighting(state, region, country))
    .reduce(
      (sum, [country, soldiers]) =>
        sum + soldiers * attackerStrength(recruited, country, trained(country)),
      0,
    );
  const each = defenderStrength(recruited, region, undefined, trained(holder)).total;
  const [us, them] =
    holder === player
      ? [ours * each, others]
      : [ours * attackerStrength(recruited, player) + others, known.soldiers * each];
  return us > 0 && them > 0 ? us / them : undefined;
}
