import type { LineFeature, LineFeatures, LngLatBoundsLike, MapLibre, MapLibreMap, RouteData, RouteLook, Stretch } from './types.js';
import { mapColor } from './color.js';
import { slice } from './geometry/line.js';

/**
 * The map sources and layers of a route. The ids are fixed names with an optional prefix (`layerIds('ride-')`), so a page
 * can put its own layers between them (`beforeId`) or read them back.
 */
export function layerIds(prefix = '') {
  const id = (name: string) => `${prefix}${name}`;
  return {
    route: id('route'),
    casing: id('route-casing'),
    line: id('route-line'),
    cautions: id('cautions'),
    cautionBase: id('caution-base'),
    cautionDash: id('caution-dash'),
    selection: id('selection'),
    selectionCasing: id('selection-casing'),
    selectionLine: id('selection-line'),
    climb: id('climb'),
    climbLine: id('climb-line'),
    notes: id('route-notes'),
    places: id('route-places'),
    villages: id('route-places-villages'),
    towns: id('route-places-towns'),
    obstacles: id('marker-obstacles'),
  };
}

export type LayerIds = ReturnType<typeof layerIds>;

const DEFAULT_IDS = layerIds();
const ROUND = { 'line-join': 'round', 'line-cap': 'round' } as const;
/** GeoJSON's points. (Its types are not a dependency of the package, nor may its own types ask for them.) */
interface PointFeature { type: 'Feature'; properties: Record<string, unknown>; geometry: { type: 'Point'; coordinates: [number, number] } }
interface PointFeatures { type: 'FeatureCollection'; features: PointFeature[] }
const empty = (): LineFeatures => ({ type: 'FeatureCollection', features: [] });
const pointFeature = (lng: number, lat: number, properties: Record<string, unknown>): PointFeature => ({ type: 'Feature', properties, geometry: { type: 'Point', coordinates: [lng, lat] } });
const lineFeature = (coordinates: [number, number][]): LineFeature => ({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates } });

/** The route line and the caution stripes as GeoJSON. */
export function routeSources(data: Pick<RouteData, 'line' | 'notes'>): { route: LineFeature; cautions: LineFeatures } {
  return {
    route: lineFeature(data.line.map((p) => [p[0], p[1]])),
    cautions: {
      type: 'FeatureCollection',
      features: data.notes.filter((n) => n.segment && n.segment.length > 1).map((n) => lineFeature(n.segment!)),
    },
  };
}

export interface RouteLayersOptions {
  ids?: LayerIds;
  /** The layers go under this layer of the style (default: on top). */
  beforeId?: string;
  /** Add the caution source even without cautions (a map that shows other routes later). */
  alwaysCautions?: boolean;
  /** Add the layers of a stretch picked on the profile (paintSelection). */
  selection?: boolean;
}

/**
 * The route: its casing under its line, the stretch picked on the profile over it (`selection`), the caution stripes on
 * top. Call at 'style.load'.
 */
export function addRouteLayers(map: MapLibreMap, data: Pick<RouteData, 'line' | 'notes' | 'color'>, look: RouteLook, options: RouteLayersOptions = {}): void {
  const ids = options.ids ?? DEFAULT_IDS;
  const before = options.beforeId;
  const { casing, lineWidth, caution } = look;
  const sources = routeSources(data);
  map.addSource(ids.route, { type: 'geojson', data: sources.route });
  map.addLayer({ id: ids.casing, type: 'line', source: ids.route, layout: ROUND, paint: { 'line-color': casing.color, 'line-width': casing.width, 'line-opacity': casing.opacity } }, before);
  // another route's colour at once (under its placeholder), not in MapLibre's 300 ms
  map.addLayer({ id: ids.line, type: 'line', source: ids.route, layout: ROUND, paint: { 'line-color': mapColor(data.color, map.getContainer()), 'line-color-transition': { duration: 0, delay: 0 }, 'line-width': lineWidth } }, before);

  if (options.selection) addSelectionLayers(map, data, look, { ids, ...(before ? { beforeId: before } : {}) });

  if (options.alwaysCautions || sources.cautions.features.length) {
    map.addSource(ids.cautions, { type: 'geojson', data: sources.cautions });
    map.addLayer({ id: ids.cautionBase, type: 'line', source: ids.cautions, paint: { 'line-color': caution.base, 'line-width': caution.width } }, before);
    map.addLayer({ id: ids.cautionDash, type: 'line', source: ids.cautions, paint: { 'line-color': caution.color, 'line-width': caution.width, 'line-dasharray': caution.dash } }, before);
  }
}

