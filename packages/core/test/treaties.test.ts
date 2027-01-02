import { describe, expect, it } from 'vitest';

import {
  agreementChance,
  AI_CLOSING_RATE,
  AI_OFFER_RATE,
  aiDeclarations,
  BETRAYAL_TURNS,
  BORDERS_PAUSE,
  closeBorders,
  closedThisTurn,
  endTurn,
  handOver,
  giveOrder,
  hasOpenBorders,
  isBetrayal,
  maySign,
  offerBorders,
  offerChance,
  OPEN_BORDERS_LIMIT,
  relationsBetween,
  relationsReasons,
  REPUTATION_BETRAYAL_COST,
  REPUTATION_WAR_COST,
  tradePartners,
  TRADE_OPEN_BORDERS,
  treatiesAfter,
  TURNS_PER_YEAR,
  WAR_CHANCE,
  warCost,
  withdrawOffer,
} from '../src/index.ts';
import type { Borders, CountryId, GameState, Relation } from '../src/index.ts';
import { against, frugalGame, funds, loaded, rhine, seeing, standing } from './worlds.ts';

const TURN = 41;
/** Every two of France, the player, Germany and Switzerland are neighbours; no pair ever met. */
const start: GameState = { ...frugalGame(rhine, 'FRA', 7), turn: TURN };
/** The state with relations of `value`, the years of peace aside, and `borders` between two. */
const between = (
  one: CountryId,
  other: CountryId,
  value: number,
  borders?: Borders,
  state = start,
): GameState => ({
  ...state,
  relations: [
    ...state.relations,
    { ...standing(one, other, value), peaceSince: state.turn, ...(borders && { borders }) },
  ],
});
const open = (since = TURN - 1): Borders => ({ kind: 'open', since });
const closed = (since: number): Borders => ({ kind: 'closed', since });
const reputed = (state: GameState, reputations: Record<CountryId, number>): GameState => ({
  ...state,
  countries: {
    ...state.countries,
    ...Object.fromEntries(
      Object.entries(reputations).map(([id, reputation]) => [id, { ...funds(0), reputation }]),
    ),
  },
});
/** Without Alsace, France lies behind Germany for Switzerland. */
const apart = (state: GameState): GameState => ({
  ...state,
  ownership: { ...state.ownership, alsace: 'DEU' },
});
const fighting = (state: GameState): GameState => ({
  ...state,
  wars: [{ sides: ['DEU', 'FRA'], calmSince: 2 }],
});
const just = 1e-9;

describe('agreementChance', () => {
  it('rises with the relations from none at 0 to a certainty between friends', () => {
    const at = (value: number) => agreementChance(between('DEU', 'FRA', value), 'DEU', 'FRA');

    expect([at(-20), at(0), at(10), at(20), at(40), at(60)]).toEqual([0, 0, 0.25, 0.5, 1, 1]);
  });

  it('leaves the square of what the reputation of the other is short of the worst, and minds not its own', () => {
    const state = reputed(between('DEU', 'FRA', 20), { FRA: -40, DEU: 0 });

    expect(agreementChance(state, 'DEU', 'FRA')).toBeCloseTo(0.5 * 0.36);
    expect(agreementChance(state, 'FRA', 'DEU')).toBeCloseTo(0.5);
  });
});

describe('maySign', () => {
  it('takes two neighbours at peace with nothing between their borders', () => {
    expect(maySign(start, rhine, 'FRA', 'CHE')).toBe(true);
    expect(maySign(apart(start), rhine, 'FRA', 'CHE')).toBe(false);
    expect(maySign(fighting(start), rhine, 'FRA', 'DEU')).toBe(false);
    for (const borders of [open(), closed(TURN), { kind: 'refused', since: TURN - 1 }] as const) {
      expect(maySign(between('DEU', 'FRA', 0, borders), rhine, 'FRA', 'DEU')).toBe(false);
    }
  });
});

