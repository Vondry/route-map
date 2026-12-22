import type { BBox, LinePoint, ProfilePoint, RouteData, RouteNote, RoutePlace } from './types.js';
import { DEFAULT_CLIMB_HYSTERESIS } from './geometry/meter.js';
import { DEFAULT_COLOR } from './color.js';

/**
 * RouteData from what a project has: a GPX file or a GeoJSON line. km along the line, the bounding box, the elevation
 * profile and the total climbing (counted with `climbHysteresis`) are computed here, in the browser or in Node.
 */
export interface InputOptions {
  color?: string;
  notes?: RouteNote[];
  places?: RoutePlace[];
  /** M (default 2). */
  climbHysteresis?: number;
  /** Points of the elevation profile at most (default 400): a longer one keeps the highest and lowest of each piece. */
  profilePoints?: number;
  /**
   * A track of several segments (GPX <trkseg>, a MultiLineString): `join` (default) rides them in order, the jump from
   * one segment's end to the next one's start counted as a straight line, as GPX tools do — right for a track broken
   * by a lost GPS signal; `longest` keeps the longest segment alone.
   */
  segments?: 'join' | 'longest';
}

type Coordinate = [number, number, number?] | number[];
type LineLike =
  | { type: 'LineString'; coordinates: Coordinate[] }
  | { type: 'MultiLineString'; coordinates: Coordinate[][] }
  | { type: 'Feature'; geometry: LineLike | null; properties?: unknown }
  | { type: 'FeatureCollection'; features: { type: 'Feature'; geometry: LineLike | { type: string } | null }[] };

const EARTH_KM = 6371.0088;
const rad = (deg: number) => (deg * Math.PI) / 180;

