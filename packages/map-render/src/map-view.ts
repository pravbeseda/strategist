import type { CountryId, RegionId } from '@strategist/core';
import { Viewport } from 'pixi-viewport';
import {
  Application,
  Color,
  Container,
  FederatedPointerEvent,
  Graphics,
  Text,
  Ticker,
  UPDATE_PRIORITY,
} from 'pixi.js';

import {
  borderLines,
  decodeRegions,
  dropFrameEdges,
  frameOf,
  hitTest,
  interiorPoint,
  nearestWithin,
  roomAround,
  viewCentredOn,
} from './geometry.ts';
import type { BorderKind, Point, RegionShape, Relation, Size, Topology } from './geometry.ts';
import { layoutArrows } from './arrows.ts';
import type { MapTheme } from './theme.ts';

/** On-screen widths in CSS pixels, kept constant at every zoom level. */
const LINE_WIDTH: Record<BorderKind, number> = {
  coast: 0.8,
  region: 0.7,
  country: 1.8,
  open: 2.4,
  war: 2.4,
};
const SELECTION_WIDTH = 2.5;
/** Wide enough to show on both sides of a border drawn over it. */
const OUTLINE_WIDTH = 6;
/** How far the regions outside the focus fade towards the theme's dim colour. */
const DIM_ALPHA = 0.6;
/** How far from a region a tap still selects it, in CSS pixels. */
const TAP_TOLERANCE = 12;
const MAX_ZOOM = 40;
/** The least room `showRegions` leaves between the regions and the screen's edges, in CSS pixels. */
const SHOW_MARGIN = 24;
/** Marker plates, in CSS pixels: an icon is as tall as the font and set apart from the label. */
const MARKER = { fontSize: 12, paddingX: 5, paddingY: 2, radius: 4, iconGap: 2 };
/** The grid an icon's path is drawn on. */
const ICON_GRID = 512;
/** The width of an order arrow's outline, in CSS pixels. */
const ARROW_OUTLINE = 1.5;
/** Below this many times the starting zoom the map is an overview and shows no markers. */
const MARKER_ZOOM = 2;

export interface MapViewInput {
  readonly topology: Topology;
  readonly ownership: ReadonlyMap<RegionId, CountryId>;
  /** The pairs of countries whose common border is drawn in the colour of what stands between them. */
  readonly relations: readonly Relation[];
  readonly fills: ReadonlyMap<RegionId, string>;
  /** A plate over each region that has one, such as its army. */
  readonly markers: ReadonlyMap<RegionId, MapMarker>;
  readonly theme: MapTheme;
}

/** What a region's plate shows: a label, after an icon if it has one. */
export interface MapMarker {
  readonly label: string;
  /** The `d` of a single SVG path on a 512 × 512 grid, drawn in the colour of the label. */
  readonly icon?: string;
}

type Listener = (region: RegionId | undefined) => void;

/** An arrow from one region to another, such as a detachment on the march, with a label. */
export interface MapArrow {
  readonly from: RegionId;
  readonly to: RegionId;
  readonly label: string;
  /** The colour of its country, drawn in a light shade. */
  readonly colour: string;
}

export interface MapView {
  readonly regionCount: number;
  setFills(fills: ReadonlyMap<RegionId, string>): void;
  setOwnership(ownership: ReadonlyMap<RegionId, CountryId>): void;
  setRelations(relations: readonly Relation[]): void;
  setMarkers(markers: ReadonlyMap<RegionId, MapMarker>): void;
  setArrows(arrows: readonly MapArrow[]): void;
  setTheme(theme: MapTheme): void;
  setSelection(region: RegionId | undefined): void;
  /** Draws an outline around each of `regions`, under the borders between countries. */
  setOutlined(regions: ReadonlySet<RegionId>): void;
  /** Dims every region outside `regions`; `undefined` dims none. */
  setFocus(regions: ReadonlySet<RegionId> | undefined): void;
  /** Centres the view on the regions, zooming out only as far as they need to fit on screen. */
  showRegions(regions: ReadonlySet<RegionId>): void;
  onHover(listener: Listener): () => void;
  onSelect(listener: Listener): () => void;
  /** A point inside the region, in page coordinates — for tests that click on a region. */
  regionScreenPoint(region: RegionId): Point | undefined;
  /** The regions whose markers show at the current zoom — for tests, which cannot see the canvas. */
  visibleMarkers(): RegionId[];
  destroy(): void;
}