describe('the offers of the player', () => {
  it('wait in the order given, each once, and may be taken back', () => {
    const offered = offerBorders(offerBorders(start, rhine, 'DEU'), rhine, 'CHE');

    expect(offered.offers).toEqual(['DEU', 'CHE']);
    expect(offerBorders(offered, rhine, 'DEU')).toBe(offered);
    expect(withdrawOffer(offered, 'DEU').offers).toEqual(['CHE']);
    expect(withdrawOffer(start, 'DEU')).toBe(start);
  });

  it('go to no country the player may sign no treaty with', () => {
    expect(() => offerBorders(fighting(start), rhine, 'DEU')).toThrow(RangeError);
    expect(() => offerBorders(start, rhine, 'FRA')).toThrow(RangeError);
  });

  it('are certain to be agreed to by a country that offers the same', () => {
    expect(offerChance(between('DEU', 'FRA', 10), 'DEU')).toBe(0.25);
    expect(offerChance({ ...start, offered: ['DEU'] }, 'DEU')).toBe(1);
  });

  it('go with the border a region given back takes', () => {
    const state: GameState = {
      ...start,
      joined: { alsace: 'DEU' },
      offers: ['CHE', 'DEU'],
      offered: ['CHE'],
    };
    const { offers, offered } = handOver(state, rhine, 'alsace', 'DEU');

    expect(offers).toEqual(['DEU']);
    expect(offered).toEqual([]);
  });
});

describe('closeBorders', () => {
  it('closes open borders at once and keeps the turn', () => {
    const state = closeBorders(between('DEU', 'FRA', 0, open()), 'DEU');

    expect(hasOpenBorders(state, 'FRA', 'DEU')).toBe(false);
    expect(state.relations[0]?.borders).toEqual(closed(TURN));
    expect(closedThisTurn(state)).toEqual(['DEU']);
    expect(closedThisTurn({ ...state, turn: TURN + 1 })).toEqual([]);
  });

  it('refuses borders that are not open', () => {
    expect(() => closeBorders(start, 'DEU')).toThrow(RangeError);
    expect(() => closeBorders(between('DEU', 'FRA', 0, closed(TURN)), 'DEU')).toThrow(RangeError);
  });
});

describe('open borders', () => {
  it('add a point to the relations for each whole year, up to their limit', () => {
    const after = (turns: number) =>
      relationsReasons(between('DEU', 'FRA', 0, open(TURN - turns)), 'FRA', 'DEU').find(
        ({ kind }) => kind === 'openBorders',
      )?.value;

    expect(after(TURNS_PER_YEAR - 1)).toBeUndefined();
    expect(after(TURNS_PER_YEAR)).toBe(1);
    expect(after(40)).toBe(OPEN_BORDERS_LIMIT);
    expect(
      relationsReasons(between('DEU', 'FRA', 0, closed(TURN)), 'FRA', 'DEU').map(
        ({ kind }) => kind,
      ),
    ).toEqual([]);
  });

  it('make the trade of the two larger, on top of what their relations do', () => {
    const coins = (value: number, borders?: Borders) =>
      tradePartners(between('DEU', 'FRA', value, borders), rhine, 'FRA')[0]?.coins ?? 0;

    expect(coins(0, open()) / coins(0)).toBeCloseTo(TRADE_OPEN_BORDERS, 4);
    expect(coins(40, open()) / coins(0)).toBeCloseTo(2 * TRADE_OPEN_BORDERS, 4);
    expect(coins(0, closed(TURN))).toBe(coins(0));
  });
});

