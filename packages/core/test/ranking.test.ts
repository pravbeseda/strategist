import { describe, expect, it } from 'vitest';

import { newGame, rankedValue, ranking, setRecruitment } from '../src/index.ts';
import { funds, rhine as world } from './worlds.ts';

describe('ranking', () => {
  const start = newGame(world, 'FRA', 7);

  it('orders the countries by treasury from the richest, without the coins', () => {
    expect(ranking(start, 'treasury')).toEqual([
      { country: 'FRA', place: 1 },
      { country: 'DEU', place: 2 },
      { country: 'CHE', place: 3 },
    ]);
  });

  it("keeps the player's place by treasury whatever recruitment they order", () => {
    const recruiting = setRecruitment(start, 'alsace', 1_000);

    expect(ranking(recruiting, 'treasury')).toEqual(ranking(start, 'treasury'));
  });

  it('orders the countries by population from the most people, each with its people', () => {
    expect(ranking(start, 'population')).toEqual([
      { country: 'FRA', place: 1, value: 4_200_000 },
      { country: 'DEU', place: 2, value: 3_800_000 },
      { country: 'CHE', place: 3, value: 200_000 },
    ]);
  });

  it('orders the countries by army from the strongest, without the soldiers', () => {
    expect(ranking(start, 'army')).toEqual([
      { country: 'DEU', place: 1 },
      { country: 'CHE', place: 2 },
      { country: 'FRA', place: 3 },
    ]);
  });

  it('leaves out a country without regions', () => {
    const conquered = { ...start, ownership: { ...start.ownership, basel: 'DEU' } };

    expect(ranking(conquered, 'population').map(({ country }) => country)).toEqual(['FRA', 'DEU']);
  });

  it('puts equal values in the order of the ids', () => {
    const broke = {
      ...start,
      countries: { ...start.countries, DEU: funds(0) },
    };

    expect(ranking(broke, 'treasury').map(({ country }) => country)).toEqual(['FRA', 'CHE', 'DEU']);
  });

  it('orders the countries by the level of their spies, without the level', () => {
    // Switzerland has more for each of its two borders than France for each of its three.
    const levels = { FRA: 30.5, DEU: 0, CHE: 24 };
    const spying = {
      ...start,
      countries: Object.fromEntries(
        Object.entries(levels).map(([country, espionage]) => [country, { ...funds(0), espionage }]),
      ),
    };

    expect(rankedValue(spying, 'FRA', 'espionage')).toBe(30.5);
    expect(ranking(spying, 'espionage')).toEqual([
      { country: 'FRA', place: 1 },
      { country: 'CHE', place: 2 },
      { country: 'DEU', place: 3 },
    ]);
  });

  it('orders the countries by welfare from the best off, each with its welfare', () => {
    const lives = {
      ...start,
      countries: {
        FRA: { ...funds(0), welfare: 40 },
        DEU: { ...funds(0), welfare: 80.5 },
        CHE: { ...funds(0), welfare: 40 },
      },
    };

    expect(ranking(lives, 'welfare')).toEqual([
      { country: 'DEU', place: 1, value: 80.5 },
      { country: 'CHE', place: 2, value: 40 },
      { country: 'FRA', place: 2, value: 40 },
    ]);
  });

  it('orders the countries by culture from the most, each with its culture', () => {
    const cultured = {
      ...start,
      countries: {
        FRA: { ...funds(0), culture: 20 },
        DEU: { ...funds(0), culture: 20 },
        CHE: { ...funds(0), culture: 120.5 },
      },
    };

    expect(ranking(cultured, 'culture')).toEqual([
      { country: 'CHE', place: 1, value: 120.5 },
      { country: 'DEU', place: 2, value: 20 },
      { country: 'FRA', place: 2, value: 20 },
    ]);
  });

  it('orders the countries by reputation from the cleanest, each with its reputation', () => {
    const reputations = { FRA: -40, DEU: 0, CHE: -40 };
    const reputed = {
      ...start,
      countries: Object.fromEntries(
        Object.entries(reputations).map(([country, reputation]) => [
          country,
          { ...funds(0), reputation },
        ]),
      ),
    };

    expect(ranking(reputed, 'reputation')).toEqual([
      { country: 'DEU', place: 1, value: 0 },
      { country: 'CHE', place: 2, value: -40 },
      { country: 'FRA', place: 2, value: -40 },
    ]);
  });
});
