import { ARMY } from './army.ts';
import type { Battle } from './battles.ts';
import { countryTotals, fortifyingCost, isDefeated } from './game.ts';
import type { GameState } from './game.ts';
import type { Joining } from './joining.ts';
import type { CountryId, RegionId } from './model.ts';
import type { Turn } from './turn.ts';

/** A number before a turn and after it, and what moved it: the causes add up to the change. */
export interface Change<Cause extends string> {
  readonly before: number;
  readonly after: number;
  readonly causes: Readonly<Record<Cause, number>>;
}

/** What a turn did to the player's country, each cause above 0 for a gain and below for a loss. */
export interface TurnChanges {
  /**
   * What the budget left the treasury or took from it, what the orders of the turn cost, and what the
   * countries that joined brought.
   */
  readonly treasury: Change<'budget' | 'recruits' | 'forts' | 'joined'>;
  /**
   * The people: their growth, those of the regions won and lost, those who left for the army, or
   * rose for the player, less those who came back from it, and those who rose against the player,
   * the last two in the regions the player kept.
   */
  readonly population: Change<'growth' | 'gained' | 'lost' | 'army' | 'rebels'>;
  /**
   * The soldiers: recruited, those of the partisans and rebels who came over with a region, of a
   * region another country handed over and of the countries that joined, killed, gone over to
   * rebels, deserted and disbanded.
   */
  readonly army: Change<'recruited' | 'joined' | 'killed' | 'wentOver' | 'deserted' | 'disbanded'>;
  readonly levels: Readonly<
    Record<'welfare' | 'culture' | 'training', { readonly before: number; readonly after: number }>
  >;
}

const total = (numbers: Iterable<number>): number => {
  let sum = 0;
  for (const number of numbers) sum += number;
  return sum;
};

/** What `turn` changed in the player's country, from `played`, the state they ended it in. */
export function turnChanges(played: GameState, turn: Turn): TurnChanges {
  const { country } = played;
  const held = (state: GameState) =>
    new Set(Object.keys(state.ownership).filter((region) => state.ownership[region] === country));
  const was = held(played);
  const now = held(turn.state);
  return {
    treasury: {
      before: played.countries[country]?.treasury ?? 0,
      after: turn.state.countries[country]?.treasury ?? 0,
      causes: {
        budget: turn.paid?.income ?? 0,
        recruits: 0 - total(Object.values(played.recruits)) * ARMY.recruitPrice,
        forts: 0 - fortifyingCost(played),
        joined: total(joinedTo(country, turn).map(({ coins }) => coins)),
      },
    },
    population: peopleChange(played, turn, was, now),
    army: armyChange(played, turn),
    levels: {
      welfare: levelChange(played, turn, 'welfare'),
      culture: levelChange(played, turn, 'culture'),
      training: levelChange(played, turn, 'training'),
    },
  };
}

function levelChange(
  { country, countries }: GameState,
  { state }: Turn,
  level: keyof TurnChanges['levels'],
): { before: number; after: number } {
  return {
    before: countries[country]?.[level] ?? 0,
    after: state.countries[country]?.[level] ?? 0,
  };
}

function peopleChange(
  { country, population, recruits, disbanding }: GameState,
  { state, risings, rebelBattles, growth }: Turn,
  was: ReadonlySet<RegionId>,
  now: ReadonlySet<RegionId>,
): TurnChanges['population'] {
  const before = (region: RegionId) => population[region] ?? 0;
  const after = (region: RegionId) => state.population[region] ?? 0;
  const grown = (region: RegionId) => growth[region] ?? 0;
  const drafted = (region: RegionId) => (recruits[region] ?? 0) - (disbanding[region] ?? 0);
  const kept = [...was].filter((region) => now.has(region));
  const lost = [...was].filter((region) => !now.has(region));
  const rebels = total(
    [...risings.map((rising) => ({ ...rising, wentOver: 0 })), ...rebelBattles]
      .filter(({ attacker, region }) => attacker !== country && was.has(region) && now.has(region))
      .map(({ attackers, wentOver }) => attackers - wentOver),
  );
  return {
    before: total([...was].map(before)),
    after: total([...now].map(after)),
    causes: {
      growth: total([...now].map(grown)),
      gained: total(
        [...now]
          .filter((region) => !was.has(region))
          .map((region) => after(region) - grown(region)),
      ),
      lost: 0 - total(lost.map((region) => before(region) - drafted(region))),
      // What the kept regions tell, since the turn does not say where its deserters went home.
      army:
        total(kept.map((region) => after(region) - grown(region) - before(region))) +
        rebels -
        total(lost.map(drafted)),
      rebels: 0 - rebels,
    },
  };
}

/** The countries that joined `country` as `turn` ended. */
const joinedTo = (country: CountryId, { joinings }: Turn): readonly Joining[] =>
  joinings.filter(({ to }) => to === country);

function armyChange(played: GameState, turn: Turn): TurnChanges['army'] {
  const { state, battles, risings, rebelBattles, handed, deserters } = turn;
  const { country, recruits, disbanding } = played;
  const people = [...risings, ...rebelBattles];
  // Each of several attackers of a garrison tells all of its losses, which count once.
  const besieged = new Map(
    battles.filter(({ defender }) => defender === country).map((battle) => [battle.region, battle]),
  );
  const defended = [...besieged.values(), ...people.filter(({ defender }) => defender === country)];
  const attacked = battles.filter(({ attacker }) => attacker === country);
  // So does each of several attackers of a region the player guards.
  const guarded = new Map(
    battles.flatMap(({ region, guards = [] }) =>
      guards.filter((guard) => guard.country === country).map((guard) => [region, guard]),
    ),
  );
  /** Those who won a region for the player, or one the player was given back. */
  const joined: readonly Battle[] = [
    ...people.filter(({ attacker, captured }) => attacker === country && captured),
    ...rebelBattles.filter(({ defender, returned }) => defender === country && returned),
  ];
  const before = countryTotals(played, country).army;
  const after = countryTotals(state, country).army;
  const causes = {
    recruited: total(Object.values(recruits)),
    joined:
      total(joined.map(({ attackersLeft }) => attackersLeft)) +
      total(joinedTo(country, turn).map(({ soldiers }) => soldiers)) +
      total(handed.filter(({ to }) => to === country).map(({ soldiers }) => soldiers)),
    killed:
      total(attacked.map(({ attackers, attackersLeft }) => attackersLeft - attackers)) +
      total(defended.map(({ defenders, defendersLeft }) => defendersLeft - defenders)) +
      total([...guarded.values()].map(({ soldiers, left }) => left - soldiers)),
    wentOver:
      0 -
      total(
        rebelBattles.filter(({ defender }) => defender === country).map(({ wentOver }) => wentOver),
      ),
    deserted: 0 - deserters,
    disbanded: 0 - total(Object.values(disbanding)),
  };
  // The armies abroad of a country that has lost its last region are lost with it.
  const stranded = isDefeated(state) ? after - before - total(Object.values(causes)) : 0;
  return { before, after, causes: { ...causes, killed: causes.killed + stranded } };
}
