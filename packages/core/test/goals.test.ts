import { describe, expect, it } from 'vitest';

import { goalsAfter, GOAL_TURNS } from '../src/goals.ts';
import { endTurn, fromSave, toSave } from '../src/index.ts';
import type { CountryId, Declaration, GameState, Goal, RegionId, War } from '../src/index.ts';
import type { Dice } from '../src/random.ts';
import { against, alps, frugalGame, loaded, rhine, seeing } from './worlds.ts';

const TURN = 20;
/** Germany, France the player beside it, at war with Switzerland for `goals`, as it knows all armies. */
const game = (
  goals: War['goals'],
  army: Readonly<Record<RegionId, number>> = {},
  changes: Partial<GameState> = {},
): GameState => {
  const start = frugalGame(alps, 'FRA', 7);
  const wars: War[] = [{ sides: ['CHE', 'DEU'], calmSince: 2, ...(goals && { goals }) }];
  const state = { ...start, turn: TURN, wars, army: { ...start.army, ...army }, ...changes };
  return seeing(state, 'DEU', 'CHE', 'ITA');
};
/** What `country` fights Switzerland or Germany for after a turn of `attacks`, from `before`. */
const goalOf = (
  state: GameState,
  country: CountryId,
  {
    dice = loaded(0),
    attacks = [],
    before = state,
  }: { dice?: Dice; attacks?: Declaration[]; before?: Pick<GameState, 'ownership'> } = {},
): Goal | undefined => goalsAfter(before, state, alps, dice, attacks)[0]?.goals?.[country];
const onBasel: Declaration = { country: 'DEU', enemy: 'CHE' };
/** Baden may take Basel, whose 5,000 are worth 9,375. */
const strong = { baden: 60_000 };
const basel = { region: 'basel', since: TURN };

