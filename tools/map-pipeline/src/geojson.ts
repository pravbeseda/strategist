/** `[longitude, latitude]`, possibly with extra values the pipeline ignores. */
export type Position = readonly number[];
export type Ring = readonly Position[];
/** An outer ring followed by its holes. */
export type PolygonCoordinates = readonly Ring[];

export type AreaGeometry =
  | { readonly type: 'Polygon'; readonly coordinates: PolygonCoordinates }
  | { readonly type: 'MultiPolygon'; readonly coordinates: readonly PolygonCoordinates[] };

export interface Feature<P> {
  readonly type: 'Feature';
  readonly properties: P;
  readonly geometry: AreaGeometry | null;
}

export interface FeatureCollection<P> {
  readonly type: 'FeatureCollection';
  readonly features: readonly Feature<P>[];
}