/** Another route on the same layers (a distance tab): its line, colour and cautions. */
export function setRouteData(map: MapLibreMap, data: Pick<RouteData, 'line' | 'notes' | 'color'>, ids: LayerIds = DEFAULT_IDS): void {
  const sources = routeSources(data);
  geojson(map, ids.route)?.setData(sources.route);
  if (map.getLayer(ids.line)) map.setPaintProperty(ids.line, 'line-color', mapColor(data.color, map.getContainer()));
  geojson(map, ids.cautions)?.setData(sources.cautions);
}

const geojson = (map: MapLibreMap, id: string) => map.getSource(id) as { setData(data: unknown): void } | undefined;

/** The layers of a stretch: its casing and line, and the piece marked in it (a climb), empty until paintSelection. */
export function addSelectionLayers(map: MapLibreMap, data: Pick<RouteData, 'color'>, look: RouteLook, options: { ids?: LayerIds; beforeId?: string } = {}): void {
  const ids = options.ids ?? DEFAULT_IDS;
  const before = options.beforeId;
  const { casing, selection } = look;
  map.addSource(ids.selection, { type: 'geojson', data: empty() });
  map.addLayer({ id: ids.selectionCasing, type: 'line', source: ids.selection, layout: ROUND, paint: { 'line-color': casing.color, 'line-width': selection.casingWidth } }, before);
  map.addLayer({ id: ids.selectionLine, type: 'line', source: ids.selection, layout: ROUND, paint: { 'line-color': mapColor(data.color, map.getContainer()), 'line-width': selection.lineWidth } }, before);
  map.addSource(ids.climb, { type: 'geojson', data: empty() });
  map.addLayer({ id: ids.climbLine, type: 'line', source: ids.climb, layout: ROUND, paint: { 'line-color': selection.climbColor, 'line-width': selection.lineWidth } }, before);
}

export interface PaintSelectionOptions {
  ids?: LayerIds;
  /** What 'whole' returns to: the route's bounds. */
  bounds?: LngLatBoundsLike;
  /** The host's MapLibre, for the stretch's bounds. */
  lib: Pick<MapLibre, 'LngLatBounds'>;
  /** Ms of the camera's move; 0 with reduced motion by default. */
  duration?: number;
  maxZoom?: number;
}

/** The climb sources with a climb in them. */
const marking = new WeakSet<object>();

const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Shows the stretch on the map: drawn over the route, the rest of the route faded, the marked piece on top. `fit`
 * 'stretch' frames the marked piece, else the stretch; 'whole' frames `bounds`; null leaves the camera. Returns whether
 * the layers were there to paint (before 'style.load' they are not: paint again then).
 */
export function paintSelection(
  map: MapLibreMap,
  data: Pick<RouteData, 'line' | 'color'>,
  look: RouteLook,
  stretch: Stretch | null,
  fit: 'stretch' | 'whole' | null,
  options: PaintSelectionOptions,
): boolean {
  const ids = options.ids ?? DEFAULT_IDS;
  const duration = options.duration ?? (reducedMotion() ? 0 : 320);
  const coords = stretch ? slice(data.line, stretch.a, stretch.b) : null;
  const marked = stretch?.mark ? slice(data.line, stretch.mark.a, stretch.mark.b) : null;

  const source = geojson(map, ids.selection);
  if (source) {
    const { casing, selection } = look;
    source.setData(coords ? lineFeature(coords) : empty());
    const climb = geojson(map, ids.climb);
    if (climb && (marked || marking.has(climb))) { // none before, none now: nothing to send at every frame of a drag
      climb.setData(marked ? lineFeature(marked) : empty());
      if (marked) marking.add(climb); else marking.delete(climb);
    }
    map.setPaintProperty(ids.selectionLine, 'line-color', mapColor(data.color, map.getContainer()));
    map.setPaintProperty(ids.line, 'line-opacity', coords ? selection.dimOpacity : 1);
    map.setPaintProperty(ids.casing, 'line-opacity', coords ? casing.opacity * selection.dimOpacity : casing.opacity);
  }

  if (fit === 'stretch' && coords) {
    const target = marked ?? coords;
    const box = target.reduce((bb, c) => bb.extend(c), new options.lib.LngLatBounds(target[0]!, target[0]!));
    map.fitBounds(box, { padding: look.padding, duration, maxZoom: options.maxZoom ?? 15 });
  } else if (fit === 'whole' && options.bounds) {
    map.fitBounds(options.bounds, { padding: look.padding, duration });
  }
  return Boolean(source);
}

