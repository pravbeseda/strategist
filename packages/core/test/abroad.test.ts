import { describe, expect, it } from 'vitest';

import {
  armiesAbroad,
  armyUpkeep,
  budget,
  countryTotals,
  endTurn,
  giveBack,
  isContested,
  knownArmiesAbroad,
  knownGarrison,
  makePeace,
  newGame,
} from '../src/index.ts';
import type { GameState } from '../src/index.ts';
import { homeward } from '../src/abroad.ts';
import { sidesOf } from '../src/game.ts';
import { depth, frugalGame, funds, rhine, seeing } from './worlds.ts';

const start = frugalGame(rhine, 'FRA', 7);
/** Germany at war with France and Switzerland, 5,000 of its soldiers in Alsace beside 2,000 Swiss. */
const invaded: GameState = {
  ...start,
  wars: [
    { sides: ['CHE', 'FRA'], calmSince: 1 },
    { sides: ['DEU', 'FRA'], calmSince: 1 },
  ],
  abroad: { alsace: { DEU: 5_000, CHE: 2_000 } },
};

describe('the armies in a region', () => {
  it('are none at the start', () => {
    expect(newGame(rhine, 'FRA', 7).abroad).toEqual({});
    expect(isContested(start, 'alsace')).toBe(false);
    expect(armiesAbroad(start, 'alsace')).toEqual({});
  });

  it("are those of others beside its holder's", () => {
    expect(isContested(invaded, 'alsace')).toBe(true);
    expect(isContested(invaded, 'baden')).toBe(false);
    expect(armiesAbroad(invaded, 'alsace')).toEqual({ DEU: 5_000, CHE: 2_000 });
  });

  it('count in the army of their country and its upkeep', () => {
    expect(countryTotals(invaded, 'DEU')).toEqual({ population: 3_800_000, army: 43_000 });
    expect(countryTotals(invaded, 'FRA').army).toBe(13_000);
    expect(budget(invaded, rhine, 'DEU').upkeep).toBe(armyUpkeep(43_000, 3_800_000));
  });

  it('are known to the holder and to whoever fights there', () => {
    expect(knownArmiesAbroad(invaded, 'alsace')).toEqual({ DEU: 5_000, CHE: 2_000 });
    expect(knownArmiesAbroad({ ...invaded, country: 'CHE' }, 'alsace')).toEqual({
      DEU: 5_000,
      CHE: 2_000,
    });
    expect(knownGarrison({ ...invaded, country: 'CHE' }, 'alsace')).toEqual({ soldiers: 10_000 });
  });

  it('are known to another country only while its spies see the garrison', () => {
    const elsewhere: GameState = {
      ...invaded,
      country: 'CHE',
      abroad: { alsace: { DEU: 5_000 } },
    };

    expect(knownArmiesAbroad(elsewhere, 'alsace')).toBeUndefined();
    expect(knownArmiesAbroad(seeing(elsewhere, 'CHE'), 'alsace')).toEqual({ DEU: 5_000 });
    expect(
      knownArmiesAbroad(
        { ...elsewhere, turn: 3, intel: { CHE: { alsace: { turn: 2, soldiers: 1 } } } },
        'alsace',
      ),
    ).toBeUndefined();
    expect(knownArmiesAbroad(elsewhere, 'baden')).toEqual({});
  });
});

describe('homeward', () => {
  it('leaves an army at war with the holder where it is', () => {
    expect(homeward(invaded, rhine)).toEqual({ army: invaded.army, abroad: invaded.abroad });
  });

  it('joins the garrison of a region its own country holds', () => {
    const won = { ...invaded, ownership: { ...invaded.ownership, alsace: 'DEU' } };
    const { army, abroad } = homeward(won, rhine);

    // Germany and Switzerland are at peace, so the Swiss leave for Basel.
    expect(army).toEqual({ ...start.army, alsace: 15_000, basel: 26_000 });
    expect(abroad).toEqual({});
  });

  it('sends an army at peace with the holder to the largest garrison next to it', () => {
    const { army, abroad } = homeward({ ...invaded, wars: invaded.wars.slice(0, 1) }, rhine);

    expect(army).toEqual({ ...start.army, baden: 35_000 });
    expect(abroad).toEqual({ alsace: { CHE: 2_000 } });
  });

  it('prefers a region that is not fought for itself', () => {
    const { army } = homeward(
      {
        ...invaded,
        wars: [{ sides: ['CHE', 'DEU'], calmSince: 1 }],
        abroad: { alsace: { DEU: 5_000 }, baden: { CHE: 1_000 } },
      },
      rhine,
    );

    expect(army).toEqual({ ...start.army, saarland: 13_000 });
  });

  it('sends one with no region of its country next to it to the nearest', () => {
    const far = {
      ...frugalGame(depth, 'FRA', 7),
      ownership: {
        alsace: 'FRA',
        baden: 'FRA',
        palatinate: 'FRA',
        swabia: 'FRA',
        franconia: 'DEU',
        heligoland: 'DEU',
      },
      abroad: { alsace: { DEU: 500 } },
    };

    expect(homeward(far, depth).army).toEqual({ ...far.army, franconia: 507 });
  });

  it('sends one no way leads home for to the first region of its country', () => {
    const cut = {
      ...frugalGame(depth, 'FRA', 7),
      ownership: {
        alsace: 'FRA',
        baden: 'FRA',
        palatinate: 'FRA',
        swabia: 'FRA',
        franconia: 'FRA',
        heligoland: 'DEU',
      },
      abroad: { alsace: { DEU: 500 } },
    };

    expect(homeward(cut, depth).army).toEqual({ ...cut.army, heligoland: 600 });
  });

  it('disbands the army of a country without a region', () => {
    const gone = { ...invaded, ownership: { ...invaded.ownership, basel: 'DEU' } };

    expect(homeward(gone, rhine)).toEqual({
      army: gone.army,
      abroad: { alsace: { DEU: 5_000 } },
    });
  });
});

