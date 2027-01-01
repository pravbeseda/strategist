import { describe, expect, it } from 'vitest';

import { aiDeclarations, endTurn, giveBack, giveOrder, orderTargets } from '../src/index.ts';
import {
  ALLIANCE,
  allianceChance,
  allianceOf,
  allianceOfferChance,
  alliancesAfter,
  alliesOf,
  areAllied,
  BETRAYAL_TURNS,
  fromSave,
  isBetrayal,
  leaveAlliance,
  leftThisTurn,
  mayAlly,
  offerAlliance,
  relationsBetween,
  relationsReasons,
  REPUTATION_BETRAYAL_COST,
  toSave,
  TURNS_PER_YEAR,
  warCost,
  withdrawAllianceOffer,
} from '../src/index.ts';
import type { Alliance, CountryId, GameState, Relation } from '../src/index.ts';
import { against, frugalGame, funds, loaded, rhine, seeing, standing } from './worlds.ts';

const TURN = 41;
/** Every two of France, the player, Germany and Switzerland are neighbours; no pair ever met. */
const start: GameState = { ...frugalGame(rhine, 'FRA', 7), turn: TURN };
/** The state with relations of `value`, the years of peace aside, and `extra` between two. */
const between = (
  one: CountryId,
  other: CountryId,
  value: number,
  extra: Partial<Relation> = {},
  state = start,
): GameState => ({
  ...state,
  relations: [
    ...state.relations,
    { ...standing(one, other, value), peaceSince: state.turn, ...extra },
  ],
});
const allied = (since = TURN - 1): { alliance: Alliance } => ({
  alliance: { kind: 'standing', since },
});
const ended = (since: number): { alliance: Alliance } => ({ alliance: { kind: 'ended', since } });
const reputed = (state: GameState, reputations: Record<CountryId, number>): GameState => ({
  ...state,
  countries: {
    ...state.countries,
    ...Object.fromEntries(
      Object.entries(reputations).map(([id, reputation]) => [id, { ...funds(0), reputation }]),
    ),
  },
});
const fighting = (state: GameState, ...sides: [CountryId, CountryId][]): GameState => ({
  ...state,
  wars: sides.map((pair) => ({ sides: pair, calmSince: 2 })),
});
/** Without Alsace, France lies behind Germany for Switzerland. */
const apart = (state: GameState): GameState => ({
  ...state,
  ownership: { ...state.ownership, alsace: 'DEU' },
});
const just = 1e-9;
const { trust, leaves } = ALLIANCE;

describe('allianceChance', () => {
  it('rises with the relations from none where peace and open borders alone lead', () => {
    const at = (value: number) => allianceChance(between('DEU', 'FRA', value), 'DEU', 'FRA');

    expect(trust.from).toBe(35);
    expect([at(-20), at(trust.from), at(42.5), at(trust.full), at(70)]).toEqual([0, 0, 0.5, 1, 1]);
  });

  it('falls with the square of what the reputation of the other is short of', () => {
    const friends = reputed(between('DEU', 'FRA', trust.full), { FRA: -50 });

    expect(allianceChance(friends, 'DEU', 'FRA')).toBe(0.25);
    expect(allianceChance(friends, 'FRA', 'DEU')).toBe(1);
  });
});

describe('mayAlly', () => {
  it('takes neighbours at peace that are no allies yet', () => {
    expect(mayAlly(start, rhine, 'FRA', 'DEU')).toBe(true);
    expect(mayAlly(apart(start), rhine, 'FRA', 'CHE')).toBe(false);
    expect(mayAlly(fighting(start, ['DEU', 'FRA']), rhine, 'FRA', 'DEU')).toBe(false);
    expect(mayAlly(between('DEU', 'FRA', 0, allied()), rhine, 'FRA', 'DEU')).toBe(false);
    expect(mayAlly(between('DEU', 'FRA', 0, ended(TURN - 1)), rhine, 'FRA', 'DEU')).toBe(false);
  });

  it('refuses a country with all the allies it may have, on either side', () => {
    const many = Array.from({ length: ALLIANCE.most }, (_, index) => `A${String(index)}`).reduce(
      (state, ally) => between(ally, 'FRA', 0, allied(), state),
      start,
    );

    expect(alliesOf(many, 'FRA')).toHaveLength(ALLIANCE.most);
    expect(mayAlly(many, rhine, 'FRA', 'DEU')).toBe(false);
    expect(mayAlly(many, rhine, 'DEU', 'FRA')).toBe(false);
    expect(mayAlly(many, rhine, 'DEU', 'CHE')).toBe(true);
  });
});

