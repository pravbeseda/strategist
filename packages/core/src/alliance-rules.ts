/** The numbers of the alliances, to be tuned in one place. */
export const ALLIANCE = {
  /** The allies a country has at most. */
  most: 4,
  /** The turns after a refusal or an end in which the two sign no alliance. */
  pause: 8,
  /** The most the years of an alliance add to the relations of the two, a point each. */
  bond: 20,
  /** What leaving one takes from them. */
  leaving: 10,
  /** What a turn of a battle two countries fight side by side adds, and the most such turns give. */
  sideBySide: { turn: 5, most: 60 },
  /** What a region its people like an ally best in takes, for the country that wins it and keeps it. */
  keeping: 5,
  /**
   * The relations from which a country may agree to one, out of reach by peace and open borders
   * alone, and those from which it surely does, its esteem for the other aside.
   */
  trust: { from: 35, full: 50 },
  /** The part of its chance to agree with which a country the AI plays offers one in a turn. */
  signs: 0.01,
  /**
   * The chance a turn that a country the AI plays leaves an ally it shares no enemy with: `most` at
   * relations of 0 or below, `least` from `trust`.
   */
  leaves: { most: 0.05, least: 0.002, trust: 50 },
  /** The least the allies of a country leave of the chance of a war on it. */
  undeterred: 0.05,
} as const;
