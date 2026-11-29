import type { CountryId, RegionId } from '@strategist/core';
import { Viewport } from 'pixi-viewport';
import {
  Application,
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
  arrowBetween,
  besideArrow,
  interiorPoint,
  roomAround,
  viewCentredOn,
} from './geometry.ts';
import type { BorderKind, Point, RegionShape, Size, Topology } from './geometry.ts';
import type { MapTheme } from './theme.ts';

/** On-screen widths in CSS pixels, kept constant at every zoom level. */
const LINE_WIDTH: Record<BorderKind, number> = { coast: 0.8, region: 0.7, country: 1.8 };
const SELECTION_WIDTH = 2.5;
/** How far the regions outside the focus fade towards the theme's dim colour. */
const DIM_ALPHA = 0.6;
/** How far from a region a tap still selects it, in CSS pixels. */
const TAP_TOLERANCE = 12;
const MAX_ZOOM = 40;
/** The least room `showRegions` leaves between the regions and the screen's edges, in CSS pixels. */
const SHOW_MARGIN = 24;
/** Marker plates, in CSS pixels. */
const MARKER = { fontSize: 12, paddingX: 5, paddingY: 2, radius: 4 };
/**
 * Order arrows, in CSS pixels: the shaft's width, the head's length, the room left at each end,
 * and the room between the shaft and its label.
 */
const ARROW = { width: 3, head: 12, gap: 14, labelGap: 3 };
/** Below this many times the starting zoom the map is an overview and shows no markers. */
const MARKER_ZOOM = 2;

export interface MapViewInput {
  readonly topology: Topology;
  readonly ownership: ReadonlyMap<RegionId, CountryId>;
  readonly fills: ReadonlyMap<RegionId, string>;
  /** A label on a plate over each region that has one, such as its army. */
  readonly markers: ReadonlyMap<RegionId, string>;
  readonly theme: MapTheme;
}

type Listener = (region: RegionId | undefined) => void;

/** An arrow from one region to another, such as a detachment on the march, with a label. */
export interface MapArrow {
  readonly from: RegionId;
  readonly to: RegionId;
  readonly label: string;
}

export interface MapView {
  readonly regionCount: number;
  setFills(fills: ReadonlyMap<RegionId, string>): void;
  setOwnership(ownership: ReadonlyMap<RegionId, CountryId>): void;
  setMarkers(markers: ReadonlyMap<RegionId, string>): void;
  setArrows(arrows: readonly MapArrow[]): void;
  setTheme(theme: MapTheme): void;
  setSelection(region: RegionId | undefined): void;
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
  let { ownership, fills, markers, theme } = input;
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
  const lines = { coast: new Graphics(), region: new Graphics(), country: new Graphics() };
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
    lines.country,
    hoverLayer,
    selectionLayer,
    markerLayer,
    // Arrows lie over the markers: on a short route the markers would hide them.
    arrowLayer,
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
  const linesOf = (next: ReadonlyMap<RegionId, CountryId>) => {
    const traced = borderLines(input.topology, next);
    return { ...traced, coast: dropFrameEdges(traced.coast, frame) };
  };
  let borders = linesOf(ownership);
  const drawLines = () => {
    const colours: Record<BorderKind, string> = {
      coast: theme.coast,
      region: theme.regionBorder,
      country: theme.countryBorder,
    };
    for (const kind of ['coast', 'region', 'country'] as const) {
      strokeLines(lines[kind], borders[kind], LINE_WIDTH[kind] / scale(), colours[kind]);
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
  /** A label on a plate, centred on its position, sized in CSS pixels; `inverted` for arrows. */
  const makePlate = (label: string, inverted = false) => {
    const text = new Text({
      text: label,
      anchor: 0.5,
      style: {
        fontFamily: plateFont,
        fontSize: MARKER.fontSize,
        fontWeight: '600',
        fill: inverted ? theme.marker : theme.markerText,
      },
    });
    const size = {
      width: Math.ceil(text.width) + 2 * MARKER.paddingX,
      height: Math.ceil(text.height) + 2 * MARKER.paddingY,
    };
    const back = new Graphics()
      .roundRect(-size.width / 2, -size.height / 2, size.width, size.height, MARKER.radius)
      .fill(inverted ? theme.arrow : theme.marker)
      .stroke({ width: 1, color: inverted ? theme.arrow : theme.markerBorder });
    const plate = new Container();
    plate.addChild(back, text);
    return { plate, size };
  };
  // Plates keep their on-screen size at every zoom. Past the overview a marker shows once its
  // region is larger than it is, and the selected region's at any zoom; arrow labels always show.
  const placePlates = () => {
    const zoom = scale();
    const overview = zoom < filled * MARKER_ZOOM;
    for (const { region, plate, size, room } of markerPlates) {
      plate.scale.set(1 / zoom);
      plate.visible =
        region === selected ||
        (!overview && room.width * zoom >= size.width && room.height * zoom >= size.height);
    }
    for (const plate of arrowLabelLayer.children) plate.scale.set(1 / zoom);
    changed = true;
  };
  const drawMarkers = () => {
    for (const plate of markerLayer.removeChildren()) plate.destroy({ children: true });
    markerPlates = [];
    for (const [region, label] of markers) {
      const anchor = anchors.get(region);
      if (!anchor) continue;
      const { plate, size } = makePlate(label);
      plate.position.set(anchor.point.x, anchor.point.y);
      markerLayer.addChild(plate);
      markerPlates.push({ region, plate, size, room: anchor.room });
    }
    placePlates();
  };
  // Shafts and heads are drawn in map units for the current zoom, like the borders.
  const drawArrows = () => {
    const zoom = scale();
    arrowLayer.clear();
    for (const plate of arrowLabelLayer.removeChildren()) plate.destroy({ children: true });
    for (const { from, to, label } of arrows) {
      const start = anchors.get(from)?.point;
      const end = anchors.get(to)?.point;
      const arrow = start && end && arrowBetween(start, end, ARROW.gap / zoom, ARROW.head / zoom);
      if (!start || !end || !arrow) continue;
      arrowLayer
        .moveTo(arrow.shaft[0] ?? 0, arrow.shaft[1] ?? 0)
        .lineTo(arrow.shaft[2] ?? 0, arrow.shaft[3] ?? 0)
        .stroke({ width: ARROW.width / zoom, color: theme.arrow, cap: 'round' })
        .poly(arrow.head)
        .fill(theme.arrow);
      // The label sits beside the shaft, in the arrow's colour, so that it reads as the arrow's.
      const { plate, size } = makePlate(label, true);
      const beside = besideArrow(start, end, (size.height / 2 + ARROW.labelGap) / zoom);
      plate.position.set(beside.x, beside.y);
      arrowLabelLayer.addChild(plate);
    }
    placePlates();
  };
  // Everything drawn to a constant on-screen size follows the zoom once it settles.
  const fitToZoom = () => {
    drawLines();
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
  viewport.drag().pinch().wheel().decelerate().clamp({ direction: 'all', underflow: 'center' });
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
      borders = linesOf(ownership);
      drawLines();
    },
    setMarkers(next) {
      markers = next;
      drawMarkers();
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
      placePlates();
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