/** Each layer of the route with the paint property that makes it transparent. */
const fadable = (ids: LayerIds): [string, string][] => [
  [ids.casing, 'line-opacity'], [ids.line, 'line-opacity'], [ids.cautionBase, 'line-opacity'], [ids.cautionDash, 'line-opacity'],
  [ids.selectionCasing, 'line-opacity'], [ids.selectionLine, 'line-opacity'], [ids.climbLine, 'line-opacity'],
  [ids.notes, 'circle-opacity'], [ids.notes, 'circle-stroke-opacity'], [ids.villages, 'text-opacity'], [ids.towns, 'text-opacity'],
];

/**
 * The route's layers transparent at once, or back to their own opacities (then paint the selection again: it dims the
 * route). Transparent, not hidden: MapLibre loads no tiles for a source whose layers are all hidden, and would draw the
 * old tiles for a frame when they come back. With the `look` the casing comes back to its opacity there, else to 1.
 */
export function setRouteVisible(map: MapLibreMap, visible: boolean, ids: LayerIds = DEFAULT_IDS, look?: Pick<RouteLook, 'casing'>): void {
  const transition = visible ? (map.getStyle().transition ?? { duration: 300, delay: 0 }) : { duration: 0, delay: 0 };
  // a transition is a paint property MapLibre's types do not list
  const paint = map.setPaintProperty.bind(map) as (id: string, name: string, value: unknown) => void;
  const present = fadable(ids).filter(([id]) => map.getLayer(id));
  for (const [id, opacity] of present) {
    paint(id, `${opacity}-transition`, { duration: 0, delay: 0 });
    paint(id, opacity, !visible ? 0 : id === ids.casing ? look?.casing.opacity : undefined);
  }
  // later changes (a stretch dimming the route) fade with the style's transition again, once this frame is drawn
  if (visible) {
    map.once('render', () => {
      for (const [id, opacity] of present) if (map.getLayer(id)) paint(id, `${opacity}-transition`, transition);
    });
  }
}

/**
 * The towns and villages the route passes through, labelled beside their points (towns first: placed before villages,
 * then by `rank`); MapLibre keeps the labels that fit. Again on the same map: the new route's places.
 */
export function addPlaces(map: MapLibreMap, data: Pick<RouteData, 'places'>, look: RouteLook, options: { ids?: LayerIds; beforeId?: string } = {}): void {
  const ids = options.ids ?? DEFAULT_IDS;
  const places: PointFeatures = {
    type: 'FeatureCollection',
    features: (data.places ?? []).map((p) => pointFeature(p.lng, p.lat, { name: p.name, town: p.class !== 'village', rank: p.rank ?? 0 })),
  };
  const source = geojson(map, ids.places);
  if (source) { source.setData(places); return; }
  const style = look.places;
  map.addSource(ids.places, { type: 'geojson', data: places });
  const layers: [string, unknown[], string, number][] = [
    [ids.villages, ['!', ['get', 'town']], style.font, style.size],
    [ids.towns, ['get', 'town'], style.townFont, style.townSize],
  ];
  for (const [id, filter, font, size] of layers) {
    map.addLayer({
      id,
      type: 'symbol',
      source: ids.places,
      filter: filter as never,
      layout: {
        'text-field': ['get', 'name'],
        'text-font': [font],
        'text-size': size,
        'symbol-sort-key': ['get', 'rank'],
        'text-variable-anchor': ['left', 'right', 'top', 'bottom', 'top-left', 'top-right', 'bottom-left', 'bottom-right'],
        'text-radial-offset': 0.6,
        'text-justify': 'auto',
        'text-padding': style.padding,
        'text-max-width': 8,
      },
      paint: { 'text-color': style.color, 'text-halo-color': style.halo, 'text-halo-width': style.haloWidth },
    }, options.beforeId);
  }
}

export interface ObstaclesOptions {
  ids?: LayerIds;
  /** Also the map's border, so no label is cut at the edge (drop it while an interactive map moves). */
  edges?: boolean;
  /** Px: the border's squares, half of them inside the map. */
  edge?: number;
  /** What counts as an obstacle: the HTML markers and the map's controls by default. */
  selector?: string;
}

/**
 * The notes `indexes` as points in the route's colour, under the place names: for those over the number of pins. A
 * point's property `note` is its index. Again on the same map: the new route's.
 */
export function addNotePoints(map: MapLibreMap, data: Pick<RouteData, 'notes' | 'color'>, indexes: readonly number[], ids: LayerIds = DEFAULT_IDS): void {
  const source = geojson(map, ids.notes);
  if (!source && !indexes.length) return;
  const points: PointFeatures = { type: 'FeatureCollection', features: indexes.map((i) => pointFeature(data.notes[i]!.lng!, data.notes[i]!.lat!, { note: i })) };
  const color = mapColor(data.color, map.getContainer());
  if (source) {
    source.setData(points);
    map.setPaintProperty(ids.notes, 'circle-color', color);
    return;
  }
  map.addSource(ids.notes, { type: 'geojson', data: points });
  map.addLayer({
    id: ids.notes, type: 'circle', source: ids.notes,
    paint: { 'circle-color': color, 'circle-radius': 5, 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 1.5 },
  }, map.getLayer(ids.villages) ? ids.villages : undefined);
}

