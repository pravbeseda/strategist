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
  readonly hover: string;
  readonly selection: string;
  /** Around the regions set apart by `setOutlined`, under the borders between countries. */
  readonly outline: string;
  /** Laid over the regions outside the focus. */
  readonly dim: string;
  /** Order arrows: their outline, how far their country's colour fades towards white, their labels' text. */
  readonly arrowOutline: string;
  readonly arrowTint: number;
  readonly arrowText: string;
  /** The plate of an army marker, its outline and its number. */
  readonly marker: string;
  readonly markerBorder: string;
  readonly markerText: string;
}

export const LIGHT_THEME: MapTheme = {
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
  arrowOutline: '#3a3a3a',
  arrowTint: 0.55,
  arrowText: '#1a1a1a',
  marker: '#ffffff',
  markerBorder: '#3a3a3a',
  markerText: '#1a1a1a',
};

export const DARK_THEME: MapTheme = {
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
  arrowOutline: '#0a0a0a',
  arrowTint: 0.45,
  arrowText: '#1a1a1a',
  marker: '#1f262e',
  markerBorder: '#0a0a0a',
  markerText: '#e8e6e1',
};