describe('the offer of an alliance', () => {
  it('waits until the turn ends, and may be taken back', () => {
    const offered = offerAlliance(start, rhine, 'DEU');

    expect(offered.allianceOffers).toEqual(['DEU']);
    expect(offerAlliance(offered, rhine, 'DEU')).toBe(offered);
    expect(withdrawAllianceOffer(offered, 'DEU').allianceOffers).toEqual([]);
    expect(withdrawAllianceOffer(offered, 'CHE')).toBe(offered);
    expect(() => offerAlliance(apart(start), rhine, 'CHE')).toThrow(RangeError);
  });

  it('is certain of one who offered the same', () => {
    const stranger = between('DEU', 'FRA', 0);

    expect(allianceOfferChance(stranger, 'DEU')).toBe(0);
    expect(allianceOfferChance({ ...stranger, allianceOffered: ['DEU'] }, 'DEU')).toBe(1);
  });

  it('is dropped with the last common border of a region given back', () => {
    const joined = {
      ...start,
      ownership: { ...start.ownership, lorraine: 'DEU', saarland: 'FRA' },
      joined: { alsace: 'DEU' },
      allianceOffers: ['CHE', 'DEU'],
      allianceOffered: ['CHE'],
    };
    const given = giveBack(joined, rhine, 'alsace');

    expect(given.allianceOffers).toEqual(['DEU']);
    expect(given.allianceOffered).toEqual([]);
  });
});

describe('leaving an alliance', () => {
  it('ends it at once and sours the relations', () => {
    const allies = between('DEU', 'FRA', 50, { ...allied(1), bond: 10 });
    const left = leaveAlliance(allies, 'DEU');

    expect(areAllied(left, 'FRA', 'DEU')).toBe(false);
    expect(allianceOf(left, 'FRA', 'DEU')).toEqual({ kind: 'ended', since: TURN });
    expect(relationsBetween(left, 'FRA', 'DEU')).toBe(60 - ALLIANCE.leaving);
    expect(leftThisTurn(left)).toEqual(['DEU']);
    expect(leftThisTurn(allies)).toEqual([]);
    expect(() => leaveAlliance(left, 'DEU')).toThrow(RangeError);
  });

  it('leaves a war on the former ally a betrayal for a while', () => {
    const betrayed = (extra: Partial<Relation>) =>
      isBetrayal(between('DEU', 'FRA', 0, extra), 'FRA', 'DEU');

    expect(betrayed(allied())).toBe(true);
    expect(betrayed(ended(TURN - BETRAYAL_TURNS))).toBe(true);
    expect(betrayed(ended(TURN - BETRAYAL_TURNS - 1))).toBe(false);
    expect(betrayed({ alliance: { kind: 'refused', since: TURN } })).toBe(false);
    expect(warCost(between('DEU', 'FRA', 0, allied()), 'FRA', 'DEU')).toBe(
      REPUTATION_BETRAYAL_COST,
    );
  });
});