describe('the armies abroad in endTurn', () => {
  /** Nobody but the armies in Alsace has a soldier to march or a coin to recruit one. */
  const still: GameState = {
    ...invaded,
    army: { alsace: 10_000, lorraine: 0, saarland: 0, baden: 0, basel: 0 },
    countries: { FRA: funds(0), DEU: funds(0), CHE: funds(0) },
  };

  it('stay through a turn, and leave no trace where there are none', () => {
    expect(endTurn(still, rhine).state.abroad).toEqual(invaded.abroad);
    expect(endTurn(start, rhine).state.abroad).toEqual({});
  });

  it('desert with the garrisons of a country that cannot pay, for the people of its nearest region', () => {
    const { state, deserters } = endTurn(
      {
        ...still,
        country: 'DEU',
        army: { ...still.army, saarland: 750_000, baden: 700_000 },
        abroad: { alsace: { DEU: 500_000 } },
      },
      rhine,
    );
    const lost = (before: number, after = 0) => before - after;
    const abroad = lost(500_000, state.abroad['alsace']?.['DEU']);
    const saarland = lost(750_000, state.army['saarland']);
    const baden = lost(700_000, state.army['baden']);

    expect(abroad / 500_000).toBeCloseTo(deserters / 1_950_000, 4);
    expect(abroad + saarland + baden).toBe(deserters);
    expect(state.population['saarland']).toBeCloseTo(
      (1_000_000 + saarland + abroad) * 1.005 ** 0.25,
      3,
    );
  });

  it('go home when the war that brought them ends', () => {
    const peaceful = Array.from({ length: 32 }, (_, seed) =>
      endTurn(
        {
          ...still,
          seed,
          turn: 5,
          wars: [{ sides: ['CHE', 'DEU'], calmSince: 1 }],
          abroad: { baden: { CHE: 2_000 } },
        },
        rhine,
      ),
    ).find(({ peace }) => peace.length > 0);

    expect(peaceful?.state.abroad).toEqual({});
    expect(peaceful?.state.army['basel']).toBe(2_000);
  });
});

describe('the armies abroad and peace', () => {
  const calm = { ...invaded, turn: 3 };

  it('go home from the regions of both as the player makes peace', () => {
    const peace = makePeace(
      { ...calm, abroad: { alsace: { DEU: 5_000, CHE: 2_000 }, baden: { FRA: 700 } } },
      rhine,
      'DEU',
    );

    expect(peace.abroad).toEqual({ alsace: { CHE: 2_000 } });
    expect(peace.army).toEqual({ ...start.army, alsace: 10_700, baden: 35_000 });
  });

  it("let every country's spies see the garrisons they joined", () => {
    const spied: GameState = {
      ...calm,
      countries: { ...calm.countries, FRA: { ...funds(0), espionage: 100 } },
      intel: { FRA: { baden: { turn: 3, soldiers: 30_000 } } },
    };

    expect(knownGarrison(makePeace(spied, rhine, 'DEU'), 'baden')).toEqual({ soldiers: 35_000 });
  });
});

describe('the armies abroad and a region given back', () => {
  it('leave a region whose new holder they are at peace with', () => {
    const joined: GameState = {
      ...start,
      wars: [{ sides: sidesOf('CHE', 'FRA'), calmSince: 1 }],
      joined: { alsace: 'DEU' },
      abroad: { alsace: { CHE: 2_000 } },
    };
    const back = giveBack(joined, rhine, 'alsace');

    expect(back.abroad).toEqual({});
    expect(back.army).toEqual({ ...start.army, basel: 26_000 });
  });
});
