import { describe, expect, it } from 'vitest';

import {
  armiesAbroad,
  armyUpkeep,
  budget,
  countryTotals,
  endTurn,
  fromSave,
  handOver,
  giveOrder,
  isContested,
  isFighting,
  knownArmiesAbroad,
  knownGarrison,
  makePeace,
  newGame,
  recordTurn,
  replay,
  startRecord,
  toSave,
} from '../src/index.ts';
import type { GameState } from '../src/index.ts';
import { homeward } from '../src/abroad.ts';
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

  it('fight only where they stand and are at war with the holder', () => {
    const german: GameState = { ...invaded, abroad: { alsace: { DEU: 5_000 } } };

    expect(isFighting(german, 'alsace', 'DEU')).toBe(true);
    // Switzerland is at war with France too, and has nobody there.
    expect(isFighting(german, 'alsace', 'CHE')).toBe(false);
    expect(isFighting({ ...german, wars: [] }, 'alsace', 'DEU')).toBe(false);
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
    const baden: GameState = {
      ...still,
      army: { ...still.army, baden: 10_000 },
      abroad: { baden: { FRA: 15_000 } },
    };

    // 15,000 against a worth of 18,750: each side loses 4,218.75.
    expect(endTurn(baden, rhine).state.abroad).toEqual({ baden: { FRA: 10_781 } });
    expect(endTurn(start, rhine).state.abroad).toEqual({});
  });

  it('desert with the garrisons of a country that cannot pay, for the people of its nearest region', () => {
    const { state, deserters, growth } = endTurn(
      {
        ...still,
        country: 'DEU',
        army: { ...still.army, alsace: 400_000, saarland: 750_000, baden: 700_000 },
        abroad: { alsace: { DEU: 500_000 } },
      },
      rhine,
    );
    const lost = (before: number, after = 0) => before - after;
    // The battle for Alsace, whose garrison is worth 750,000, has cost it 156,250.
    const abroad = lost(343_750, state.abroad['alsace']?.['DEU']);
    const saarland = lost(750_000, state.army['saarland']);
    const baden = lost(700_000, state.army['baden']);

    expect(abroad / 343_750).toBeCloseTo(deserters / 1_793_750, 4);
    expect(abroad + saarland + baden).toBe(deserters);
    expect(state.population['saarland']).toBeCloseTo(
      1_000_000 + saarland + abroad + (growth['saarland'] ?? 0),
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
          army: { ...still.army, baden: 1_500 },
          wars: [{ sides: ['CHE', 'DEU'], calmSince: 1 }],
          abroad: { baden: { CHE: 2_000 } },
        },
        rhine,
      ),
    ).find(({ peace, battles }) => peace.length > 0 && battles[0]?.goesOn);

    expect(peaceful?.state.abroad).toEqual({});
    expect(peaceful?.state.army['basel']).toBe(1_398);
  });
});

describe('the armies abroad and what the player does within a turn', () => {
  const calm: GameState = {
    ...invaded,
    turn: 4,
    wars: invaded.wars.map((war) => ({ ...war, calmSince: 2 })),
    abroad: { alsace: { CHE: 2_000 }, saarland: { FRA: 700 } },
  };
  const played = (state: GameState) => endTurn(state, rhine).state;

  it('stay where they are as the player makes peace, fighting no more, until the turn ends', () => {
    const peace = makePeace(calm, 'DEU');

    expect(peace.abroad).toEqual(calm.abroad);
    expect(peace.army).toEqual(calm.army);
    expect(isContested(peace, 'saarland')).toBe(false);
    expect(isContested(peace, 'alsace')).toBe(true);
    expect(played(peace).abroad['saarland']).toBeUndefined();
    expect(countryTotals(peace, 'FRA').army).toBe(13_700);
  });

  it('fight on where the player breaks the peace in its own turn', () => {
    const invadedByGermany: GameState = {
      ...calm,
      wars: [{ sides: ['DEU', 'FRA'], calmSince: 2 }],
      abroad: { alsace: { DEU: 15_000 } },
    };
    const peace = makePeace(invadedByGermany, 'DEU');
    const broken = giveOrder(peace, rhine, { from: 'lorraine', to: 'saarland', size: 1 });

    expect(played(peace).abroad).toEqual({});
    expect(played(broken).abroad).toEqual({ alsace: { DEU: 10_781 } });
  });

  it('go home to the same region in whatever order the player makes two peaces', () => {
    const germany = makePeace(makePeace(calm, 'DEU'), 'CHE');
    const switzerland = makePeace(makePeace(calm, 'CHE'), 'DEU');

    expect(played(germany)).toEqual(played(switzerland));
    expect(played(germany).army['alsace']).toBe(10_700);
  });

  it('go home to the same region whether the player gives a region back before a peace or after it', () => {
    const joined: GameState = {
      ...calm,
      wars: [{ sides: ['DEU', 'FRA'], calmSince: 2 }],
      joined: { alsace: 'CHE' },
      abroad: { saarland: { FRA: 700 } },
    };
    const first = makePeace(handOver(joined, rhine, 'alsace', 'CHE'), 'DEU');
    const last = handOver(makePeace(joined, 'DEU'), rhine, 'alsace', 'CHE');

    expect(played(first)).toEqual(played(last));
    expect(countryTotals(played(first), 'FRA').army).toBe(3_700);
  });

  it('replay as they were played', () => {
    const peaceful = makePeace(makePeace(calm, 'DEU'), 'CHE');
    const ended = played(peaceful);
    const record = recordTurn(startRecord(calm, 'test'), peaceful, ended);
    const [part] = record.parts;

    expect(part && [...replay(rhine, part)].map(({ turn }) => turn.state)).toEqual([ended]);
  });

  it('load from a save made between a peace and the end of the turn', () => {
    const peace = makePeace(calm, 'DEU');

    expect(fromSave(rhine, toSave(peace))?.abroad).toEqual(calm.abroad);
  });
});