describe('the relations of allies', () => {
  const years = (state: GameState, count: number): GameState =>
    Array.from({ length: count * TURNS_PER_YEAR }).reduce<GameState>(
      (now) => endTurn({ ...now, countries: start.countries }, rhine).state,
      state,
    );
  const bondOf = (state: GameState) =>
    relationsReasons(state, 'FRA', 'DEU').find(({ kind }) => kind === 'alliance')?.value;

  it('gain a point a year up to a limit', () => {
    const allies = between('DEU', 'FRA', 60, allied());

    expect(bondOf(allies)).toBeUndefined();
    expect(bondOf(years(allies, 2))).toBe(2);
    const old = between('DEU', 'FRA', 60, { ...allied(), bond: ALLIANCE.bond });
    expect(bondOf(years(old, 1))).toBe(ALLIANCE.bond);
  });

  it('lose it a point a year once the alliance is over', () => {
    const left = leaveAlliance(between('DEU', 'FRA', 60, { ...allied(), bond: 2 }), 'DEU');

    expect(bondOf(left)).toBe(2);
    expect(bondOf(years(left, 1))).toBe(1);
    expect(bondOf(years(left, 2))).toBeUndefined();
  });
});

describe('an army', () => {
  it('may not march on an ally', () => {
    const allies = between('DEU', 'FRA', 0, allied());

    expect(orderTargets(start, rhine, 'alsace')).toContain('baden');
    expect(orderTargets(allies, rhine, 'alsace')).toEqual(['lorraine', 'basel']);
    expect(() => giveOrder(allies, rhine, { from: 'alsace', to: 'baden', size: 1 })).toThrow(
      RangeError,
    );
  });
});

describe('aiDeclarations', () => {
  /** Switzerland sees an almost empty Alsace, and nobody else finds a target. */
  const tempting = seeing(
    {
      ...start,
      army: { alsace: 100, lorraine: 5_000, saarland: 5_000, baden: 5_000, basel: 24_000 },
    },
    'CHE',
  );
  const chanceOn = (state: GameState, enemy: CountryId) =>
    aiDeclarations(state, rhine, against()).rolls.find(
      (roll) => roll.country === 'CHE' && roll.enemy === enemy,
    );

  it('never weighs a war on an ally', () => {
    const allies = between('CHE', 'FRA', 0, allied(), tempting);

    expect(chanceOn(tempting, 'FRA')?.chance).toBeGreaterThan(0);
    expect(chanceOn(allies, 'FRA')).toBeUndefined();
  });

  it('reckons with the allies of its target, by their part of the strength of its side', () => {
    const alone = chanceOn(tempting, 'FRA');
    const helped = chanceOn(between('DEU', 'FRA', 0, allied(), tempting), 'FRA');
    if (!alone || !helped) throw new Error('Switzerland weighs both wars');

    expect(alone.allies).toBeUndefined();
    // 5,100 French beside 10,000 Germans.
    expect(helped.allies).toBeCloseTo(5_100 / 15_100);
    expect(helped.chance).toBeCloseTo((alone.chance * 5_100) / 15_100);
  });

  it('reckons with the soldiers of those allies abroad, where it sees them', () => {
    const allies = between('DEU', 'FRA', 0, allied(), tempting);
    /** 4,000 of Germany's 10,000 stand in Lorraine, which Switzerland last saw in `turn`. */
    const marched = (turn: number): GameState => ({
      ...allies,
      army: { ...allies.army, baden: 1_000 },
      intel: {
        CHE: {
          ...allies.intel['CHE'],
          baden: { turn: TURN, soldiers: 1_000 },
          lorraine: { turn, soldiers: 5_000 },
        },
      },
      abroad: { lorraine: { DEU: 4_000 } },
    });

    expect(chanceOn(marched(TURN), 'FRA')?.allies).toBeCloseTo(5_100 / 15_100);
    expect(chanceOn(marched(TURN - 1), 'FRA')?.allies).toBeCloseTo(5_100 / 11_100);
  });

  it('reckons with no ally of its own, and never lets allies rule a war out', () => {
    const shared = between('CHE', 'DEU', 0, allied(), between('DEU', 'FRA', 0, allied(), tempting));
    expect(chanceOn(shared, 'FRA')?.allies).toBeUndefined();

    const giant = seeing({ ...tempting, army: { ...tempting.army, baden: 50_000_000 } }, 'CHE');
    expect(chanceOn(between('DEU', 'FRA', 0, allied(), giant), 'FRA')?.allies).toBe(
      ALLIANCE.undeterred,
    );
  });
});

