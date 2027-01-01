import type { CountryId, RegionId } from '@strategist/core';
import { Viewport } from 'pixi-viewport';
import {
  Application,
  CanvasSource,
  Container,
  FederatedPointerEvent,
  Graphics,
  GraphicsContext,
  Sprite,
  Text,
  Texture,
  Ticker,
  UPDATE_PRIORITY,
} from 'pixi.js';

import {
  borderLines,
  decodeRegions,
  dropFrameEdges,
  firstWithRoom,
  frameOf,
  hitTest,
  holdsCorners,
  interiorPoint,
  nearestWithin,
  roomAround,
  viewCentredOn,
} from './geometry.ts';
import type { BorderKind, Point, RegionShape, Relation, Size, Topology } from './geometry.ts';
import { layoutArrows } from './arrows.ts';
import { battleColumn } from './column.ts';
import type { ArrowKind, MapTheme, MarkerSide } from './theme.ts';

/** On-screen widths in CSS pixels, kept constant at every zoom level. */
const LINE_WIDTH: Record<BorderKind, number> = {
  coast: 0.8,
  region: 0.7,
  country: 1.8,
  open: 2.4,
  allied: 4.8,
  war: 2.4,
};
/** The width of the gap between the two lines of a border of allies, in CSS pixels. */
const ALLY_GAP = 1.6;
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
/**
 * The plate of a unit, in CSS pixels: a flag as tall as the plate sits astride one end of it, a
 * figure stands next to the flag, and the plate of a fort is set apart from the other end.
 */
const UNIT = { height: 22, figure: 18, flagGap: 2, figureGap: 1, fortGap: 1, fortPadding: 3 };
/**
 * The mark of a battle, in CSS pixels: a disc with its drawing, over the edges of the plates it
 * stands between, `gap` apart, while the plates of one side are `step` apart.
 */
const BATTLE = { size: 20, icon: 14, gap: 12, step: 2 };
/** The width of the white ring around a unit's flag. */
const FLAG_RING = 1;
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

/** An army as its plate shows it. */
export interface MapArmy {
  readonly side: MarkerSide;
  readonly label: string;
  /** The URL of a round flag. */
  readonly flag: string;
  /**
   * The `d` of a single SVG path on a 512 × 512 grid, a figure that faces right; an enemy's is
   * mirrored. None where nobody stands.
   */
  readonly figure?: string;
}

/** What a region shows: the armies in it, as far as they are known, its fort and its battle. */
export interface MapMarker {
  readonly army?: MapArmy;
  readonly fort?: {
    /** The `d` of a path as above. */
    readonly icon: string;
    readonly level: string;
  };
  /** The armies of others in the region, as far as they are known. */
  readonly others?: readonly MapArmy[];
  /** The mark of a battle for the region, the `d` of a path as above. */
  readonly battle?: string;
}

/** A plate as it is drawn, and its size in CSS pixels. */
interface Plate {
  readonly plate: Container;
  readonly size: Size;
  /** How far from its centre its army stands, which a fort at one end moves it. */
  readonly offset?: number;
  /** Whether its corners have to lie in the region too, for one as tall as it is wide. */
  readonly cornersInside?: boolean;
}

type Listener = (region: RegionId | undefined) => void;

