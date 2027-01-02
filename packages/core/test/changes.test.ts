import { describe, expect, it } from 'vitest';

import {
  ARMY,
  availableSoldiers,
  disbandable,
  endTurn,
  FORT_PRICE,
  fortify,
  freeTreasury,
  giveOrder,
  nextFort,
  orderTargets,
  ownSoldiers,
  recruitable,
  setDisbanding,
  setRecruitment,
  turnChanges,
} from '../src/index.ts';
import type { GameState, Turn, TurnChanges, World } from '../src/index.ts';
import { Dice, shuffle } from '../src/random.ts';
import { france, frugalGame, funds, rhine, seeing } from './worlds.ts';

/** What a turn played from `state` changed, and the turn. */
const played = (state: GameState, world: World = france) => {
  const turn = endTurn(state, world);
  return { turn, changes: turnChanges(state, turn) };
};

/** What of each change its causes leave untold; the people to a thousandth. */
const untold = ({ treasury, population, army }: TurnChanges) =>
  [treasury, population, army].map(({ before, after, causes }) => {
    const told = Object.values(causes).reduce((sum, value) => sum + value, 0);
    return Math.round(Math.abs(after - before - told) * 1_000);
  });

/** France's game with coins to spend, every garrison of Germany too weak to attack. */
const rich = (): GameState => {
  const start = frugalGame(france, 'FRA', 7);
  return {
    ...start,
    countries: { FRA: funds(50_000_000), DEU: funds(0) },
    army: { ...start.army, normandy: 60_000, bavaria: 1_000 },
  };
};

/** France's game on turn 3 with Normandy, whose people like France alone, in Germany's hands. */
const occupied = (player: string, garrison: number): GameState => {
  const start = frugalGame(france, player, 7);
  return {
    ...start,
    turn: 3,
    countries: { FRA: funds(0), DEU: { ...funds(0), reputation: -10 } },
    ownership: { ...start.ownership, normandy: 'DEU' },
    army: { ...start.army, normandy: garrison },
    rebelling: { normandy: 'FRA' },
  };
};

/** The first turn of `state`, over the seeds, whose rebellion `fits`, and what it changed. */
const rebellion = (state: GameState, fits: (turn: Turn) => boolean) => {
  for (let seed = 1; seed < 400; seed++) {
    const { turn, changes } = played({ ...state, seed });
    const [battle] = turn.rebelBattles;
    if (battle && fits(turn)) return { battle, turn, changes };
  }
  throw new Error('no seed gives such a turn');
};