describe('alliancesAfter', () => {
  const end = (state: GameState, dice = against(), after: Partial<GameState> = {}) =>
    alliancesAfter(state, { ...state, turn: TURN + 1, ...after }, rhine, dice);
  const friendly = between('DEU', 'FRA', trust.full);

  it('answers the offers of the player by the chance they were told', () => {
    const offer = offerAlliance(friendly, rhine, 'DEU');

    const agreed = end(offer);
    expect(agreed.allianceAnswers).toEqual([{ country: 'DEU', agreed: true }]);
    expect(agreed.allied).toEqual([['DEU', 'FRA']]);
    expect(allianceOf(agreed, 'FRA', 'DEU')).toEqual({ kind: 'standing', since: TURN + 1 });

    const refused = end(offerAlliance(start, rhine, 'DEU'), loaded(0));
    expect(refused.allianceAnswers).toEqual([{ country: 'DEU', agreed: false }]);
    expect(allianceOf(refused, 'FRA', 'DEU')).toEqual({ kind: 'refused', since: TURN });
  });

  it('drops an offer without an answer once a war or a lost border forbids it', () => {
    const offer = offerAlliance(friendly, rhine, 'DEU');
    const war = end(offer, against(), { wars: [{ sides: ['DEU', 'FRA'], calmSince: TURN + 1 }] });

    expect(war.allianceAnswers).toEqual([]);
    expect(allianceOf(war, 'FRA', 'DEU')).toBeUndefined();
  });

  it('has a friend offer the player one, and two others sign it, by small chances', () => {
    const offers = (roll: number) => end(friendly, loaded(roll)).allianceOffered;
    expect(offers(ALLIANCE.signs - just)).toEqual(['DEU']);
    expect(offers(ALLIANCE.signs)).toEqual([]);

    const others = between('CHE', 'DEU', trust.full);
    const signed = (roll: number) => end(others, loaded(roll)).allied;
    expect(signed(ALLIANCE.signs - just)).toEqual([['CHE', 'DEU']]);
    expect(signed(ALLIANCE.signs)).toEqual([]);
    const disreputable = reputed(others, { CHE: -50 });
    expect(end(disreputable, loaded(ALLIANCE.signs / 4)).allied).toEqual([]);
  });

  it('signs no more than a country may have in one turn either', () => {
    const many = Array.from({ length: ALLIANCE.most - 1 }, (_, i) => `A${String(i)}`).reduce(
      (state, ally) => between('DEU', ally, 0, allied(), state),
      between('CHE', 'DEU', trust.full, {}, friendly),
    );
    const staying = Array.from({ length: ALLIANCE.most - 1 }, () => 0.999);
    const turn = end(offerAlliance(many, rhine, 'DEU'), loaded(...staying, 0));

    expect(turn.allied).toEqual([['CHE', 'DEU']]);
    expect(turn.allianceAnswers).toEqual([]);
  });

  it('keeps no offer of a country once the player has all the allies they may', () => {
    const friends = between('CHE', 'FRA', trust.full, {}, friendly);
    const many = Array.from({ length: ALLIANCE.most - 1 }, (_, i) => `A${String(i)}`).reduce(
      (state, ally) => between(ally, 'FRA', 0, allied(), state),
      friends,
    );
    const staying = Array.from({ length: ALLIANCE.most - 1 }, () => 0.999);
    // Nothing between the two others, then Switzerland offers and Germany agrees.
    const offering = (state: GameState) => end(state, loaded(...staying, 0.999, 0, 0));

    expect(offering(many).allianceOffered).toEqual(['CHE', 'DEU']);
    const full = offering(offerAlliance(many, rhine, 'DEU'));
    expect(full.allied).toEqual([['DEU', 'FRA']]);
    expect(full.allianceOffered).toEqual([]);
  });

  it('has an ally without a common enemy leave, the likelier the worse the relations', () => {
    const leaving = (value: number, roll: number, state = start) =>
      end(between('DEU', 'FRA', value, allied(), state), loaded(roll, 0.999)).departures;
    const left = [{ country: 'DEU', partner: 'FRA' }];

    expect(leaving(0, leaves.most - just)).toEqual(left);
    expect(leaving(0, leaves.most)).toEqual([]);
    expect(leaving(leaves.trust / 2, leaves.most / 2 - just)).toEqual(left);
    expect(leaving(leaves.trust / 2, leaves.most / 2)).toEqual([]);
    expect(leaving(80, leaves.least - just)).toEqual(left);
    expect(leaving(80, leaves.least)).toEqual([]);
    expect(leaving(-50, 0, fighting(start, ['CHE', 'DEU'], ['CHE', 'FRA']))).toEqual([]);
  });

  it('sours the relations of an alliance an ally left, for which the player answers nothing', () => {
    const after = end(between('DEU', 'FRA', 30, allied()), loaded(0, 0.999));

    expect(allianceOf(after, 'FRA', 'DEU')).toEqual({ kind: 'ended', since: TURN });
    expect(after.relations[0]).toMatchObject({ grievance: ALLIANCE.leaving, sharedEnemy: 30 });
  });

  it('forgets a refusal and an end after the pause', () => {
    const since = TURN + 1 - ALLIANCE.pause;

    expect(allianceOf(end(between('DEU', 'FRA', 0, ended(since))), 'FRA', 'DEU')).toBeUndefined();
    expect(allianceOf(end(between('DEU', 'FRA', 0, ended(since + 1))), 'FRA', 'DEU')).toEqual({
      kind: 'ended',
      since: since + 1,
    });
  });

  it('keeps an alliance that has lost its common border', () => {
    const far = apart(between('CHE', 'FRA', 80, allied()));

    expect(areAllied(end(far), 'CHE', 'FRA')).toBe(true);
  });
});