/** Draws the map into `container` and handles pan, zoom, hover and selection. */
export async function createMapView(container: HTMLElement, input: MapViewInput): Promise<MapView> {
  let { ownership, relations, fills, markers, theme } = input;
  const shapes = decodeRegions(input.topology, 'regions');
  const backgroundShapes = decodeRegions(input.topology, 'background');
  const frame = frameOf(input.topology);
  const world = {
    minX: frame.minX,
    minY: frame.minY,
    width: frame.maxX - frame.minX,
    height: frame.maxY - frame.minY,
  };

  const app = new Application();
  await app.init({
    background: theme.outside,
    width: container.clientWidth,
    height: container.clientHeight,
    // Frames are drawn on change only, below; the resize observer sizes the canvas.
    autoStart: false,
    antialias: true,
    autoDensity: true,
    resolution: window.devicePixelRatio,
  });
  container.appendChild(app.canvas);

  const viewport = new Viewport({
    screenWidth: container.clientWidth,
    screenHeight: container.clientHeight,
    worldWidth: world.width,
    worldHeight: world.height,
    events: app.renderer.events,
  });
  app.stage.addChild(viewport);
  // Map coordinates start wherever the projection puts them; the layer shifts them to the viewport's origin.
  const layer = new Container();
  layer.position.set(-world.minX, -world.minY);
  viewport.addChild(layer);

  const sea = new Graphics();
  const background = new Graphics();
  const regionFills = new Graphics();
  const dimLayer = new Graphics();
  const lines = {
    coast: new Graphics(),
    region: new Graphics(),
    country: new Graphics(),
    open: new Graphics(),
    war: new Graphics(),
  };
  const outlineLayer = new Graphics();
  const hoverLayer = new Graphics();
  const selectionLayer = new Graphics();
  const arrowLayer = new Graphics();
  const markerLayer = new Container({ eventMode: 'none' });
  const arrowLabelLayer = new Container({ eventMode: 'none' });
  layer.addChild(
    sea,
    background,
    regionFills,
    dimLayer,
    lines.coast,
    lines.region,
    outlineLayer,
    lines.country,
    lines.open,
    lines.war,
    hoverLayer,
    selectionLayer,
    // Arrows stop at the plates at their ends, so markers over them hide only an arc that crosses
    // a third region: no garrison's number is ever covered.
    arrowLayer,
    markerLayer,
    arrowLabelLayer,
  );

  // The map renders only when it changes, so an idle map costs no frames: that spares a phone's
  // battery and the software renderer on CI. The viewport marks itself dirty when it moves.
  let changed = true;
  const renderIfChanged = () => {
    if (!changed && !viewport.dirty) return;
    app.render();
    changed = false;
    viewport.dirty = false;
  };
  Ticker.shared.add(renderIfChanged, undefined, UPDATE_PRIORITY.LOW);
  // A restored WebGL context starts blank.
  app.canvas.addEventListener('webglcontextrestored', () => {
    changed = true;
  });

  let hovered: RegionId | undefined;
  let selected: RegionId | undefined;
  let outlined: ReadonlySet<RegionId> = new Set();
  let focus: ReadonlySet<RegionId> | undefined;
  const hoverListeners = new Set<Listener>();
  const selectListeners = new Set<Listener>();
  const shapeOf = (id: RegionId | undefined) => shapes.find((shape) => shape.id === id);
  const scale = () => viewport.scale.x;

  const drawFills = () => {
    sea.clear().rect(frame.minX, frame.minY, world.width, world.height).fill(theme.sea);
    regionFills.clear();
    for (const shape of shapes)
      fillShape(regionFills, shape, fills.get(shape.id) ?? theme.background);
    background.clear();
    for (const shape of backgroundShapes) fillShape(background, shape, theme.background);
    changed = true;
  };
  const drawFocus = () => {
    dimLayer.clear();
    for (const shape of shapes) {
      if (focus && !focus.has(shape.id)) {
        fillShape(dimLayer, shape, { color: theme.dim, alpha: DIM_ALPHA });
      }
    }
    changed = true;
  };
  // Where the frame clipped land, its outline is a cut, not a coast.
  const traceBorders = () => {
    const traced = borderLines(input.topology, ownership, relations);
    return { ...traced, coast: dropFrameEdges(traced.coast, frame) };
  };
  let borders = traceBorders();
  const drawLines = () => {
    const colours: Record<BorderKind, string> = {
      coast: theme.coast,
      region: theme.regionBorder,
      country: theme.countryBorder,
      war: theme.warBorder,
      open: theme.openBorder,
    };
    for (const kind of ['coast', 'region', 'country', 'open', 'war'] as const) {
      strokeLines(lines[kind], borders[kind], LINE_WIDTH[kind] / scale(), colours[kind]);
    }
    changed = true;
  };
  const drawOutlines = () => {
    const rings = shapes
      .filter((shape) => outlined.has(shape.id))
      .flatMap((shape) => shape.polygons.flat());
    outlineLayer.clear();
    for (const ring of rings) outlineLayer.poly(ring);
    if (rings.length > 0) {
      outlineLayer.stroke({ width: OUTLINE_WIDTH / scale(), color: theme.outline, join: 'round' });
    }
    changed = true;
  };
  const drawHighlight = (
    target: Graphics,
    region: RegionId | undefined,
    colour: string,
    alpha: number,
    outline: boolean,
  ) => {
    target.clear();
    const shape = shapeOf(region);
    if (!shape) return;
    // Holes are cut as in the fill: an enclave inside the region belongs to its neighbour.
    fillShape(target, shape, { color: colour, alpha });
    if (!outline) return;
    for (const ring of shape.polygons.flat()) {
      target.poly(ring).stroke({ width: SELECTION_WIDTH / scale(), color: colour });
    }
  };
  const drawOverlays = () => {
    drawHighlight(hoverLayer, hovered, theme.hover, 0.3, false);
    drawHighlight(selectionLayer, selected, theme.selection, 0.15, true);
    changed = true;
  };

  // A marker sits at its region's interior point; the room around that point decides when it fits.
  const anchors = new Map(
    shapes.map((shape) => {
      const point = interiorPoint(shape);
      return [shape.id, { point, room: roomAround(shape, point) }];
    }),
  );
  let markerPlates: { region: RegionId; plate: Container; size: Size; room: Size }[] = [];
  let arrows: readonly MapArrow[] = [];
  // Plates are set in the font the map's element inherits, as the controls around the map are.
  const plateFont = getComputedStyle(container).fontFamily;
  /**
   * A label on a plate of the given colours, after an icon if one is given, centred on its position,
   * sized in CSS pixels.
   */
  const makePlate = (
    label: string,
    colours: { fill: string; border: string; text: string },
    icon?: string,
  ) => {
    const text = new Text({
      text: label,
      anchor: 0.5,
      style: {
        fontFamily: plateFont,
        fontSize: MARKER.fontSize,
        fontWeight: '600',
        fill: colours.text,
      },
    });
    const iconWidth = icon === undefined ? 0 : MARKER.fontSize + MARKER.iconGap;
    const content = Math.ceil(text.width) + iconWidth;
    const size = {
      width: content + 2 * MARKER.paddingX,
      height: Math.ceil(text.height) + 2 * MARKER.paddingY,
    };
    const back = new Graphics()
      .roundRect(-size.width / 2, -size.height / 2, size.width, size.height, MARKER.radius)
      .fill(colours.fill)
      .stroke({ width: 1, color: colours.border });
    const plate = new Container();
    plate.addChild(back, text);
    text.x = iconWidth / 2;
    if (icon !== undefined) {
      const drawing = new Graphics().svg(
        `<svg viewBox="0 0 ${String(ICON_GRID)} ${String(ICON_GRID)}"><path d="${icon}" fill="${colours.text}"/></svg>`,
      );
      drawing.scale.set(MARKER.fontSize / ICON_GRID);
      drawing.position.set(-content / 2, -MARKER.fontSize / 2);
      plate.addChild(drawing);
    }
    return { plate, size };
  };
  // Plates keep their on-screen size at every zoom. A marker shows only once its region is larger
  // than it is, so that it covers no neighbour an arrow points at: past the overview every such
  // marker, in it the selected region's alone. The arrows decide where their own labels go, and
  // whether they show.
  const placePlates = () => {
    const zoom = scale();
    const overview = zoom < filled * MARKER_ZOOM;
    for (const { region, plate, size, room } of markerPlates) {
      plate.scale.set(1 / zoom);
      const fits = room.width * zoom >= size.width && room.height * zoom >= size.height;
      plate.visible = fits && (region === selected || !overview);
    }
    for (const plate of arrowLabelLayer.children) plate.scale.set(1 / zoom);
    changed = true;
  };
  const drawMarkers = () => {
    for (const plate of markerLayer.removeChildren()) plate.destroy({ children: true });
    markerPlates = [];
    for (const [region, { label, icon }] of markers) {
      const anchor = anchors.get(region);
      if (!anchor) continue;
      const { plate, size } = makePlate(
        label,
        { fill: theme.marker, border: theme.markerBorder, text: theme.markerText },
        icon,
      );
      plate.position.set(anchor.point.x, anchor.point.y);
      markerLayer.addChild(plate);
      markerPlates.push({ region, plate, size, room: anchor.room });
    }
    placePlates();
  };
  // Arrows are laid out for the current zoom, between the garrison plates showing at it: arcs in
  // a light shade of their country's colour that stop at those plates, their labels where they
  // cover nothing, and no labels in the overview, where no markers show either.
  const drawArrows = () => {
    placePlates();
    const zoom = scale();
    const pixel = 1 / zoom;
    arrowLayer.clear();
    for (const plate of arrowLabelLayer.removeChildren()) plate.destroy({ children: true });
    const showing = new Map(
      markerPlates
        .filter(({ plate }) => plate.visible)
        .map(({ region, plate, size }) => [
          region,
          {
            centre: { x: plate.x, y: plate.y },
            size: { width: size.width * pixel, height: size.height * pixel },
          },
        ]),
    );
    const overview = zoom < filled * MARKER_ZOOM;
    const drawn = arrows.flatMap((arrow) => {
      const from = anchors.get(arrow.from)?.point;
      const to = anchors.get(arrow.to)?.point;
      const fromRegion = shapeOf(arrow.from);
      const toRegion = shapeOf(arrow.to);
      if (!from || !to || !fromRegion || !toRegion) return [];
      const fill = lighten(arrow.colour, theme.arrowTint);
      const label = overview
        ? undefined
        : makePlate(arrow.label, { fill, border: theme.arrowOutline, text: theme.arrowText });
      return [{ arrow, from, to, fromRegion, toRegion, fill, label }];
    });
    const layouts = layoutArrows(
      drawn.map(({ arrow, from, to, fromRegion, toRegion, label }) => ({
        from,
        to,
        fromPlate: showing.get(arrow.from),
        toPlate: showing.get(arrow.to),
        fromRegion,
        toRegion,
        opposed: arrows.some((other) => other.from === arrow.to && other.to === arrow.from),
        label: label && { width: label.size.width * pixel, height: label.size.height * pixel },
      })),
      [...showing.values()],
      pixel,
    );
    layouts.forEach((layout, i) => {
      const { fill, label } = drawn[i] ?? {};
      arrowLayer
        .poly(layout.body)
        .fill(fill ?? theme.marker)
        .stroke({ width: ARROW_OUTLINE * pixel, color: theme.arrowOutline, join: 'round' });
      if (!label) return;
      if (!layout.label) {
        label.plate.destroy({ children: true });
        return;
      }
      label.plate.position.set(layout.label.x, layout.label.y);
      label.plate.scale.set(pixel);
      arrowLabelLayer.addChild(label.plate);
    });
    changed = true;
  };
  // Everything drawn to a constant on-screen size follows the zoom once it settles.
  const fitToZoom = () => {
    drawLines();
    drawOutlines();
    drawOverlays();
    drawArrows();
  };
  const drawAll = () => {
    app.renderer.background.color = theme.outside;
    drawFills();
    drawFocus();
    drawMarkers();
    fitToZoom();
  };

  // The map starts filling the screen; zooming out stops once the whole map fits. Re-creating
  // clamp-zoom also lifts a zoom below the new minimum, so the range alone keeps the map in bounds.
  const zoomRange = () => {
    const horizontal = container.clientWidth / world.width;
    const vertical = container.clientHeight / world.height;
    const whole = Math.min(horizontal, vertical);
    viewport.clampZoom({ minScale: whole, maxScale: whole * MAX_ZOOM });
    return { whole, filled: Math.max(horizontal, vertical) };
  };
  viewport.drag().pinch().wheel().decelerate();
  // The map moves until its edge reaches the middle of the screen: the controls cover the
  // screen's edges, and a region at the map's edge has to come out from under them. Moves from
  // code centre on a point of the map and need no such check.
  viewport.on('moved', () => {
    const centre = viewport.center;
    const kept = nearestWithin({ minX: 0, minY: 0, maxX: world.width, maxY: world.height }, centre);
    const stopped = { x: kept.x !== centre.x, y: kept.y !== centre.y };
    if (!stopped.x && !stopped.y) return;
    viewport.position.set(
      viewport.x + (centre.x - kept.x) * scale(),
      viewport.y + (centre.y - kept.y) * scale(),
    );
    // A glide ends where the limit stops it: one left running on a map that stands still would
    // take the player's next tap just to end it.
    const glide = viewport.plugins.get('decelerate');
    if (glide && stopped.x) glide.x = 0;
    if (glide && stopped.y) glide.y = 0;
  });
  let filled = zoomRange().filled;
  viewport.setZoom(filled, true);
  viewport.moveCenter(world.width / 2, world.height / 2);
  drawAll();

  // Line widths and arrows follow the zoom once it settles, so they stay constant on screen.
  let redraw: ReturnType<typeof setTimeout> | undefined;
  viewport.on('zoomed', () => {
    placePlates();
    clearTimeout(redraw);
    redraw = setTimeout(fitToZoom, 120);
  });

  viewport.on('clicked', (event) => {
    const point = layer.toLocal(event.screen);
    // A fingertip covers small regions; a mouse pointer is exact.
    const tap = event.event instanceof FederatedPointerEvent && event.event.pointerType === 'touch';
    const region = hitTest(shapes, point, tap ? TAP_TOLERANCE / scale() : 0);
    for (const listener of selectListeners) listener(region);
  });
  viewport.on('pointermove', (event) => {
    if (event.pointerType !== 'mouse') return;
    // PixiJS follows the pointer across the whole page; over the controls above the map, the map
    // is not under it.
    const overMap = event.nativeEvent.target === app.canvas;
    const region = overMap ? hitTest(shapes, layer.toLocal(event.global), 0) : undefined;
    if (region === hovered) return;
    hovered = region;
    drawOverlays();
    for (const listener of hoverListeners) listener(region);
  });

  // When the screen turns, a map the player has not zoomed fills the new screen again; a zoom
  // the player chose is kept.
  const resize = new ResizeObserver(() => {
    // Resizing clears the canvas; the redraws below render it again.
    app.renderer.resize(container.clientWidth, container.clientHeight);
    // Resizing keeps the top-left corner in place; the player expects the centre to stay.
    const centre = viewport.center;
    const untouched = Math.abs(scale() - filled) <= filled * 1e-3;
    viewport.resize(container.clientWidth, container.clientHeight, world.width, world.height);
    filled = zoomRange().filled;
    if (untouched) viewport.setZoom(filled);
    viewport.moveCenter(centre);
    // A zoom set inside the allowed range is not reported as `zoomed`, so redraw here.
    fitToZoom();
  });
  resize.observe(container);

  const subscribe = (listeners: Set<Listener>) => (listener: Listener) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  };

  return {
    regionCount: shapes.length,
    setFills(next) {
      fills = next;
      drawFills();
    },
    setOwnership(next) {
      ownership = next;
      borders = traceBorders();
      drawLines();
    },
    setRelations(next) {
      relations = next;
      borders = traceBorders();
      drawLines();
    },
    setMarkers(next) {
      markers = next;
      drawMarkers();
      // Arrows stop at the markers, so they follow them.
      drawArrows();
    },
    setArrows(next) {
      arrows = next;
      drawArrows();
    },
    setTheme(next) {
      theme = next;
      drawAll();
    },
    setSelection(region) {
      selected = region;
      drawOverlays();
      // The selected region's marker shows at any zoom, and arrows stop at the markers showing.
      drawArrows();
    },
    setOutlined(regions) {
      outlined = regions;
      drawOutlines();
    },
    setFocus(regions) {
      focus = regions;
      drawFocus();
    },
    showRegions(regions) {
      const boxes = shapes.filter((shape) => regions.has(shape.id)).map((shape) => shape.bbox);
      if (boxes.length === 0) return;
      // The viewport's coordinates start at the frame's corner.
      const box = {
        minX: Math.min(...boxes.map(({ minX }) => minX)) - frame.minX,
        minY: Math.min(...boxes.map(({ minY }) => minY)) - frame.minY,
        maxX: Math.max(...boxes.map(({ maxX }) => maxX)) - frame.minX,
        maxY: Math.max(...boxes.map(({ maxY }) => maxY)) - frame.minY,
      };
      const next = viewCentredOn(
        box,
        {
          centre: viewport.center,
          scale: scale(),
          width: viewport.screenWidth,
          height: viewport.screenHeight,
        },
        SHOW_MARGIN,
      );
      viewport.setZoom(next.scale, true);
      viewport.moveCenter(next.centre.x, next.centre.y);
      // Zooming from code is not reported as `zoomed`, so redraw here.
      fitToZoom();
    },
    onHover: subscribe(hoverListeners),
    onSelect: subscribe(selectListeners),
    regionScreenPoint(region) {
      const anchor = anchors.get(region);
      if (!anchor) return undefined;
      const point = layer.toGlobal(anchor.point);
      const canvas = app.canvas.getBoundingClientRect();
      return { x: canvas.left + point.x, y: canvas.top + point.y };
    },
    visibleMarkers() {
      return markerPlates.filter(({ plate }) => plate.visible).map(({ region }) => region);
    },
    destroy() {
      clearTimeout(redraw);
      resize.disconnect();
      Ticker.shared.remove(renderIfChanged);
      app.destroy(true, { children: true });
    },
  };
}

function fillShape(
  target: Graphics,
  shape: RegionShape,
  colour: string | { color: string; alpha: number },
): void {
  for (const [outer = [], ...holes] of shape.polygons) {
    target.poly(outer).fill(colour);
    for (const hole of holes) target.poly(hole).cut();
  }
}

function strokeLines(
  target: Graphics,
  lines: readonly (readonly number[])[],
  width: number,
  colour: string,
): void {
  target.clear();
  for (const line of lines) {
    target.moveTo(line[0] ?? 0, line[1] ?? 0);
    for (let i = 2; i + 1 < line.length; i += 2) target.lineTo(line[i] ?? 0, line[i + 1] ?? 0);
  }
  target.stroke({ width, color: colour, cap: 'round', join: 'round' });
}

/** A colour mixed with white by `share`, from 0 for the colour itself to 1 for white. */
function lighten(colour: string, share: number): string {
  const [red = 0, green = 0, blue = 0] = new Color(colour).toRgbArray();
  const mix = (channel: number) => channel + (1 - channel) * share;
  return new Color([mix(red), mix(green), mix(blue)]).toHex();
}
