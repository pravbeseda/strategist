import { describe, expect, it } from 'vitest';

import {
  endTurn,
  knownWarChance,
  TRUCE_TURNS,
  warWarnings,
  WARNING_CHANCE,
  WARNING_PAUSE,
} from '../src/index.ts';
import type { GameState } from '../src/index.ts';
import { aiDeclarations } from '../src/ai.ts';
import { declarationChance } from '../src/relations.ts';
import { frugalGame, funds, loaded, rhine as world, seeing, standing } from './worlds.ts';

/**
 * France on the Rhine, whose spies see Germany and Switzerland, with `lorraine` soldiers in
 * Lorraine: Germany's attacks find a target there at 1,000 and none at 100,000.
 */
const watched = (lorraine = 1_000, changes: Partial<GameState> = {}): GameState => {
  const start = frugalGame(world, 'FRA', 7);
  const armed = { ...start, army: { ...start.army, lorraine } };
  return {
    ...seeing(armed, 'FRA', 'DEU', 'CHE'),
    countries: { FRA: { ...funds(0), espionage: 90 }, DEU: funds(0), CHE: funds(0) },
    ...changes,
  };
};
const blind = (state: GameState): GameState => ({
  ...state,
  countries: { ...state.countries, FRA: funds(0) },
});
/** The chance of a war at relations of 0, with nothing else to raise or lower it. */
const WAR_CHANCE = declarationChance(0);
/** The one warning of Germany that `state` gives cause for. */
const german = (state: GameState) => [
  { country: 'DEU', chance: knownWarChance(state, world, 'DEU') },
];

describe('knownWarChance', () => {
  it('is what the country would roll against for a war on the player, as the state stands', () => {
    const state = watched(1_000, { relations: [standing('DEU', 'FRA', -40)] });
    const rolled = aiDeclarations(state, world, loaded(1)).rolls.find(
      ({ country, enemy }) => country === 'DEU' && enemy === 'FRA',
    );

    expect(rolled?.chance).toBeGreaterThan(WAR_CHANCE);
    expect(knownWarChance(state, world, 'DEU')).toBe(rolled?.chance);
  });

  it('is 0 for a country whose attacks find no target, or that is friendly', () => {
    const friendly = watched(1_000, { relations: [standing('DEU', 'FRA', 50)] });

    expect(knownWarChance(watched(100_000), world, 'DEU')).toBe(0);
    expect(knownWarChance(friendly, world, 'DEU')).toBe(0);
  });

  it('stops counting a betrayal in the turn whose end the roll does', () => {
    // Borders closed on turn 2 make a war a betrayal up to turn 6.
    const closed = {
      ...standing('DEU', 'FRA', 0),
      borders: { kind: 'closed', since: 2 },
    } as const;
    const on = (turn: number) => watched(1_000, { turn, relations: [closed] });
    const open = watched(1_000, { turn: 7, relations: [standing('DEU', 'FRA', 0)] });

    expect(knownWarChance(on(7), world, 'DEU')).toBe(knownWarChance(open, world, 'DEU'));
    expect(knownWarChance(on(6), world, 'DEU')).toBeLessThan(
      knownWarChance(on(7), world, 'DEU') ?? 0,
    );
  });

  it('stays 0 until the end of the last turn of a truce brings no roll', () => {
    const truce = { ...standing('DEU', 'FRA', 0), peaceSince: 20 };
    const on = (turn: number) => watched(1_000, { turn, relations: [truce] });
    const rolled = (turn: number) =>
      endTurn(on(turn), world).warRolls.some(
        ({ country, enemy }) => country === 'DEU' && enemy === 'FRA',
      );
    const last = 19 + TRUCE_TURNS;

    expect(knownWarChance(on(last), world, 'DEU')).toBe(0);
    expect(rolled(last)).toBe(false);
    expect(knownWarChance(on(last + 1), world, 'DEU')).toBeGreaterThan(0);
    expect(rolled(last + 1)).toBe(true);
  });

  it('is told of no country the spies do not see, none away from the borders, and none at war with the player', () => {
    const atWar = watched(1_000, { wars: [{ sides: ['DEU', 'FRA'], calmSince: 1 }] });
    const ownership = { ...watched().ownership, alsace: 'DEU' };

    expect(knownWarChance(blind(watched()), world, 'DEU')).toBeUndefined();
    expect(knownWarChance(watched(1_000, { ownership }), world, 'CHE')).toBeUndefined();
    expect(knownWarChance(atWar, world, 'DEU')).toBeUndefined();
    expect(knownWarChance(watched(), world, 'FRA')).toBeUndefined();
  });
});

describe('warWarnings', () => {
  const later = (state: GameState, turn: number): GameState => ({ ...state, turn });

  it('tells of a country once the chance the player knows of reaches WARNING_CHANCE', () => {
    expect(WAR_CHANCE).toBeGreaterThan(WARNING_CHANCE);
    expect(warWarnings(watched(100_000), later(watched(), 2), world)).toEqual(
      german(later(watched(), 2)),
    );
    // From spies that see it for the first time too.
    expect(warWarnings(blind(watched()), later(watched(), 2), world)).toEqual(
      german(later(watched(), 2)),
    );
  });

  it('stays silent while the chance stays there, is lower, or is not known', () => {
    const low = later(watched(1_000, { relations: [standing('DEU', 'FRA', 30)] }), 2);

    expect(warWarnings(watched(), later(watched(), 2), world)).toEqual([]);
    expect(knownWarChance(low, world, 'DEU')).toBeLessThan(WARNING_CHANCE);
    expect(warWarnings(watched(100_000), low, world)).toEqual([]);
    expect(warWarnings(watched(100_000), later(blind(watched()), 2), world)).toEqual([]);
  });

  it('tells of the same country again only after WARNING_PAUSE turns', () => {
    const told = watched(100_000, { warned: { DEU: 5 } });

    expect(warWarnings(told, later(watched(), 5 + WARNING_PAUSE - 1), world)).toEqual([]);
    expect(warWarnings(told, later(watched(), 5 + WARNING_PAUSE), world)).toEqual(
      german(later(watched(), 5 + WARNING_PAUSE)),
    );
  });
});

describe('warnings in endTurn', () => {
  it('keeps the turn a country was told of, for WARNING_PAUSE turns', () => {
    const turn = endTurn({ ...watched(), turn: 30, warned: { CHE: 12, DEU: 11 } }, world);

    expect(turn.warnings).toEqual([]);
    expect(turn.state.warned).toEqual({ CHE: 12 });
  });

  it('gives the warnings of the turn, and remembers them by the turn that begins', () => {
    // France saw nothing yet, and all of its budget opens the view as the turn ends.
    const before = watched(1_000, {
      countries: {
        FRA: { ...funds(1e9), espionage: 0, shares: { ...funds(0).shares, espionage: 100 } },
        DEU: funds(0),
        CHE: funds(0),
      },
    });
    const turn = endTurn(before, world);

    expect(turn.warnings).toEqual([
      { country: 'DEU', chance: knownWarChance(turn.state, world, 'DEU') },
    ]);
    expect(turn.state.warned).toEqual({ DEU: 2 });
  });
});