describe('a save', () => {
  it('tells the same of a game played on and of one loaded again', () => {
    const through = (state: GameState) => {
      const loadedAgain = fromSave(rhine, JSON.parse(JSON.stringify(toSave(state))));
      if (!loadedAgain) throw new Error('the save fits');
      return loadedAgain;
    };
    const told = (state: GameState) => JSON.stringify(toSave(state));
    // One that is signed in the session, so that it has to take its place among what was there.
    let state = offerAlliance(between('DEU', 'FRA', 50), rhine, 'DEU');
    for (let turns = 0; turns < 2 * TURNS_PER_YEAR; turns++) {
      const next = endTurn(state, rhine).state;
      expect(told(endTurn(through(state), rhine).state)).toBe(told(next));
      state = next;
    }
    expect(allianceOf(state, 'FRA', 'DEU')?.kind).toBe('standing');
  });
});

describe('endTurn', () => {
  it('signs the alliance the player offered a friend, for the turn that begins', () => {
    const turn = endTurn(offerAlliance(between('DEU', 'FRA', 80), rhine, 'DEU'), rhine);

    expect(turn.allianceAnswers).toEqual([{ country: 'DEU', agreed: true }]);
    expect(allianceOf(turn.state, 'FRA', 'DEU')).toEqual({ kind: 'standing', since: TURN + 1 });
    expect(turn.state.allianceOffers).toEqual([]);
  });

  it('ends what was left of an alliance as the former allies go to war', () => {
    const left = leaveAlliance(between('DEU', 'FRA', 0, { ...allied(), bond: 5 }), 'DEU');
    const attack = giveOrder(left, rhine, { from: 'alsace', to: 'saarland', size: 1_000 });
    const { state } = endTurn(attack, rhine);

    expect(allianceOf(state, 'FRA', 'DEU')).toBeUndefined();
    expect(relationsReasons(state, 'FRA', 'DEU').map(({ kind }) => kind)).toEqual(['grievance']);
    expect(state.countries['FRA']?.reputation).toBe(-REPUTATION_BETRAYAL_COST);
  });
});
