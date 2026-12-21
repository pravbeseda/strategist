import type { CountryId } from '@strategist/core';

/**
 * The GDP of each country a person in 2025, at purchasing power parity, in international dollars of
 * 2021: the World Bank's NY.GDP.PCAP.PP.KD, CC BY 4.0, which the settings credit.
 */
export const GDP_PER_PERSON: Readonly<Record<CountryId, number>> = {
  ALB: 22_661,
  ARM: 21_134,
  AUT: 64_397,
  AZE: 22_322,
  BEL: 63_608,
  BGR: 35_149,
  BLR: 29_677,
  CHE: 85_777,
  // Czechia and Slovakia, by their people
  CSK: 46_360,
  CYP: 57_403,
  DEU: 63_579,
  DNK: 73_746,
  DZA: 15_883,
  EGY: 17_265,
  ESP: 49_257,
  EST: 42_746,
  FIN: 56_410,
  FRA: 55_159,
  GBR: 54_159,
  GEO: 25_364,
  GRC: 38_383,
  HUN: 41_162,
  IRL: 127_460,
  IRN: 17_164,
  IRQ: 10_987,
  ISL: 68_401,
  ISR: 48_456,
  ITA: 53_745,
  JOR: 10_794,
  KAZ: 37_851,
  LBN: 10_241,
  LBY: 14_738,
  LTU: 49_329,
  LVA: 38_911,
  MAR: 9_584,
  MDA: 16_968,
  MRT: 6_506,
  NLD: 71_223,
  NOR: 95_173,
  POL: 47_167,
  PRT: 40_532,
  PSE: 4_272,
  ROU: 41_072,
  RUS: 42_358,
  SAU: 63_107,
  SWE: 63_880,
  // 2022, the last year there is
  SYR: 4_579,
  TUN: 13_018,
  TUR: 37_402,
  UKR: 16_155,
  // Serbia, Kosovo, Croatia, Bosnia and Herzegovina, Slovenia, North Macedonia and Montenegro, by
  // their people
  YUG: 31_378,
};

/** The GDP a person at which a people starts with the best welfare. */
const BEST_GDP = 100_000;

/**
 * The welfare a country of `gdp` a person starts with, a whole number up to 100: by its root, since
 * the taxes go by the square of the welfare, so that the first ones are in proportion to the GDP.
 */
export function startWelfare(gdp: number): number {
  return Math.min(100, Math.round(100 * Math.sqrt(gdp / BEST_GDP)));
}