/** An arrow from one region to another, such as a detachment on the march, with a label. */
export interface MapArrow {
  readonly from: RegionId;
  readonly to: RegionId;
  readonly label: string;
  readonly kind: ArrowKind;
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
  const allyGap = new Graphics();
  const lines = {
    coast: new Graphics(),
    region: new Graphics(),
    country: new Graphics(),
    open: new Graphics(),
    allied: new Graphics(),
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
    lines.allied,
    allyGap,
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
  // The browser follows a tap with a click at the same point, which would land on a dialog the tap
  // has opened there.
  app.canvas.addEventListener('touchend', (event) => {
    if (event.cancelable) event.preventDefault();
  });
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
      allied: theme.openBorder,
    };
    for (const kind of ['coast', 'region', 'country', 'open', 'allied', 'war'] as const) {
      strokeLines(lines[kind], borders[kind], LINE_WIDTH[kind] / scale(), colours[kind]);
    }
    strokeLines(allyGap, borders.allied, ALLY_GAP / scale(), theme.allyGap);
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
      return [shape.id, { shape, point, room: roomAround(shape, point) }];
    }),
  );
  /** The plates of each marker, the fuller first, and the one of them that shows. */
  let markerPlates: {
    region: RegionId;
    shape: RegionShape;
    point: Point;
    forms: Plate[];
    room: Size;
    showing?: Plate;
  }[] = [];
  let arrows: readonly MapArrow[] = [];
  // Plates are set in the font the map's element inherits, as the controls around the map are.
  const plateFont = getComputedStyle(container).fontFamily;
  /** The drawing of each path, shared by all the plates that show it: parsing one takes a while. */
  const drawings = new Map<string, GraphicsContext>();
  /** A path drawn in `colour` as large as `size`, centred on its position. */
  const drawPath = (path: string, colour: string, size: number) => {
    let context = drawings.get(path);
    if (!context) {
      context = new GraphicsContext().svg(
        `<svg viewBox="0 0 ${String(ICON_GRID)} ${String(ICON_GRID)}"><path d="${path}" fill="#ffffff"/></svg>`,
      );
      drawings.set(path, context);
    }
    const drawing = new Graphics(context);
    drawing.tint = colour;
    drawing.pivot.set(ICON_GRID / 2);
    drawing.scale.set(size / ICON_GRID);
    return drawing;
  };
  const writeText = (text: string, colour: string) =>
    new Text({
      text,
      anchor: 0.5,
      style: {
        fontFamily: plateFont,
        fontSize: MARKER.fontSize,
        fontWeight: '600',
        fill: colour,
      },
    });
  const textWidthOf = (text: string) => {
    const written = writeText(text, theme.markerText);
    const width = Math.ceil(written.width);
    written.destroy();
    return width;
  };
  const plateBack = ({ width, height }: Size, fill: string, border: string) =>
    new Graphics()
      .roundRect(-width / 2, -height / 2, width, height, MARKER.radius)
      .fill(fill)
      .stroke({ width: 1, color: border });
  /**
   * A label on a plate of the given colours, after an icon if one is given, centred on its position,
   * sized in CSS pixels.
   */
  const makePlate = (
    label: string,
    colours: { fill: string; border: string; text: string },
    icon?: string,
    { paddingX = MARKER.paddingX, height }: { paddingX?: number; height?: number } = {},
  ): Plate => {
    const text = writeText(label, colours.text);
    const iconWidth = icon === undefined ? 0 : MARKER.fontSize + MARKER.iconGap;
    const content = Math.ceil(text.width) + iconWidth;
    const size = {
      width: content + 2 * paddingX,
      height: height ?? Math.ceil(text.height) + 2 * MARKER.paddingY,
    };
    const plate = new Container();
    plate.addChild(plateBack(size, colours.fill, colours.border), text);
    text.x = iconWidth / 2;
    if (icon !== undefined) {
      const drawing = drawPath(icon, colours.text, MARKER.fontSize);
      drawing.x = (MARKER.fontSize - content) / 2;
      plate.addChild(drawing);
    }
    return { plate, size };
  };
  /** The flags by their URL, each empty until its own file is there and then filled for every plate. */
  const flags = new Map<string, Texture>();
  const flagOf = (url: string): Texture => {
    const known = flags.get(url);
    if (known) return known;
    const size = UNIT.height - 2 * FLAG_RING;
    const canvas = document.createElement('canvas');
    const source = new CanvasSource({
      resource: canvas,
      width: size,
      height: size,
      resolution: window.devicePixelRatio,
    });
    const texture = new Texture({ source });
    flags.set(url, texture);
    // A flag that does not load leaves its plates a white disc.
    const image = new Image();
    image.onload = () => {
      canvas.getContext('2d')?.drawImage(image, 0, 0, canvas.width, canvas.height);
      source.update();
      changed = true;
    };
    image.src = url;
    return texture;
  };
  const fortColours = () => ({
    fill: theme.marker,
    border: theme.markerBorder,
    text: theme.markerText,
  });
  /**
   * The whole plate of an army: its flag, its figure and its label, and its fort at the other end,
   * the lot centred on its position and mirrored for an enemy, who faces the player's armies. The
   * label takes `leastText` pixels at least, for the plates of a column to be as wide.
   */
  const makeUnit = ({ side, label, flag, figure }: MapArmy, fort?: Plate, leastText = 0): Plate => {
    const colours = theme.sides[side];
    const text = writeText(label, colours.text);
    const textWidth = Math.max(leastText, Math.ceil(text.width));
    const radius = UNIT.height / 2;
    const figureWidth = figure === undefined ? 0 : UNIT.figure + UNIT.figureGap;
    const lead = radius + UNIT.flagGap;
    const width = lead + figureWidth + textWidth + MARKER.paddingX;
    const fortWidth = fort ? UNIT.fortGap + fort.size.width : 0;
    const size = { width: radius + width + fortWidth, height: UNIT.height };
    const direction = side === 'enemy' ? -1 : 1;
    // Places run from the flag's end of the plate; the same ones are mirrored for an enemy.
    const start = radius - size.width / 2;
    const at = <T extends Container>(part: T, place: number) => {
      part.x = direction * (start + place);
      return part;
    };
    const plate = new Container();
    plate.addChild(
      at(plateBack({ width, height: UNIT.height }, colours.fill, theme.sideBorder), width / 2),
      at(text, lead + figureWidth + textWidth / 2),
      at(new Graphics().circle(0, 0, radius).fill(theme.sideBorder), 0),
      at(new Sprite({ texture: flagOf(flag), anchor: 0.5 }), 0),
    );
    if (figure !== undefined) {
      const drawing = drawPath(figure, colours.text, UNIT.figure);
      drawing.scale.x *= direction;
      plate.addChild(at(drawing, lead + UNIT.figure / 2));
    }
    if (fort) plate.addChild(at(fort.plate, width + UNIT.fortGap + fort.size.width / 2));
    return { plate, size, offset: (-direction * fortWidth) / 2 };
  };
  /**
   * The plates a marker may show as, the fuller first: a unit with its fort beside it, and its
   * label alone; a fort without an army is as low as the latter, to show in as many regions. Where
   * the region is fought for, a column of the one or the other, and the mark of the battle alone.
   */
  const makeForms = ({ army, fort, others = [], battle }: MapMarker): Plate[] => {
    const beside = { paddingX: UNIT.fortPadding, height: UNIT.height };
    const whole = (shown: MapArmy, leastText?: number) =>
      makeUnit(
        shown,
        shown === army && fort
          ? makePlate(fort.level, fortColours(), fort.icon, beside)
          : undefined,
        leastText,
      );
    const short = (shown: MapArmy) => {
      const { fill, text } = theme.sides[shown.side];
      const held = shown === army ? fort : undefined;
      const label = held ? `${held.level} · ${shown.label}` : shown.label;
      return makePlate(label, { fill, border: theme.sideBorder, text }, held?.icon);
    };
    const tower = () => (fort ? [makePlate(fort.level, fortColours(), fort.icon)] : []);
    const mark = () => (battle === undefined ? undefined : makeDisc(battle));
    if (others.length === 0 && battle === undefined)
      return army ? [whole(army), short(army)] : tower();
    const { above, below } = battleColumn(army, others);
    const column = (plateOf: (shown: MapArmy) => Plate) =>
      makeColumn([...(army ? [] : tower()), ...above.map(plateOf)], below.map(plateOf), mark());
    const widest = Math.max(0, ...[...above, ...below].map(({ label }) => textWidthOf(label)));
    const alone = mark() ?? (army && short(army));
    return [
      { ...column((shown) => whole(shown, widest)), cornersInside: true },
      column(short),
      ...(alone ? [alone] : []),
    ];
  };
  /** The mark of a battle, centred on its position. */
  const makeDisc = (icon: string): Plate => {
    const plate = new Container();
    plate.addChild(
      new Graphics()
        .circle(0, 0, BATTLE.size / 2)
        .fill(theme.battle.fill)
        .stroke({ width: 1, color: theme.sideBorder }),
      drawPath(icon, theme.battle.icon, BATTLE.icon),
    );
    return { plate, size: { width: BATTLE.size, height: BATTLE.size } };
  };
  /**
   * The plates of a region one under another, those `above` and those `below` the mark of its battle
   * if there is one, the lot centred on its position.
   */
  const makeColumn = (above: readonly Plate[], below: readonly Plate[], mark?: Plate): Plate => {
    const plate = new Container();
    let height = 0;
    const stack = (plates: readonly Plate[]) => {
      plates.forEach((row, index) => {
        if (index > 0) height += BATTLE.step;
        row.plate.y = height + row.size.height / 2;
        height += row.size.height;
        plate.addChild(row.plate);
      });
    };
    stack(above);
    // Between two sides the disc covers their edges; beside one alone it stands clear of it.
    const between = above.length > 0 && below.length > 0;
    const gap = mark ? (between ? BATTLE.gap : mark.size.height) : BATTLE.step;
    if (mark) mark.plate.y = height + gap / 2;
    height += gap;
    stack(below);
    if (mark) plate.addChild(mark.plate);
    const rows = [...above, ...below];
    for (const row of rows) row.plate.x = -(row.offset ?? 0);
    // A fort beside one army moves the middle of the lot, not that of the armies.
    const ends = [...rows, ...(mark ? [mark] : [])].map(({ plate: { x }, size }) => ({
      left: x - size.width / 2,
      right: x + size.width / 2,
    }));
    const left = Math.min(...ends.map((end) => end.left));
    const right = Math.max(...ends.map((end) => end.right));
    for (const part of plate.children) {
      part.x -= (left + right) / 2;
      part.y -= height / 2;
    }
    return { plate, size: { width: right - left, height } };
  };
  // Plates keep their on-screen size at every zoom. A marker shows only once its region is larger
  // than one of its plates, so that it covers no neighbour an arrow points at: past the overview
  // every such marker, in it the selected region's alone. The arrows decide where their own labels
  // go, and whether they show.
  const placePlates = () => {
    const zoom = scale();
    const overview = zoom < filled * MARKER_ZOOM;
    for (const marker of markerPlates) {
      const hidden = overview && marker.region !== selected;
      const fitting = marker.forms.filter(({ size, cornersInside }) => {
        const box = { width: size.width / zoom, height: size.height / zoom };
        return !cornersInside || holdsCorners(marker.shape, marker.point, box);
      });
      const showing = hidden ? undefined : firstWithRoom(fitting, marker.room, zoom);
      for (const { plate } of marker.forms) {
        plate.scale.set(1 / zoom);
        plate.visible = plate === showing?.plate;
      }
      if (showing) marker.showing = showing;
      else delete marker.showing;
    }
    for (const plate of arrowLabelLayer.children) plate.scale.set(1 / zoom);
    changed = true;
  };
  const drawMarkers = () => {
    for (const plate of markerLayer.removeChildren()) plate.destroy({ children: true });
    markerPlates = [];
    for (const [region, marker] of markers) {
      const anchor = anchors.get(region);
      if (!anchor) continue;
      const forms = makeForms(marker);
      for (const { plate } of forms) {
        plate.position.set(anchor.point.x, anchor.point.y);
        markerLayer.addChild(plate);
      }
      markerPlates.push({ region, forms, ...anchor });
    }
    placePlates();
  };
  // Arrows are laid out for the current zoom, between the garrison plates showing at it: arcs in
  // the colour of their kind that stop at those plates, their labels where they cover nothing, and
  // no labels in the overview, where no markers show either.
  const drawArrows = () => {
    placePlates();
    const zoom = scale();
    const pixel = 1 / zoom;
    arrowLayer.clear();
    for (const plate of arrowLabelLayer.removeChildren()) plate.destroy({ children: true });
    const showing = new Map(
      markerPlates.flatMap(({ region, showing: shown }) => {
        if (!shown) return [];
        const { plate, size } = shown;
        const box = {
          centre: { x: plate.x, y: plate.y },
          size: { width: size.width * pixel, height: size.height * pixel },
        };
        return [[region, box] as const];
      }),
    );
    const overview = zoom < filled * MARKER_ZOOM;
    const drawn = arrows.flatMap((arrow) => {
      const from = anchors.get(arrow.from)?.point;
      const to = anchors.get(arrow.to)?.point;
      const fromRegion = shapeOf(arrow.from);
      const toRegion = shapeOf(arrow.to);
      if (!from || !to || !fromRegion || !toRegion) return [];
      const fill = theme.arrows[arrow.kind];
      const label = overview
        ? undefined
        : makePlate(arrow.label, { fill: theme.marker, border: fill, text: theme.markerText });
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
      return markerPlates.filter(({ showing }) => showing).map(({ region }) => region);
    },
    destroy() {
      clearTimeout(redraw);
      resize.disconnect();
      Ticker.shared.remove(renderIfChanged);
      app.destroy(true, { children: true });
      for (const context of drawings.values()) context.destroy();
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
