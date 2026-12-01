/** A single-path drawing on a 512 × 512 grid from game-icons.net, under CC BY 3.0. */
export interface Icon {
  readonly path: string;
  readonly author: string;
}

export const ICONS = {
  /** "Person". */
  population: {
    path: 'M250.882 22.802c-23.366 3.035-44.553 30.444-44.553 65.935c0 19.558 6.771 36.856 16.695 48.815l11.84 14.263l-18.217 3.424c-12.9 2.425-22.358 9.24-30.443 20.336c-8.085 11.097-14.266 26.558-18.598 44.375c-7.843 32.28-9.568 71.693-9.842 106.436h42.868l11.771 157.836c29.894 6.748 61.811 6.51 90.602.025l10.414-157.86h40.816c-.027-35.169-.477-75.126-7.584-107.65c-3.918-17.934-9.858-33.372-18.04-44.343c-8.185-10.97-18.08-17.745-32.563-19.989l-18.592-2.88l11.736-14.704c9.495-11.897 15.932-28.997 15.932-48.082c0-37.838-23.655-65.844-49.399-65.844z',
    author: 'Delapouite',
  },
  /** "Shield". */
  army: {
    path: 'M256 16c25 24 100 72 150 72v96c0 96-75 240-150 312c-75-72-150-216-150-312V88c50 0 125-48 150-72',
    author: 'Sbed',
  },
} as const satisfies Record<string, Icon>;

/** The authors the license asks the game to credit. */
export const ICON_AUTHORS = [...new Set(Object.values(ICONS).map(({ author }) => author))].sort();