describe('turnChanges', () => {
  it('tells what the orders of the player cost, and whom they took from the people or sent home', () => {
    const orders = fortify(
      setDisbanding(setRecruitment(rich(), 'brittany', 2_000), 'normandy', 500),
      'normandy',
    );
    const { turn, changes } = played(orders);

    expect(changes.treasury).toEqual({
      before: 50_000_000,
      after: turn.state.countries['FRA']?.treasury,
      causes: {
        budget: turn.paid?.income,
        recruits: -2_000 * ARMY.recruitPrice,
        forts: -FORT_PRICE,
        joined: 0,
      },
    });
    expect(changes.army.causes).toMatchObject({ recruited: 2_000, disbanded: -500, killed: 0 });
    expect(changes.population.causes.army).toBeCloseTo(-1_500, 6);
    expect(untold(changes)).toEqual([0, 0, 0]);
  });

  it('tells a region captured: its people, and the soldiers it cost', () => {
    const { turn, changes } = played(
      giveOrder(rich(), france, { from: 'normandy', to: 'bavaria', size: 50_000 }),
    );
    const [battle] = turn.battles;
    if (!battle?.captured) throw new Error('Bavaria was not captured');
    const {
      bavaria = 0,
      normandy = 0,
      brittany = 0,
      corsica = 0,
      alsace = 0,
    } = turn.state.population;
    const after = bavaria + normandy + brittany + corsica + alsace;
    const grown = Object.values(turn.growth).reduce((sum, people) => sum + people, 0);

    // Germany's partisans rise in its last region, and cost the garrison some more.
    const [rising] = turn.risings;
    if (!rising) throw new Error('Nobody rose in Bavaria');
    expect(changes.army.causes.killed).toBe(
      battle.attackersLeft - 50_000 + rising.defendersLeft - rising.defenders,
    );
    const { gained, lost, growth } = changes.population.causes;
    expect(gained).toBeCloseTo(13_100_000 - rising.attackers, 3);
    expect(changes.population.after).toBeCloseTo(after, 3);
    expect(lost).toBe(0);
    expect(growth).toBeCloseTo(grown, 3);
    expect(untold(changes)).toEqual([0, 0, 0]);
  });

  it('tells a region lost with the recruits it had just given', () => {
    const start = frugalGame(france, 'FRA', 7);
    const attacked: GameState = {
      ...start,
      turn: 2,
      countries: { FRA: funds(1_000_000), DEU: funds(0) },
      army: { ...start.army, normandy: 10, bavaria: 500_000 },
      wars: [{ sides: ['DEU', 'FRA'], calmSince: 1 }],
    };
    const { turn, changes } = played(setRecruitment(seeing(attacked, 'DEU'), 'normandy', 100));

    expect(turn.state.ownership['normandy']).toBe('DEU');
    expect(changes.army.causes).toMatchObject({ recruited: 100, killed: -110 });
    expect(changes.population.causes.lost).toBe(-3_300_000 + 100);
    expect(changes.population.causes.army).toBeCloseTo(-100, 3);
    expect(untold(changes)).toEqual([0, 0, 0]);
  });

  it('counts the partisans who won a region back in the turn it was lost as gone to the army, not to rebels', () => {
    const start = frugalGame(france, 'FRA', 7);
    // Half of Bavaria's garrison takes Normandy and is no match for the 3,300 who rise there.
    const attacked = seeing(
      {
        ...start,
        turn: 2,
        countries: { FRA: funds(0), DEU: funds(0) },
        army: { ...start.army, normandy: 10, bavaria: 4_000 },
        wars: [{ sides: ['DEU', 'FRA'], calmSince: 1 }],
      },
      'DEU',
    );
    const { turn, changes } = played(attacked);
    const [rising] = turn.risings;

    expect(turn.battles).toMatchObject([{ region: 'normandy', captured: true }]);
    expect(rising).toMatchObject({ region: 'normandy', attacker: 'FRA', captured: true });
    expect(changes.army.causes).toMatchObject({ joined: rising?.attackersLeft, killed: -10 });
    expect(changes.population.causes).toMatchObject({ rebels: 0, gained: 0, lost: 0 });
    expect(changes.population.causes.army).toBeCloseTo(-(rising?.attackers ?? 0), 3);
    expect(untold(changes)).toEqual([0, 0, 0]);
  });

  it('sends the deserters back to the people, whose upkeep the budget leaves out', () => {
    const start = rich();
    const { turn, changes } = played({
      ...start,
      countries: { ...start.countries, FRA: funds(0) },
      army: { ...start.army, normandy: 1_000_000 },
    });

    expect(turn.deserters).toBeGreaterThan(0);
    expect(changes.army.causes.deserted).toBe(-turn.deserters);
    expect(changes.population.causes.army).toBeCloseTo(turn.deserters, 3);
    expect(changes.treasury).toMatchObject({ before: 0, after: 0, causes: { budget: 0 } });
    expect(untold(changes)).toEqual([0, 0, 0]);
  });

  it('counts the deserters of a region just captured among its people', () => {
    const start = rich();
    const { turn, changes } = played(
      giveOrder(
        {
          ...start,
          countries: { ...start.countries, FRA: funds(0) },
          army: { ...start.army, normandy: 4_000_000 },
        },
        france,
        { from: 'normandy', to: 'bavaria', size: 2_000_000 },
      ),
    );

    expect(turn.state.ownership['bavaria']).toBe('FRA');
    const back = changes.population.causes.army;
    expect(back).toBeGreaterThan(0);
    expect(back).toBeLessThan(turn.deserters);
    expect(changes.population.causes.gained).toBeGreaterThan(13_100_000);
    expect(untold(changes)).toEqual([0, 0, 0]);
  });

  it('tells the soldiers and the people a rebellion against the player takes, put down or won', () => {
    const down = rebellion(occupied('DEU', 50_000), (turn) => !turn.rebelBattles[0]?.captured);
    const militia = down.battle.attackers - down.battle.wentOver;
    expect(down.changes.army.causes).toMatchObject({
      wentOver: -down.battle.wentOver,
      killed: down.battle.defendersLeft - down.battle.defenders,
      joined: 0,
    });
    expect(down.changes.population.causes).toMatchObject({ rebels: -militia, lost: 0 });
    expect(untold(down.changes)).toEqual([0, 0, 0]);

    const won = rebellion(
      occupied('DEU', 1_000),
      (turn) => turn.state.ownership['normandy'] === 'FRA',
    );
    expect(won.changes.population.causes).toMatchObject({ rebels: 0, lost: -3_300_000 });
    expect(won.changes.army.causes.joined).toBe(0);
    expect(untold(won.changes)).toEqual([0, 0, 0]);
  });

  it('counts the rebels of a region given back to the player as soldiers who joined', () => {
    const { battle, changes } = rebellion(
      occupied('DEU', 1_000),
      (turn) => turn.rebelBattles[0]?.returned === true,
    );

    expect(changes.army.causes.joined).toBe(battle.attackersLeft);
    expect(changes.population.causes).toMatchObject({ lost: 0, gained: 0 });
    expect(untold(changes)).toEqual([0, 0, 0]);
  });

  it('tells a region its rebels won for the player, with the rebels as its garrison', () => {
    const { battle, changes } = rebellion(
      occupied('FRA', 1_000),
      (turn) => turn.state.ownership['normandy'] === 'FRA',
    );

    expect(changes.army.causes).toMatchObject({ joined: battle.attackersLeft, killed: 0 });
    expect(changes.population.causes.gained).toBeGreaterThan(3_000_000);
    expect(untold(changes)).toEqual([0, 0, 0]);
  });

  it('gives each level before the turn and after it', () => {
    const start = rich();
    const state = {
      ...start,
      turn: 2,
      countries: {
        ...start.countries,
        FRA: { ...funds(0), welfare: 50, culture: 20, training: 30 },
      },
    };
    const { turn, changes } = played(state);
    const { welfare, culture, training } = turn.state.countries['FRA'] ?? funds(0);

    expect(changes.levels).toEqual({
      welfare: { before: 50, after: welfare },
      culture: { before: 20, after: culture },
      training: { before: 30, after: training },
    });
  });

  it('leaves nothing untold over the turns of whole games, whatever happens in them', () => {
    const seen = new Set<string>();
    for (const [world, country] of [
      [france, 'FRA'],
      [france, 'DEU'],
      [rhine, 'FRA'],
      [rhine, 'CHE'],
    ] as const) {
      for (let seed = 1; seed <= 6; seed++) {
        const dice = new Dice(seed);
        const start = frugalGame(world, country, seed);
        // Strong enough to win some of its battles.
        let state: GameState = {
          ...start,
          army: Object.fromEntries(
            Object.entries(start.army).map(([region, size]) => [
              region,
              holds(start, region) ? size * 5 : size,
            ]),
          ),
        };
        for (let count = 0; count < 80; count++) {
          state = withOrders(state, world, dice);
          const { turn, changes } = played(state, world);
          expect(untold(changes), `turn ${String(state.turn)}, seed ${String(seed)}`).toEqual([
            0, 0, 0,
          ]);
          // The sum of the people cannot fail, since those gone to the army are what is left of it.
          const { recruited, disbanded } = changes.army.causes;
          const rose = turn.risings
            .filter(
              ({ region, attacker }) =>
                attacker === country && holds(state, region) && holds(turn.state, region),
            )
            .reduce((sum, { attackers }) => sum + attackers, 0);
          const back = changes.population.causes.army + recruited + disbanded + rose;
          expect(back).toBeGreaterThan(-0.001);
          expect(back).toBeLessThan(turn.deserters + 0.001);
          for (const { causes } of [changes.treasury, changes.population, changes.army]) {
            for (const [cause, value] of Object.entries(causes)) if (value !== 0) seen.add(cause);
          }
          state = turn.state;
        }
      }
    }
    // Or the games would prove less than they claim.
    expect([...seen].sort()).toEqual(
      expect.arrayContaining(['army', 'budget', 'gained', 'growth', 'killed', 'lost', 'recruited']),
    );
  });
});