describe('a betrayal', () => {
  it('is a war on a partner, for some turns after the borders closed too', () => {
    const at = (borders?: Borders) => isBetrayal(between('DEU', 'FRA', 0, borders), 'FRA', 'DEU');

    expect(at(open())).toBe(true);
    expect(at(closed(TURN))).toBe(true);
    expect(at(closed(TURN - BETRAYAL_TURNS))).toBe(true);
    expect(at(closed(TURN - BETRAYAL_TURNS - 1))).toBe(false);
    expect(at({ kind: 'refused', since: TURN })).toBe(false);
    expect(at()).toBe(false);
    expect(isBetrayal(start, 'FRA', 'DEU')).toBe(false);
  });

  it('costs the reputation of whoever starts it more than another war, and ends the treaty', () => {
    const partners = between('DEU', 'FRA', 0, open());
    const attack = (state: GameState) =>
      endTurn(giveOrder(state, rhine, { from: 'alsace', to: 'saarland', size: 1 }), rhine).state;

    expect(warCost(partners, 'FRA', 'DEU')).toBe(REPUTATION_BETRAYAL_COST);
    expect(warCost(partners, 'FRA', 'CHE')).toBe(REPUTATION_WAR_COST);
    expect(attack(partners).countries.FRA?.reputation).toBe(-REPUTATION_BETRAYAL_COST);
    expect(attack(partners).countries.DEU?.reputation).toBe(0);
    expect(attack(partners).relations.find(({ sides }) => sides.join() === 'DEU,FRA')).toEqual(
      expect.objectContaining({ borders: undefined }),
    );
    expect(attack(start).countries.FRA?.reputation).toBe(-REPUTATION_WAR_COST);
  });

  it('is weighed by the AI by what it costs the reputation above another war', () => {
    /** Germany finds a target in Lorraine. */
    const chance = (borders?: Borders) => {
      const state = between('DEU', 'FRA', 0, borders);
      const relations = state.relations.map((one) => ({ ...one, peaceSince: 1 }));
      const weak = { ...state, relations, army: { ...state.army, lorraine: 1_000 } };
      const { rolls } = aiDeclarations(seeing(weak, 'DEU'), rhine, loaded(1));
      return rolls.find(({ country, enemy }) => country === 'DEU' && enemy === 'FRA')?.chance ?? 0;
    };
    const left = 1 - (REPUTATION_BETRAYAL_COST - REPUTATION_WAR_COST) / 100;

    expect(chance()).toBeGreaterThan(WAR_CHANCE / 2);
    // The turn that has just ended is the last in which a war is a betrayal, then the first that is none.
    expect(chance(closed(TURN - 1 - BETRAYAL_TURNS)) / chance()).toBeCloseTo(left ** 2);
    expect(chance(closed(TURN - 2 - BETRAYAL_TURNS)) / chance()).toBeCloseTo(1);
  });
});

