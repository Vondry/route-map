import type { Marker } from 'maplibre-gl';
import { arrowCount, arrowPlaces, type ArrowPlaces } from './geometry/arrows.js';
import { pointAt } from './geometry/line.js';
import { cssColor } from './color.js';
import { asPart, s, toElement, type Classes } from './dom.js';
import { layerIds, type LayerIds } from './layers.js';
import type { MapLibre, MapLibreMap, RouteData, RouteLook } from './types.js';

/**
 * The marks along the route line: arrows of the riding direction, which follow the map's zoom, and a km label every
 * `kmStep` km. Both keep clear of each other and of the map's pins:
 *
 * - An arrow stands only where it covers nothing and nothing covers it: no pin, km label or other arrow, no name or
 *   road number of the map, not cut by the edge. Where a piece of the route has no such place, its arrow takes the room
 *   of a map label (which yields through `obstacles`), else of a km label (which moves aside or is left out), else of a
 *   marker that allows it (`data-yields`). Never of a pin, another arrow or the edge. Every piece in view gets its
 *   arrow, so a small map still has at least `look.arrows.min`.
 * - A km label stands right of its point, else left, above or below: the first side that covers no pin, arrow or other
 *   label. Left out without one.
 *
 * Placed when the map has settled ('idle' after a move, a zoom or a resize), when its own labels are placed too.
 */
export interface TrackMarkersOptions {
  look: Pick<RouteLook, 'arrows' | 'padding'>;
  /** Draw the arrows, the km labels (default both). */
  arrows?: boolean;
  kmLabels?: boolean;
  /** 2 for every other km label (a small printed map). */
  every?: number;
  /** Km between two km labels (more on a route that would have over 100 of them). */
  kmStep?: number;
  /** After each placing (the labels' obstacles can follow). */
  onDraw?: () => void;
  /** The km label's text. */
  kmText?: (km: number) => string;
  /** Your own arrow icon (turned along the road by the library) and km label. */
  render?: { arrow?: (color: string) => Element | string; kmLabel?: (km: number, text: string) => Element | string };
  classes?: Classes;
  ids?: LayerIds;
  /** Px: the arrow's box, the room kept around it, between two arrows at least. */
  arrowSize?: number;
  arrowRoom?: number;
  arrowApart?: number;
  /** Ms between new arrows appearing (the CSS animation reads --rm-arrow-delay). */
  stagger?: number;
  /** Px between a km label and its point, kept free between a km label and a pin. */
  kmGap?: number;
  kmRoom?: number;
}

export interface TrackMarkers {
  /** Whether the arrows stand where they belong (no move since the last placing). */
  settled(): boolean;
  /** The km of the arrows now on the map. */
  arrows(): number[];
  remove(): void;
}

type Box = [x0: number, y0: number, x1: number, y1: number];

const isArrow = (el: Element) => el.getAttribute('data-part') === 'arrow';
const isKm = (el: Element) => el.getAttribute('data-part') === 'km-label';
const isPin = (el: Element) => !isArrow(el) && !isKm(el);
const yields = (el: HTMLElement) => el.dataset.yields !== undefined;
const overlaps = ([x0, y0, x1, y1]: Box, room: number) => ([a0, b0, a1, b1]: Box) => x1 + room > a0 && x0 - room < a1 && y1 + room > b0 && y0 - room < b1;

/** Km labels and arrows (the whole route in view) at most. A broken or hostile recording may be millions of km long. */
const MAX_KM_LABELS = 100;
const MAX_ARROWS = 200;

/** Km between two km labels: `step`, or 2, 5, 10, 20 … times as much on a route too long for it. */
function labelStep(length: number, step: number): number {
  const base = step > 0 ? step : 10;
  const over = length / base / MAX_KM_LABELS;
  if (!(over > 1)) return base;
  const ten = 10 ** Math.floor(Math.log10(over));
  return base * ten * ([1, 2, 5].find((n) => n * ten >= over) ?? 10);
}

type Measured = { el: HTMLElement; box: Box }[];

/**
 * The map's visible HTML markers, each with its box in the map's own pixels (from inside its border; the map may be
 * shown scaled), all measured in one go. An arrow's box is the square it fills at any angle around its centre: it is
 * turned along the road and grows in as it appears.
 */
function measure(map: MapLibreMap, arrowReach: number): Measured {
  const container = map.getContainer();
  const frame = container.getBoundingClientRect();
  const scale = frame.width / container.offsetWidth || 1;
  const out: Measured = [];
  for (const el of container.querySelectorAll<HTMLElement>('.maplibregl-marker')) {
    if (el.hidden) continue;
    let r: { left: number; top: number; right: number; bottom: number; width: number; height: number } = el.getBoundingClientRect();
    if (isArrow(el)) {
      const [x, y, reach] = [(r.left + r.right) / 2, (r.top + r.bottom) / 2, arrowReach * scale];
      r = { left: x - reach, top: y - reach, right: x + reach, bottom: y + reach, width: 2 * reach, height: 2 * reach };
    }
    if (!r.width || !r.height) continue;
    out.push({
      el,
      box: [
        (r.left - frame.left) / scale - container.clientLeft,
        (r.top - frame.top) / scale - container.clientTop,
        (r.right - frame.left) / scale - container.clientLeft,
        (r.bottom - frame.top) / scale - container.clientTop,
      ],
    });
  }
  return out;
}