const holds = (state: GameState, region: string) => state.ownership[region] === state.country;

/** `state` with orders drawn by `dice`: recruits, forts, soldiers sent home and marches anywhere. */
function withOrders(state: GameState, world: World, dice: Dice): GameState {
  const own = Object.keys(state.ownership).filter(
    (region) => holds(state, region) || ownSoldiers(state, region) > 0,
  );
  return own.reduce((next, region) => {
    // An army abroad only marches.
    const roll = holds(state, region) ? dice.roll() : 0.45 + 0.55 * dice.roll();
    const some = (most: number) => Math.floor(dice.roll() * (most + 1));
    if (roll < 0.25) {
      return setRecruitment(next, region, some(Math.min(20_000, recruitable(next, region))));
    }
    if (roll < 0.35) {
      const price = nextFort(next, region)?.price ?? Infinity;
      return price <= freeTreasury(next) ? fortify(next, region) : next;
    }
    if (roll < 0.45) return setDisbanding(next, region, some(disbandable(next, region) / 10));
    const [to] = shuffle([...orderTargets(next, world, region)], dice);
    const size = Math.ceil(availableSoldiers(next, region) / 2);
    return roll < 0.8 && to !== undefined && size > 0
      ? giveOrder(next, world, { from: region, to, size })
      : next;
  }, state);
}
