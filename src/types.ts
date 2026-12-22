/**
 * The data contract: what a route is, and how its map looks. Plain JSON, so a server can render it into the page
 * (`<script type="application/json">`) and the browser hands it over as it is.
 */

/**
 * A point of the route line: longitude, latitude, elevation in metres (null where unknown), km from the start. Across the
 * 180° meridian the longitudes go on (179.9, 180.1), as does the bbox.
 */
export type LinePoint = [lng: number, lat: number, ele: number | null, km: number];

/** A point of the elevation profile: km from the start, elevation in metres. */
export type ProfilePoint = [km: number, ele: number];

/** West, south, east, north. */
export type BBox = [west: number, south: number, east: number, north: number];

/** Something on the route: the start, a refreshment stop, a dangerous stretch, a note. */
export interface RouteNote {
  /** A key of `noteTypes` (by default start, food, drink, caution, info). */
  type: string;
  /** Km from the start; a stretch (caution) ends at `kmTo`. */
  km?: number | null;
  kmTo?: number | null;
  /** Where its pin stands; without it the note has no pin. */
  lat?: number | null;
  lng?: number | null;
  /** The stretch's own line (a caution), drawn as stripes over the route. */
  segment?: [number, number][] | null;
  title?: string | null;
  place?: string | null;
  text?: string | null;
}

/** A town or village the route passes through, labelled on the map. */
export interface RoutePlace {
  name: string;
  lat: number;
  lng: number;
  /** 'town' or 'village' (anything but 'village' counts as a town). */
  class: string;
  /** Lower is more important: placed first when labels collide. */
  rank?: number;
}

export interface RouteData {
  line: LinePoint[];
  profile: ProfilePoint[];
  /** Km. */
  length: number;
  bbox: BBox;
  /** The route's total climbing in metres, as published: a stretch's climbing is scaled to add up to it. */
  ascent?: number;
  /** Metres: a climb or descent counts only once it exceeds this (smooths the noise of measured heights). */
  climbHysteresis?: number;
  notes: RouteNote[];
  places?: RoutePlace[];
  /** The route's colour: any CSS colour, or a variable of the page (`var(--brand)`). What is no colour gives the default. */
  color: string;
}

export interface LineLook {
  color: string;
  width: number;
  opacity: number;
}

/** How the route is drawn on the map. */
export interface RouteLook {
  casing: LineLook;
  lineWidth: number;
  arrows: { spacing: number; min: number };
  caution: { color: string; base: string; width: number; dash: number[] };
  selection: { casingWidth: number; lineWidth: number; dimOpacity: number; climbColor: string };
  places: {
    font: string;
    townFont: string;
    size: number;
    townSize: number;
    color: string;
    halo: string;
    haloWidth: number;
    padding: number;
  };
  /** Px kept around the route when the map frames it. */
  padding: number;
}

/** A stretch of the route, km a to b; `names` of its ends (stops), `mark` a piece shown in it (its longest climb, …). */
export interface Stretch {
  a: number;
  b: number;
  names?: [string, string] | null;
  mark?: { a: number; b: number; kind?: string; text?: string } | null;
}

/** How a route map looks: the map style and the route drawn on it. */
export interface RouteStyle {
  /** A MapLibre style URL or object. */
  styleUrl: string | import('maplibre-gl').StyleSpecification;
  /** Label text fields, first present wins; `{lang}` is the language (localiseLabels). */
  labels: string[];
  /** Only the style's labels whose text field mentions this are localised (names, not road numbers). */
  localiseWhen: string;
  route: RouteLook;
}

/** The host's MapLibre GL JS namespace (`import * as maplibregl from 'maplibre-gl'`, or the one loadMapLibre gives). */
export type MapLibre = typeof import('maplibre-gl');
export type MapLibreMap = import('maplibre-gl').Map;
export type LngLatBoundsLike = import('maplibre-gl').LngLatBoundsLike;
