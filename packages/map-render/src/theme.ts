/** Whose army a plate shows, as the player sees it: `ordered` is their own with an order to march. */
export type MarkerSide = 'own' | 'ordered' | 'ally' | 'enemy' | 'other';

/** What an order does where it leads: attack, help an ally or march home. */
export type ArrowKind = 'attack' | 'help' | 'march';

/** Everything the map draws except country fills, which are scenario data and the same in both themes. */
export interface MapTheme {
  /** Beyond the map frame. */
  readonly outside: string;
  readonly sea: string;
  /** Non-playable land. */
  readonly background: string;
  readonly coast: string;
  readonly regionBorder: string;
  readonly countryBorder: string;
  /** The border between two countries at war. */
  readonly warBorder: string;
  /** The border two countries keep open by a treaty, apart from that of a war in lightness too. */
  readonly openBorder: string;
  /** Between the two lines of `openBorder` that make the border of two allies. */
  readonly allyGap: string;
  readonly hover: string;
  readonly selection: string;
  /** Around the regions set apart by `setOutlined`, under the borders between countries. */
  readonly outline: string;
  /** Laid over the regions outside the focus. */
  readonly dim: string;
  /** The plate and the text of an army by its side, and the edge of all of them. */
  readonly sides: Readonly<Record<MarkerSide, { readonly fill: string; readonly text: string }>>;
  readonly sideBorder: string;
  /** The disc that marks a battle and the drawing on it. */
  readonly battle: { readonly fill: string; readonly icon: string };
  /** The order arrows and their outline. */
  readonly arrows: Readonly<Record<ArrowKind, string>>;
  readonly arrowOutline: string;
  /** The plate of a fort and that of an arrow's size, the edge of the fort's, and their text. */
  readonly marker: string;
  readonly markerBorder: string;
  readonly markerText: string;
}

/** Drawn over country fills, which are the same in both themes, so these are too. */
const OVER_FILLS = {
  sides: {
    own: { fill: '#1f5fbf', text: '#ffffff' },
    ordered: { fill: '#8cc4f2', text: '#10233a' },
    ally: { fill: '#7ddb9a', text: '#0d2a17' },
    enemy: { fill: '#b3261e', text: '#ffffff' },
    other: { fill: '#5b6670', text: '#ffffff' },
  },
  allyGap: '#ffffff',
  sideBorder: '#ffffff',
  battle: { fill: '#1d232a', icon: '#ffc23d' },
  arrows: { attack: '#c62828', help: '#1f8f4d', march: '#2f7de1' },
  arrowOutline: '#ffffff',
  marker: '#ffffff',
  markerBorder: '#3a3a3a',
  markerText: '#1a1a1a',
} satisfies Partial<MapTheme>;

export const LIGHT_THEME: MapTheme = {
  ...OVER_FILLS,
  outside: '#e9e6df',
  sea: '#b8d4e3',
  background: '#d9d4c7',
  coast: '#6f8d9e',
  regionBorder: '#ffffff',
  countryBorder: '#3a3a3a',
  warBorder: '#c62828',
  openBorder: '#00a651',
  hover: '#ffffff',
  selection: '#1a1a1a',
  outline: '#f59e0b',
  dim: '#e9e6df',
};

export const DARK_THEME: MapTheme = {
  ...OVER_FILLS,
  outside: '#0c1117',
  sea: '#16222d',
  background: '#3b3833',
  coast: '#0b141c',
  regionBorder: '#2b2b2b',
  countryBorder: '#0a0a0a',
  warBorder: '#d32f2f',
  openBorder: '#5fdc8c',
  hover: '#ffffff',
  selection: '#ffffff',
  outline: '#f59e0b',
  dim: '#0c1117',
};
