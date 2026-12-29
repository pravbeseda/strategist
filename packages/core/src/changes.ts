import { ARMY } from './army.ts';
import { fortifyingCost } from './game.ts';
import type { GameState } from './game.ts';
import type { RegionId } from './model.ts';
import { growthPerTurn } from './turn.ts';
import type { Battle, Turn } from './turn.ts';

/** A number before a turn and after it, and what moved it: the causes add up to the change. */
export interface Change<Cause extends string> {
  readonly before: number;
  readonly after: number;
  readonly causes: Readonly<Record<Cause, number>>;
}

/** What a turn did to the player's country, each cause above 0 for a gain and below for a loss. */
export interface TurnChanges {
  /** What the budget left the treasury or took from it, and what the orders of the turn cost. */
  readonly treasury: Change<'budget' | 'recruits' | 'forts'>;
  /**
   * The people: their growth, those of the regions won and lost, those who left for the army less
   * those who came back from it, and those who took up arms in the regions the player kept.
   */
  readonly population: Change<'growth' | 'gained' | 'lost' | 'army' | 'rebels'>;
  /**
   * The soldiers: recruited, those of the partisans and rebels who came over with a region, killed,
   * gone over to rebels, deserted and disbanded.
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
      },
    },
    population: peopleChange(played, turn, was, now),
    army: armyChange(played, turn, was, now),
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

/** The part of the people after a turn that grew in it. */
const GROWN = growthPerTurn(1) / (1 + growthPerTurn(1));

function peopleChange(
  { population, recruits, disbanding }: GameState,
  { state, risings, rebelBattles }: Turn,
  was: ReadonlySet<RegionId>,
  now: ReadonlySet<RegionId>,
): TurnChanges['population'] {
  const before = (region: RegionId) => population[region] ?? 0;
  const after = (region: RegionId) => state.population[region] ?? 0;
  const drafted = (region: RegionId) => (recruits[region] ?? 0) - (disbanding[region] ?? 0);
  const kept = [...was].filter((region) => now.has(region));
  const lost = [...was].filter((region) => !now.has(region));
  const rebels = total(
    [
      ...risings.map(({ region, attackers }) => ({ region, militia: attackers })),
      ...rebelBattles.map(({ region, attackers, wentOver }) => ({
        region,
        militia: attackers - wentOver,
      })),
    ].map(({ region, militia }) => (was.has(region) && now.has(region) ? militia : 0)),
  );
  const people = total([...now].map(after));
  return {
    before: total([...was].map(before)),
    after: people,
    causes: {
      growth: people * GROWN,
      gained: total([...now].filter((region) => !was.has(region)).map(after)) * (1 - GROWN),
      lost: 0 - total(lost.map((region) => before(region) - drafted(region))),
      // What the kept regions tell, since the turn does not say where its deserters went home.
      army:
        total(kept.map((region) => after(region) * (1 - GROWN) - before(region))) +
        rebels -
        total(lost.map(drafted)),
      rebels: 0 - rebels,
    },
  };
}

function armyChange(
  { country, army, recruits, disbanding }: GameState,
  { state, battles, risings, rebelBattles, deserters }: Turn,
  was: ReadonlySet<RegionId>,
  now: ReadonlySet<RegionId>,
): TurnChanges['army'] {
  const soldiers = (regions: ReadonlySet<RegionId>, garrisons: GameState['army']) =>
    total([...regions].map((region) => garrisons[region] ?? 0));
  const people = [...risings, ...rebelBattles];
  const defended = [...battles, ...people].filter(({ defender }) => defender === country);
  const attacked = battles.filter(({ attacker }) => attacker === country);
  /** Those who won a region for the player, or one the player was given back. */
  const joined: readonly Battle[] = [
    ...people.filter(({ attacker, captured }) => attacker === country && captured),
    ...rebelBattles.filter(({ defender, returned }) => defender === country && returned),
  ];
  return {
    before: soldiers(was, army),
    after: soldiers(now, state.army),
    causes: {
      recruited: total(Object.values(recruits)),
      joined: total(joined.map(({ attackersLeft }) => attackersLeft)),
      killed:
        total(attacked.map(({ attackers, attackersLeft }) => attackersLeft - attackers)) +
        total(defended.map(({ defenders, defendersLeft }) => defendersLeft - defenders)),
      wentOver:
        0 -
        total(
          rebelBattles
            .filter(({ defender }) => defender === country)
            .map(({ wentOver }) => wentOver),
        ),
      deserted: 0 - deserters,
      disbanded: 0 - total(Object.values(disbanding)),
    },
  };
}