describe('the goal of a war', () => {
  it('is a region the country could take, of who begins the war', () => {
    expect(goalOf(game(undefined, strong), 'DEU', { attacks: [onBasel] })).toEqual(basel);
    expect(goalOf(game(undefined), 'DEU', { attacks: [onBasel] })).toEqual({ over: TURN });
  });

  it('is chosen by the people, the odds and whose land it is', () => {
    const ownership = { ...game(undefined).ownership, saarland: 'CHE', lorraine: 'CHE' };
    const army = { baden: 200_000, basel: 10, saarland: 10 };
    const chosen = (roll: number, changes: Partial<GameState> = {}) =>
      goalOf(game(undefined, army, { ownership, ...changes }), 'DEU', {
        dice: loaded(roll),
        attacks: [onBasel],
      });
    // Saarland has 1M people and likes Germany best, which counts three times; Basel has 2M.
    expect(chosen(0.55)).toEqual({ region: 'saarland', since: TURN });
    expect(chosen(0.65)).toEqual(basel);
    const attitudes = { ...game(undefined).attitudes, saarland: { CHE: 50 } };
    expect(chosen(0.35, { attitudes })).toEqual(basel);
  });

  it('is set by one attacked as it hopes for victory', () => {
    const attacked = (baden: number, roll: number) =>
      goalOf(game(undefined, { baden, saarland: 0 }), 'DEU', {
        dice: loaded(roll),
        attacks: [{ country: 'CHE', enemy: 'DEU' }],
      });
    // Twice as strong as the 5,000 of Switzerland it is sure, and still finds no region to take.
    expect(attacked(40_000, 0.99)).toEqual(basel);
    expect(attacked(10_000, 0.99)).toEqual({ over: TURN });
    expect(attacked(5_000, 0.51)).toEqual({ over: TURN });
  });

  it('goes on to the next region once it is reached, as long as there is one', () => {
    const reached = { DEU: { region: 'saarland', since: 15 } };
    expect(goalOf(game(reached, strong), 'DEU')).toEqual(basel);
    expect(goalOf(game(reached), 'DEU')).toEqual({ over: TURN });
  });

  it('is given up in time, unless the army fights for it', () => {
    const since = (turn: number, changes: Partial<GameState> = {}) =>
      goalOf(game({ DEU: { region: 'basel', since: turn } }, strong, changes), 'DEU');
    const late = TURN - GOAL_TURNS;

    expect(since(late + 1)).toEqual({ region: 'basel', since: late + 1 });
    expect(since(late)).toEqual({ over: TURN });
    expect(since(late, { abroad: { basel: { DEU: 10 } } })).toEqual({
      region: 'basel',
      since: late,
    });
  });

  it('gives way to another after that by the hope left', () => {
    const ownership = { ...game(undefined).ownership, piedmont: 'CHE', saarland: 'CHE' };
    const tried = { DEU: { region: 'basel', since: TURN - GOAL_TURNS } };
    const after = (roll: number, baden: number) =>
      goalOf(
        game(tried, { baden, saarland: 10, basel: 10_000, piedmont: 0 }, { ownership }),
        'DEU',
        {
          dice: loaded(roll, 0),
        },
      );
    const saarland = { region: 'saarland', since: TURN };

    // As strong as Switzerland by half a chance, and twice as strong surely.
    expect(after(0.45, 10_010)).toEqual(saarland);
    expect(after(0.55, 10_010)).toEqual({ over: TURN });
    expect(after(0.99, 20_100)).toEqual(saarland);
  });

  it('is a region the enemy took this turn, for one without a goal that may take it back', () => {
    const over = { DEU: { over: 9 } };
    const before = game(over);
    const ownership = { ...before.ownership, saarland: 'CHE' };
    const lost = (baden: number, saarland: number) =>
      goalOf(game(over, { baden, saarland }, { ownership }), 'DEU', { before });

    expect(lost(40_000, 1_000)).toEqual({ region: 'saarland', since: TURN });
    expect(lost(1_000, 90_000)).toEqual({ over: 9 });
    // Lost earlier, it is not a goal any more.
    expect(goalOf(game(over, { baden: 40_000, saarland: 1_000 }, { ownership }), 'DEU')).toEqual({
      over: 9,
    });
  });

  it('is the war of the ally for a helper, to its end', () => {
    const helping = { DEU: { ally: 'ITA' } };
    const fighting = game(helping, strong);
    const italy: War = { sides: ['CHE', 'ITA'], calmSince: 2 };

    expect(goalOf({ ...fighting, wars: [...fighting.wars, italy] }, 'DEU')).toEqual({
      ally: 'ITA',
    });
    expect(goalOf(fighting, 'DEU')).toEqual({ over: TURN });
  });

  it('is nothing of the player, nor of a war from a build before the goals', () => {
    const state = { ...game(undefined, strong), country: 'DEU' };
    expect(goalOf(state, 'DEU', { attacks: [onBasel] })).toBeUndefined();
    expect(goalsAfter(state, game(undefined, strong), alps, against(), [])).toEqual(
      game(undefined).wars,
    );
  });
});

describe('a turn of a war with goals', () => {
  it('keeps them through a save', () => {
    const wars: War[] = [
      {
        ...{ sides: ['CHE', 'DEU'], calmSince: 2 },
        goals: { CHE: { over: 3 }, DEU: { region: 'basel', since: 3 } },
      },
      { sides: ['DEU', 'FRA'], calmSince: 2, goals: { DEU: { ally: 'CHE' } } },
    ];
    const state = { ...frugalGame(rhine, 'FRA', 7), turn: 4, wars };

    expect(fromSave(rhine, JSON.parse(JSON.stringify(toSave(state))))).toEqual(state);
  });

  it('ends in peace once the region is taken and no other is open', () => {
    // Switzerland holds Basel alone; with it gone the country is, so Germany is after Saarland.
    const ownership = { ...game(undefined).ownership, saarland: 'CHE' };
    const start = game(
      { CHE: { over: 2 }, DEU: { region: 'saarland', since: 15 } },
      { baden: 30_000, saarland: 100, basel: 900_000 },
      { ownership },
    );
    let state = start;
    for (let turn = 0; turn < 12 && state.wars.length > 0; turn++)
      state = endTurn(state, alps).state;

    expect(state.ownership['saarland']).toBe('DEU');
    expect(state.ownership['basel']).toBe('CHE');
    expect(state.wars).toEqual([]);
  });
});