/** Great-circle distance in km. */
export function distanceKm(a: readonly (number | null | undefined)[], b: readonly (number | null | undefined)[]): number {
  const dLat = rad(b[1]! - a[1]!);
  const dLng = rad(b[0]! - a[0]!);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[1]!)) * Math.cos(rad(b[1]!)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** The line's segments: one for a LineString, each part of a MultiLineString. */
function segmentsOf(input: LineLike | null): Coordinate[][] {
  switch (input?.type) {
    case 'LineString': return [input.coordinates];
    case 'MultiLineString': return input.coordinates;
    case 'Feature': return segmentsOf(input.geometry);
    case 'FeatureCollection': {
      const line = input.features.find((f) => f.geometry?.type === 'LineString' || f.geometry?.type === 'MultiLineString');
      if (!line) throw new Error('route-map: the FeatureCollection has no LineString');
      return segmentsOf(line.geometry as LineLike);
    }
    default: // GeoJSON of another kind, whatever the types say
      throw new Error(`route-map: a route needs a LineString or a MultiLineString, got ${(input as { type?: string } | null)?.type ?? 'no geometry'}`);
  }
}

const finite = (c: Coordinate) => Number.isFinite(c[0]) && Number.isFinite(c[1]) && Math.abs(c[1]!) <= 90 && Math.abs(c[0]!) <= 180;
const lengthOf = (points: Coordinate[]) => points.reduce((km, c, i) => (i ? km + distanceKm(points[i - 1]!, c) : 0), 0);

/** The segments as one list of points (`join`) or the longest alone; points without a valid position left out. */
function chooseSegments(segments: Coordinate[][], mode: InputOptions['segments']): Coordinate[] {
  const valid = segments.map((points) => points.filter(finite)).filter((points) => points.length);
  if (mode === 'longest') {
    let best: Coordinate[] = [];
    let longest = 0;
    for (const points of valid) { // each measured once
      const km = lengthOf(points);
      if (km > longest) { best = points; longest = km; }
    }
    return best;
  }
  return valid.flat();
}

/** A position as a point of the unit sphere: the nearest there is the nearest by great-circle distance. */
const onSphere = (lng: number, lat: number): [number, number, number] =>
  [Math.cos(rad(lat)) * Math.cos(rad(lng)), Math.cos(rad(lat)) * Math.sin(rad(lng)), Math.sin(rad(lat))];

/**
 * The notes with a position but no km get the km of the line's point nearest to them. The line's trigonometry is done
 * once, not once per note (a GPX file may have thousands of waypoints).
 */
function placeNotes(notes: RouteNote[], line: LinePoint[]): RouteNote[] {
  let sphere: Float64Array | null = null;
  return notes.map((note) => {
    if (note.km != null || note.lat == null || note.lng == null) return note;
    if (!sphere) {
      sphere = new Float64Array(line.length * 3);
      for (let i = 0; i < line.length; i++) sphere.set(onSphere(line[i]![0], line[i]![1]), i * 3);
    }
    const [x, y, z] = onSphere(note.lng, note.lat);
    let best = 0;
    let bestD = Number.POSITIVE_INFINITY;
    for (let i = 0; i < sphere.length; i += 3) {
      const d = (sphere[i]! - x) ** 2 + (sphere[i + 1]! - y) ** 2 + (sphere[i + 2]! - z) ** 2;
      if (d < bestD) { bestD = d; best = i / 3; }
    }
    return { ...note, km: Math.round(line[best]![3] * 10) / 10 };
  });
}

/**
 * The elevation profile from the known heights, from km 0 to the end: every one when they fit into `max` points, else
 * the ends and the highest and lowest of each equal piece of the route, so no summit is cut off.
 */
function profileOf(heights: [number, number, number, number][], km: number, max: number): ProfilePoint[] {
  if (heights.length < 2) return [];
  const all = heights.map((p): ProfilePoint => [p[3], p[2]]);
  if (all[0]![0] > 0) all.unshift([0, all[0]![1]]);
  if (all.at(-1)![0] < km) all.push([km, all.at(-1)![1]]);
  if (all.length <= max) return all;
  const pieces = Math.max(0, Math.floor((max - 2) / 2));
  const out = [all[0]!];
  for (let i = 1, piece = 0; piece < pieces; piece++) {
    const end = piece === pieces - 1 ? Number.POSITIVE_INFINITY : (km * (piece + 1)) / pieces;
    let low: ProfilePoint | null = null;
    let high: ProfilePoint | null = null;
    for (; i < all.length - 1 && all[i]![0] < end; i++) {
      const p = all[i]!;
      if (!low || p[1] < low[1]) low = p;
      if (!high || p[1] > high[1]) high = p;
    }
    if (low && high) out.push(...(low === high ? [low] : low[0] <= high[0] ? [low, high] : [high, low]));
  }
  out.push(all.at(-1)!);
  return out;
}

export function fromCoordinates(coordinates: Coordinate[], options: InputOptions = {}): RouteData {
  const points = coordinates.filter(finite);
  if (points.length < 2) throw new Error('route-map: a route needs at least two points');
  let km = 0;
  let turn = 0; // a route across the 180° meridian goes on past it (179.9, 180.1): its line and bbox stay in one piece
  const line: LinePoint[] = points.map((c, i) => {
    if (i) {
      km += distanceKm(points[i - 1]!, c);
      const step = c[0]! - points[i - 1]![0]!;
      if (Math.abs(step) > 180) turn -= 360 * Math.sign(step);
    }
    const ele = c[2];
    return [c[0]! + turn, c[1]!, typeof ele === 'number' && Number.isFinite(ele) ? ele : null, km];
  });
  const bbox: BBox = line.reduce<BBox>((b, p) => [Math.min(b[0], p[0]), Math.min(b[1], p[1]), Math.max(b[2], p[0]), Math.max(b[3], p[1])],
    [Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY]);

  const hysteresis = options.climbHysteresis ?? DEFAULT_CLIMB_HYSTERESIS;
  const heights = line.filter((p) => p[2] != null) as [number, number, number, number][];
  let ascent = 0;
  let anchor = heights[0]?.[2] ?? 0;
  for (const p of heights) {
    if (p[2] - anchor >= hysteresis) { ascent += p[2] - anchor; anchor = p[2]; }
    else if (anchor - p[2] >= hysteresis) anchor = p[2];
  }

  return {
    line,
    profile: profileOf(heights, km, options.profilePoints ?? 400),
    length: km,
    bbox,
    ascent: Math.round(ascent),
    climbHysteresis: hysteresis,
    notes: placeNotes(options.notes ?? [], line),
    places: options.places ?? [],
    color: options.color ?? DEFAULT_COLOR,
  };
}

/** From a GeoJSON LineString / MultiLineString, a Feature of one, or the first one in a FeatureCollection. */
export function fromGeoJSON(input: LineLike, options: InputOptions = {}): RouteData {
  return fromCoordinates(chooseSegments(segmentsOf(input), options.segments), options);
}

/** An attribute or a text as a number: a missing or empty one is NaN (Number('') would be 0, a point off the coast of Africa). */
const toNumber = (value: string | null) => (value == null || value.trim() === '' ? Number.NaN : Number(value));

/** The element's own children of this name: files nest elements (a <link> has a <type> too), also by the thousand to harm. */
function childrenOf(element: Element, name: string): Element[] {
  const out: Element[] = [];
  for (let node = element.firstChild; node; node = node.nextSibling) if (node.nodeName === name) out.push(node as Element);
  return out;
}

/** The text of the element's first child of this name, without what is nested in it; '' without one. */
function textOf(element: Element, name: string): string {
  let text = '';
  for (let node = childrenOf(element, name)[0]?.firstChild; node; node = node.nextSibling) {
    if (node.nodeType === 3 || node.nodeType === 4) text += node.nodeValue ?? ''; // text, CDATA
  }
  return text.trim();
}

export interface GpxOptions extends InputOptions {
  /**
   * A DOMParser where there is none (Node: from linkedom, xmldom, …). A GPX file from a visitor is untrusted XML: pick a
   * parser that does not resolve external entities (a browser's never does, nor do linkedom and @xmldom/xmldom).
   */
  parser?: DOMParser;
  /** A waypoint's note type: by default its <type>, else `info`. */
  waypointType?: (waypoint: { name: string; type: string; sym: string; desc: string }) => string;
}

/**
 * From a GPX file's text: its track (else its route) points with their heights; its waypoints become notes (of the
 * waypoint's <type>, else `info`; `waypointType` decides otherwise), placed at the km of the nearest point of the line.
 */
export function fromGpx(text: string, options: GpxOptions = {}): RouteData {
  const doc = (options.parser ?? new DOMParser()).parseFromString(text, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length) throw new Error('route-map: not a valid GPX file');
  const point = (el: Element): Coordinate => [toNumber(el.getAttribute('lon')), toNumber(el.getAttribute('lat')), toNumber(textOf(el, 'ele'))];
  // a track's segments, else the route's points as one segment
  const tracks = [...doc.getElementsByTagName('trkseg')].map((seg) => childrenOf(seg, 'trkpt').map(point));
  const route = [...doc.getElementsByTagName('rtept')].map(point);
  const segments = tracks.some((t) => t.length) ? tracks : [route];
  const coordinates = chooseSegments(segments, options.segments);
  const waypoints: RouteNote[] = [...doc.getElementsByTagName('wpt')].map((el) => {
    const read = (tag: string) => el.getElementsByTagName(tag)[0]?.textContent?.trim() ?? '';
    const waypoint = { name: read('name'), type: read('type'), sym: read('sym'), desc: read('desc') };
    return {
      type: options.waypointType?.(waypoint) || waypoint.type || 'info',
      title: waypoint.name || null,
      text: waypoint.desc || null,
      lat: toNumber(el.getAttribute('lat')),
      lng: toNumber(el.getAttribute('lon')),
    };
  }).filter((note) => finite([note.lng, note.lat])); // MapLibre throws on a position off the globe
  return fromCoordinates(coordinates, { ...options, notes: [...waypoints, ...(options.notes ?? [])] });
}