const boxesOf = (measured: Measured, keep: (el: HTMLElement) => boolean): Box[] => measured.filter(({ el }) => keep(el)).map(({ box }) => box);

function defaultArrow(color: string, size: number): SVGElement {
  const svg = s('svg', null, undefined, { width: size, height: size, viewBox: '0 0 18 18' });
  const path = s('path', null, undefined, { d: 'M9 2 L15 14 L9 11 L3 14 Z', 'stroke-width': 2, 'stroke-linejoin': 'round' });
  path.style.fill = 'var(--rm-arrow-fill, #fff)';
  path.style.stroke = `var(--rm-arrow-stroke, ${color})`;
  svg.append(path);
  return svg;
}

export function addTrackMarkers(
  map: MapLibreMap,
  data: Pick<RouteData, 'line' | 'length' | 'bbox' | 'color'>,
  lib: Pick<MapLibre, 'Marker' | 'LngLatBounds'>,
  options: TrackMarkersOptions,
): TrackMarkers {
  const every = options.every ?? 1;
  const step = labelStep(data.length, (options.kmStep ?? 10) * every);
  const size = options.arrowSize ?? 18;
  const room = options.arrowRoom ?? 4;
  const apart = options.arrowApart ?? 48;
  const stagger = options.stagger ?? 50;
  const kmGap = options.kmGap ?? 8;
  const kmRoom = options.kmRoom ?? 2;
  const ids = options.ids ?? layerIds();
  const kmText = options.kmText ?? ((km: number) => `${km} km`);
  const reach = (size / 2) * Math.SQRT2;
  const { classes, render } = options;
  const color = cssColor(data.color);

  const marker = (element: HTMLElement, k: number, extra: Record<string, unknown> = {}) =>
    new lib.Marker({ element, ...extra }).setLngLat(pointAt(data.line, k)).addTo(map);

  const labels: Marker[] = [];
  for (let k = step; options.kmLabels !== false && k < data.length; k += step) {
    const text = kmText(k);
    const custom = render?.kmLabel?.(k, text);
    const element = asPart(custom ? toElement(custom) as HTMLElement : document.createElement('span'), 'km-label', classes);
    if (!custom) element.textContent = text;
    element.setAttribute('aria-hidden', 'true');
    labels.push(marker(element, k, { anchor: 'left', offset: [kmGap, 0] }));
  }

  /** Each km label on the first free side of its point, else left out. */
  const placeKmLabels = (measured: Measured) => {
    const pins = boxesOf(measured, (el) => !isKm(el));
    const taken: Box[] = [];
    // all shown first, then all measured: one layout, not one per label
    for (const label of labels) label.getElement().hidden = false;
    const sizes = labels.map((label) => [label.getElement().offsetWidth, label.getElement().offsetHeight] as const);
    labels.forEach((label, i) => {
      const el = label.getElement();
      const [w, h] = sizes[i]!;
      const p = map.project(label.getLngLat());
      // anchor 'left': the offset moves the label's left middle away from its point
      const sides: [number, number][] = [[kmGap, 0], [-(w + kmGap), 0], [-w / 2, -(h / 2 + kmGap)], [-w / 2, h / 2 + kmGap]];
      const side = sides.find(([dx, dy]) => {
        const box: Box = [p.x + dx, p.y + dy - h / 2, p.x + dx + w, p.y + dy + h / 2];
        return !pins.some(overlaps(box, kmRoom)) && !taken.some(overlaps(box, kmRoom));
      });
      if (!side) { el.hidden = true; return; }
      taken.push([p.x + side[0], p.y + side[1] - h / 2, p.x + side[0] + w, p.y + side[1] + h / 2]);
      label.setOffset(side);
    });
  };
  // clear of the pins from the first frame (add the pins before these marks), again whenever the map settles
  placeKmLabels(measure(map, reach));

  const whole = new lib.LngLatBounds([data.bbox[0], data.bbox[1]], [data.bbox[2], data.bbox[3]]);
  const arrows = new Map<number, Marker>();
  let count = 0;
  let places: ArrowPlaces | null = null;
  let dirty = true;

  // the map's own text and icons, not the route's place names (they make room for the arrows) nor the obstacles
  // (asked layer by layer: getStyle() would copy the whole style at every placing)
  const symbolLayers = () => map.getLayersOrder()
    .filter((id) => id !== ids.obstacles && id !== ids.villages && id !== ids.towns && map.getLayer(id)?.type === 'symbol');

  const draw = () => {
    if (!dirty) return;
    dirty = false;
    placeKmLabels(measure(map, reach)); // first: the arrows keep clear of the labels where they now stand
    const full = map.cameraForBounds(whole, { padding: options.look.padding })?.zoom ?? map.getZoom();
    const fitting = Math.min(MAX_ARROWS, arrowCount(data, full, options.look.arrows));
    if (fitting !== count || !places) {
      count = fitting;
      places = arrowPlaces(data, count);
    }
    const level = Math.max(0, Math.min(places.maxLevel, Math.round(map.getZoom() - full)));
    const view = map.getBounds();
    const [w, south, e, n] = [view.getWest(), view.getSouth(), view.getEast(), view.getNorth()];
    // the copy of the world the map is on: past the 180° meridian its longitudes start again at -180
    const world = 360 * Math.round((map.getCenter().lng - (data.bbox[0] + data.bbox[2]) / 2) / 360);
    const container = map.getContainer();
    const [width, height] = [container.offsetWidth, container.offsetHeight];
    // the markers that gave way to an arrow come back: the arrows are placed anew
    for (const el of container.querySelectorAll<HTMLElement>('.maplibregl-marker[data-yields]')) el.hidden = false;
    const before = measure(map, reach);
    const blocked = boxesOf(before, (el) => !isArrow(el));
    const pins = boxesOf(before, isPin);
    const fixed = boxesOf(before, (el) => isPin(el) && !yields(el));
    const layers = symbolLayers();
    const r = size / 2 + room;
    // each place on the screen projected once per placing
    const projected = new Map<number, { x: number; y: number }>();
    const at = (k: number) => {
      let p = projected.get(k);
      if (!p) {
        const [lng, lat] = pointAt(data.line, k);
        projected.set(k, (p = map.project([lng + world, lat])));
      }
      return p;
    };
    // tier 0: clear of everything; 1: the map's names yield; 2: the km labels too; 3: markers with data-yields too
    const clear = (k: number, placed: readonly number[], tier: number) => {
      const p = at(k);
      if (p.x < r || p.y < r || p.x > width - r || p.y > height - r) return false;
      const boxes = tier < 2 ? blocked : tier < 3 ? pins : fixed;
      if (boxes.some(([x0, y0, x1, y1]) => p.x + r > x0 && p.x - r < x1 && p.y + r > y0 && p.y - r < y1)) return false;
      if (placed.some((q) => { const o = at(q); return Math.hypot(o.x - p.x, o.y - p.y) < apart; })) return false;
      return tier > 0 || !layers.length || !map.queryRenderedFeatures([[p.x - r, p.y - r], [p.x + r, p.y + r]], { layers }).length;
    };
    const wanted = new Set(options.arrows === false ? [] : places.at(level, ([lng, lat]) => lng + world > w && lng + world < e && lat > south && lat < n, clear));
    for (const [k, m] of arrows) if (!wanted.has(k)) { m.remove(); arrows.delete(k); }
    let fresh = 0;
    for (const k of [...wanted].sort((a, b) => a - b)) {
      let m = arrows.get(k);
      if (!m) {
        const element = asPart(document.createElement('div'), 'arrow', classes);
        element.setAttribute('aria-hidden', 'true');
        const custom = render?.arrow?.(color);
        element.append(asPart(custom ? toElement(custom) : defaultArrow(color, size), 'arrow-icon', classes));
        element.style.setProperty('--rm-arrow-delay', `${stagger * fresh++}ms`);
        m = marker(element, k, { rotationAlignment: 'map' }); // the visitor may turn the map: the arrow goes with the road
        arrows.set(k, m);
        // under the pins and the km labels whenever it was drawn; moved once only (moving it replays its appearing)
        map.getCanvas().after(element);
      }
      (m.getElement().firstElementChild as HTMLElement | SVGElement).style.transform = `rotate(${places.bearing(level, k).toFixed(0)}deg)`;
    }
    // a marker that may yield and lies on an arrow gives way; a km label whose room an arrow took moves aside
    const after = measure(map, reach);
    const taken = boxesOf(after, isArrow);
    if (taken.length) {
      for (const { el, box } of after) if (yields(el) && taken.some(overlaps(box, 0))) el.hidden = true;
    }
    placeKmLabels(after.filter(({ el }) => !el.hidden));
    options.onDraw?.();
  };
  const changed = () => { dirty = true; };
  const resized = () => { dirty = true; map.triggerRepaint(); };
  map.on('moveend', changed);
  map.on('resize', resized);
  map.on('idle', draw);
  map.triggerRepaint(); // an 'idle' for the first placing, also on a map that is idle already

  return {
    settled: () => !dirty,
    arrows: () => [...arrows.keys()].sort((a, b) => a - b),
    remove() {
      map.off('moveend', changed);
      map.off('resize', resized);
      map.off('idle', draw);
      for (const m of [...labels, ...arrows.values()]) m.remove();
      arrows.clear();
      // the markers that gave way to an arrow come back
      for (const el of map.getContainer().querySelectorAll<HTMLElement>('.maplibregl-marker[data-yields]')) el.hidden = false;
    },
  };
}

