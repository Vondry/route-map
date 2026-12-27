import type { BBox, LinePoint, ProfilePoint, RouteData, RouteNote, RoutePlace } from './types.js';
import { DEFAULT_CLIMB_HYSTERESIS } from './geometry/meter.js';
import { DEFAULT_COLOR } from './color.js';
import { nearestOn } from './nearest.js';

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

/** A list GeoJSON must have there: a visitor's file may lack it, whatever the types say. */
function listOf<T>(value: T[], of: string, name: string): T[] {
  if (!Array.isArray(value)) throw new Error(`route-map: the ${of} has no ${name}`);
  return value;
}

/** The line's segments: one for a LineString, each part of a MultiLineString. */
function segmentsOf(input: LineLike | null): Coordinate[][] {
  switch (input?.type) {
    case 'LineString': return [listOf(input.coordinates, 'LineString', 'coordinates')];
    case 'MultiLineString': return listOf(input.coordinates, 'MultiLineString', 'coordinates').filter(Array.isArray);
    case 'Feature': return segmentsOf(input.geometry);
    case 'FeatureCollection': {
      const line = listOf(input.features, 'FeatureCollection', 'features').find((f) => f?.geometry?.type === 'LineString' || f?.geometry?.type === 'MultiLineString');
      if (!line) throw new Error('route-map: the FeatureCollection has no LineString');
      return segmentsOf(line.geometry as LineLike);
    }
    default: // GeoJSON of another kind, whatever the types say
      throw new Error(`route-map: a route needs a LineString or a MultiLineString, got ${(input as { type?: string } | null)?.type ?? 'no geometry'}`);
  }
}

const finite = (c: Coordinate) => Array.isArray(c) && Number.isFinite(c[0]) && Number.isFinite(c[1]) && Math.abs(c[1]!) <= 90 && Math.abs(c[0]!) <= 180;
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

/** The notes with a position but no km get the km of the line's point nearest to them. */
function placeNotes(notes: RouteNote[], line: LinePoint[]): RouteNote[] {
  let nearest: ReturnType<typeof nearestOn> | null = null;
  return notes.map((note) => {
    if (note.km != null || note.lat == null || note.lng == null) return note;
    nearest ??= nearestOn(line);
    return { ...note, km: Math.round(line[nearest(note.lng, note.lat)]![3] * 10) / 10 };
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
  const last = all[all.length - 1]!;
  if (last[0] < km) all.push([km, last[1]]);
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
  out.push(all[all.length - 1]!);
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

const to = (digits: number) => (value: number) => Number(value.toFixed(digits));
const degrees = to(6);
const metres = to(3);
const height = to(1);

/**
 * The same route in about half the JSON, to send it to the browser: positions to 0.1 m, heights to 0.1 m, km to 1 m. The
 * `from…` functions keep every digit of the km they compute.
 */
export function compactRoute(data: RouteData): RouteData {
  return {
    ...data,
    line: data.line.map(([lng, lat, ele, km]) => [degrees(lng), degrees(lat), ele === null ? null : height(ele), metres(km)]),
    profile: data.profile.map(([km, ele]) => [metres(km), height(ele)]),
    length: metres(data.length),
    bbox: data.bbox.map(degrees) as BBox,
    notes: data.notes.map((n) => (n.segment ? { ...n, segment: n.segment.map(([lng, lat]) => [degrees(lng), degrees(lat)]) } : n)),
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
  // an entity repeats a long text by a few letters, and Safari puts in as many as a file asks for; GPX has none
  if (text.includes('<!ENTITY')) throw new Error('route-map: not a valid GPX file (it declares entities)');
  const parser = options.parser ?? new DOMParser();
  let doc: Document | undefined;
  try {
    doc = parser.parseFromString(text, 'application/xml');
  } catch (error) { // a browser's gives a document that says so, others throw
    throw new Error(`route-map: not a valid GPX file (${error instanceof Error ? error.message : String(error)})`, { cause: error });
  }
  const root = doc?.documentElement as Element | null | undefined; // none for a text without any element, by some parsers
  if (!doc || !root || doc.getElementsByTagName('parsererror').length) throw new Error('route-map: not a valid GPX file');
  // the prefix of the file's elements, if they have one (<gpx:trkpt>): an extension's elements have another, or none
  // (no regular expression: on a name of 40,000 letters one takes seconds)
  const prefix = root.nodeName.slice(0, root.nodeName.lastIndexOf(':') + 1);
  const all = (name: string): Element[] => {
    const found = doc.getElementsByTagName(prefix + name);
    return Array.from({ length: found.length }, (_, i) => found.item(i)!); // not every parser's list can be iterated
  };
  const point = (el: Element): Coordinate => [toNumber(el.getAttribute('lon')), toNumber(el.getAttribute('lat')), toNumber(textOf(el, `${prefix}ele`))];
  // a track's segments, else the route's points as one segment
  const tracks = all('trkseg').map((seg) => childrenOf(seg, `${prefix}trkpt`).map(point));
  const route = all('rtept').map(point);
  const segments = tracks.some((t) => t.length) ? tracks : [route];
  const coordinates = chooseSegments(segments, options.segments);
  const waypoints: RouteNote[] = all('wpt').map((el) => {
    const read = (name: string) => textOf(el, prefix + name);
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