describe('treatiesAfter', () => {
  /** What a turn that changed nothing else leaves of the treaties of `state`. */
  const after = (state: GameState, dice = against(), left = state) =>
    treatiesAfter(state, { ...left, turn: TURN + 1, offers: [], offered: [] }, rhine, dice);
  const bordersIn = ({ relations }: { relations: readonly Relation[] }, pair: string) =>
    relations.find(({ sides }) => sides.join() === pair)?.borders;

  it('answers an offer by the chance the player saw', () => {
    const offer = offerBorders(between('DEU', 'FRA', 20), rhine, 'DEU');
    // Switzerland and Germany roll first, then Switzerland for the player.
    const agreed = after(offer, loaded(1, 1, 0.5 - just));
    const refused = after(offer, loaded(1, 1, 0.5));

    expect(agreed.answers).toEqual([{ country: 'DEU', agreed: true }]);
    expect(agreed.opened).toEqual([['DEU', 'FRA']]);
    expect(bordersIn(agreed, 'DEU,FRA')).toEqual(open(TURN + 1));
    expect(refused.answers).toEqual([{ country: 'DEU', agreed: false }]);
    expect(refused.opened).toEqual([]);
    expect(bordersIn(refused, 'DEU,FRA')).toEqual({ kind: 'refused', since: TURN });
  });

  it('gives the answers in the order of the offers', () => {
    const offers = offerBorders(offerBorders(start, rhine, 'DEU'), rhine, 'CHE');

    expect(after(offers).answers.map(({ country }) => country)).toEqual(['DEU', 'CHE']);
  });

  it('drops an offer a war or a lost border overtook, without a refusal', () => {
    const toEnemy = after(offerBorders(start, rhine, 'DEU'), loaded(0), fighting(start));
    const beyond = after(offerBorders(start, rhine, 'CHE'), against(), apart(start));

    expect([toEnemy.answers, beyond.answers]).toEqual([[], []]);
    expect(bordersIn(toEnemy, 'DEU,FRA')).toBeUndefined();
    expect(beyond.relations).toEqual([]);
  });

  it('lets a country offer the player a treaty with a part of its chance to agree', () => {
    const state = between('DEU', 'FRA', 20);
    const offers = (roll: number) => after(state, loaded(1, 1, roll)).offered;

    expect(offers(AI_OFFER_RATE * 0.5 - just)).toEqual(['DEU']);
    expect(offers(AI_OFFER_RATE * 0.5)).toEqual([]);
    expect(after(state, loaded(1, 1, 0)).relations).toEqual(state.relations);
  });

  it('lets two countries the AI plays sign by the reputations of both', () => {
    const state = reputed(between('CHE', 'DEU', 40), { CHE: -10, DEU: -20 });
    const chance = AI_OFFER_RATE * 0.81 * 0.64;

    expect(after(state, loaded(chance - just, 1)).opened).toEqual([['CHE', 'DEU']]);
    expect(after(state, loaded(chance + just, 1)).opened).toEqual([]);
  });

  it('lets a country close its borders with a partner of a bad reputation or bad relations, never with a clean one', () => {
    const partner = (value: number, reputation: number) =>
      reputed(between('DEU', 'FRA', value, open()), { FRA: reputation });
    const closes = (state: GameState, roll: number) => after(state, loaded(roll, 1)).closings;

    expect(closes(partner(0, 0), 0)).toEqual([]);
    expect(closes(partner(0, -30), AI_CLOSING_RATE * 0.51 - just)).toEqual([
      { country: 'DEU', partner: 'FRA' },
    ]);
    expect(closes(partner(0, -30), AI_CLOSING_RATE * 0.51 + just)).toEqual([]);
    expect(closes(partner(-20, 0), AI_CLOSING_RATE * 0.5 - just)).toHaveLength(1);
    expect(closes(partner(-60, 0), AI_CLOSING_RATE - just)).toHaveLength(1);
    expect(bordersIn(after(partner(0, -100), loaded(0, 1)), 'DEU,FRA')).toEqual(closed(TURN));
  });

  it('never closes for the player, whose partner may have the reputation', () => {
    const state = reputed(between('DEU', 'FRA', 0, open()), { DEU: -100 });

    expect(after(state, loaded(0)).closings).toEqual([]);
  });

  it('ends a treaty across no common border, and forgets a closing or a refusal once the pause is over', () => {
    const far = between('CHE', 'FRA', 9, open());
    const kept = (borders: Borders) =>
      bordersIn(after(between('DEU', 'FRA', 9, borders)), 'DEU,FRA');

    expect(bordersIn(after(far, against(), apart(far)), 'CHE,FRA')).toBeUndefined();
    expect(kept(open())).toEqual(open());
    for (const kind of ['closed', 'refused'] as const) {
      expect(kept({ kind, since: TURN + 2 - BORDERS_PAUSE })?.kind).toBe(kind);
      expect(kept({ kind, since: TURN + 1 - BORDERS_PAUSE })).toBeUndefined();
    }
  });

  it('signs none in the turn the borders close, nor before the pause is over', () => {
    const spoilt = reputed(between('CHE', 'DEU', 40, open()), { DEU: -100 });
    const resting = between('CHE', 'DEU', 40, closed(TURN - 1));

    expect(after(spoilt, loaded(0)).opened).toEqual([]);
    expect(after(resting, loaded(0)).opened).toEqual([]);
  });
});

describe('open borders in endTurn', () => {
  it('begin with the turn after an offer agreed to, and take the offers of the turn', () => {
    const friends = between('DEU', 'FRA', 60);
    const turn = endTurn(offerBorders(friends, rhine, 'DEU'), rhine);

    expect(turn.answers).toEqual([{ country: 'DEU', agreed: true }]);
    expect(hasOpenBorders(turn.state, 'FRA', 'DEU')).toBe(true);
    expect(turn.state.offers).toEqual([]);
    expect(relationsBetween(turn.state, 'FRA', 'DEU')).toBe(
      relationsBetween(friends, 'FRA', 'DEU'),
    );
  });
});