/** Squares over a long thin marker at most. */
const MAX_SQUARES = 32;

/**
 * The HTML markers (pins, km labels, arrows), the map's controls and its border as invisible obstacles of the map's own
 * label placement, which does not know them: squares in a symbol layer above all labels, so place names and the
 * style's labels go beside them or are left out. Call again whenever the markers move into new places.
 */
export function obstacles(map: MapLibreMap, options: ObstaclesOptions = {}): void {
  const ids = options.ids ?? DEFAULT_IDS;
  const edge = options.edge ?? 16;
  if (!(edge > 0) || !Number.isFinite(edge)) throw new RangeError(`route-map: obstacles() needs an edge above 0 px, got ${edge}`);
  const container = map.getContainer();
  const frame = container.getBoundingClientRect();
  const scale = frame.width / container.offsetWidth || 1; // the map may be shown scaled (a print preview)
  const features: PointFeature[] = [];
  const square = (x: number, y: number, size: number) => {
    // a transparent image of the square's own size (a data-driven icon-size makes MapLibre's collision boxes larger)
    const image = `${ids.obstacles}-${size}`;
    if (!map.hasImage(image)) map.addImage(image, { width: size, height: size, data: new Uint8Array(size * size * 4) });
    const { lng, lat } = map.unproject([x, y]);
    features.push(pointFeature(lng, lat, { image }));
  };
  container.querySelectorAll<HTMLElement>(options.selector ?? '.maplibregl-marker, .maplibregl-ctrl').forEach((marker) => {
    if (marker.hidden) return;
    const r = marker.getBoundingClientRect();
    let [x, y, w, h] = [(r.left - frame.left) / scale - container.clientLeft, (r.top - frame.top) / scale - container.clientTop, r.width / scale, r.height / scale];
    if (!w || !h) return;
    if (marker.getAttribute('data-part') === 'arrow') {
      // an arrow is turned along the road: the square it fills at any angle
      const side = Math.max(w, h) * Math.SQRT2;
      [x, y, w, h] = [x + w / 2 - side / 2, y + h / 2 - side / 2, side, side];
    }
    // a long thin marker: at most MAX_SQUARES squares, each as wide as it takes
    const squares = Math.min(MAX_SQUARES, Math.max(1, Math.round(w / h)));
    for (let i = 0; i < squares; i += 1) square(x + (w / squares) * (i + 0.5), y + h / 2, Math.round(Math.max(h, w / squares)));
  });
  const [width, height] = [container.offsetWidth, container.offsetHeight];
  if (options.edges ?? true) {
    for (let x = 0; x <= width; x += edge) { square(x, 0, edge); square(x, height, edge); }
    for (let y = edge; y < height; y += edge) { square(0, y, edge); square(width, y, edge); }
  }
  const data: PointFeatures = { type: 'FeatureCollection', features };
  const source = geojson(map, ids.obstacles);
  if (source) { source.setData(data); return; }
  map.addSource(ids.obstacles, { type: 'geojson', data });
  map.addLayer({
    id: ids.obstacles,
    type: 'symbol',
    source: ids.obstacles,
    layout: { 'icon-image': ['get', 'image'], 'icon-allow-overlap': true, 'icon-ignore-placement': false, 'icon-padding': 0 },
  });
}

/**
 * Takes the route off a map: every layer and source of `ids` (route, cautions, stretch, places, obstacles) and the
 * obstacles' images. For a map that stays (the host's own) when the route map is destroyed.
 */
export function removeRouteLayers(map: MapLibreMap, ids: LayerIds = DEFAULT_IDS): void {
  const layers = [ids.obstacles, ids.towns, ids.villages, ids.notes, ids.cautionDash, ids.cautionBase, ids.climbLine, ids.selectionLine, ids.selectionCasing, ids.line, ids.casing];
  for (const id of layers) if (map.getLayer(id)) map.removeLayer(id);
  for (const id of [ids.obstacles, ids.places, ids.notes, ids.cautions, ids.climb, ids.selection, ids.route]) if (map.getSource(id)) map.removeSource(id);
  for (const image of map.listImages()) if (image.startsWith(`${ids.obstacles}-`)) map.removeImage(image);
}
