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
  /**
   * How many times as strong as its side the enemies next to a country are once it may call for
   * help, and once it surely does.
   */
  calls: { from: 1, sure: 3 },
  /** The turns a call that obliges waits for an answer, and a pledge for the help. */
  callTurns: 3,
  /**
   * What decides whether a country comes that nothing obliges: the relations with the caller, how
   * much better they are than those with the enemy, and the odds of both against its enemies, of
   * which `least` always remains; and how many times as strong those are once interest alone may be
   * enough, by `most` at the most.
   */
  help: {
    trust: { from: -20, full: 40 },
    liking: { from: -20, full: 20 },
    interest: { from: 0.5, full: 1.5, least: 0.05 },
    desperate: { from: 2, full: 6, most: 0.3 },
  },
  /** The chance that an ally obliged to come does, by the odds of both against the enemies. */
  obliged: { least: 0.4, from: 0.3, full: 1.2 },
  /**
   * What has a country ask a neighbour to take it in: the regions it holds at most, how many times its
   * enemies outweigh its side and the neighbour itself at least; and what the chance goes by: the
   * reputation of the neighbour, how the people like it, and the odds of both against the enemies, of
   * the last two of which `least` always remains.
   */
  joining: {
    regions: 3,
    outweighed: 3,
    stronger: 3,
    reputation: { from: -50, full: 0 },
    liking: { from: 0, full: 50, least: 0.05 },
    odds: { from: 0.5, full: 1.5, least: 0.1 },
  },
  /** What a neighbour the player leaves without an answer takes from the relations. */
  unanswered: 5,
  /** What a peace alone takes from those with each ally it leaves at war with the same enemy. */
  deserting: 10,
  /** What an ally's call refused or left without an answer takes, and a pledge not kept. */
  refusing: 15,
  breaking: 25,
  /** The least the allies of a country leave of the chance of a war on it. */
  undeterred: 0.05,
} as const;
