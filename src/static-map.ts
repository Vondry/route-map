import type { MapOptions } from 'maplibre-gl';
import { cssColor } from './color.js';
import { asPart, namePin, toElement, type Classes } from './dom.js';
import { createTranslator, noteTitle, type Translator, type TranslatorOptions } from './i18n.js';
import { localiseLabels, DEFAULT_LABEL_RULE } from './labels.js';
import { addNotePoints, addPlaces, addRouteLayers, layerIds, obstacles, type LayerIds } from './layers.js';
import { routeLook, type DeepPartial } from './look.js';
import { addTrackMarkers, type TrackMarkers, type TrackMarkersOptions } from './markers.js';
import { pxPerKm } from './geometry/line.js';
import { MAX_PINS, placeNotes, type NoteTypes } from './notes.js';
import { clearState, setState } from './state.js';
import { DEFAULT_STYLE_URL } from './style-url.js';
import type { MapLibre, MapLibreMap, RouteData, RouteLook, RouteNote } from './types.js';

/**
 * A route map for paper or a picture: not interactive, drawn at print resolution, its picture kept so the browser can
 * print the canvas or `snapshot()` can copy it. Its arrows, km labels and place names keep clear of each other as on
 * the interactive map; with less than `kmLabelRoom` px between two km labels only every other one is drawn.
 *
 * The map data's credit is written out in its corner, as the data's licences ask for (© OpenStreetMap contributors, …).
 * `mapOptions: { attributionControl: false }` leaves it out: put the credit beside the map then.
 */
export interface StaticRouteMapOptions extends TranslatorOptions {
  lib: MapLibre;
  styleUrl?: string | import('maplibre-gl').StyleSpecification;
  labels?: { labels: readonly string[]; localiseWhen: string } | false;
  look?: DeepPartial<RouteLook>;
  translator?: Translator;
  classes?: Classes;
  render?: {
    pin?: (note: RouteNote, title: string) => Element | string;
    arrow?: NonNullable<TrackMarkersOptions['render']>['arrow'];
    kmLabel?: NonNullable<TrackMarkersOptions['render']>['kmLabel'];
  };
  /** Device pixels per CSS pixel, at least (an ordinary monitor's 1 would print at 96 dpi). */
  pixelRatio?: number;
  /** Which note types are stops, cautions, the start: with over `maxPins` notes they get their pins first. */
  noteTypes?: NoteTypes;
  /** Notes with a pin at most (default 1000); the others are points drawn by the map. */
  maxPins?: number;
  /** Px wanted between two km labels (10 km apart) before every other one is left out. */
  kmLabelRoom?: number;
  /** Ms: ready anyway after this (the tiles may never come — print what there is); without a style by then, an error. */
  readyAfter?: number;
  ids?: LayerIds;
  mapOptions?: Partial<MapOptions>;
}

export interface StaticRouteMap {
  readonly map: MapLibreMap;
  /**
   * Resolves when the map is drawn whole with its marks in place (or after `readyAfter`); rejects when its style does not
   * load: there is no map to print. The container's data-rm-state is then "error" (else "loading", "live").
   */
  ready(): Promise<void>;
  /** After the container's size changed: frames the route again (with another km label room); resolves when drawn, rejects as ready() does. */
  refit(options?: { kmLabelRoom?: number }): Promise<void>;
  /** The map's picture as it is now (PNG): the canvas alone, without the pins, the marks and the credit. Put the credit beside it. */
  snapshot(): Promise<Blob | null>;
  destroy(): void;
}

/** Throws when there is nothing to draw: a line of fewer than two points, no WebGL. */
export function createStaticRouteMap(container: HTMLElement, data: RouteData, options: StaticRouteMapOptions): StaticRouteMap {
  if (!(data?.line?.length > 1)) throw new Error('route-map: a route needs at least two points');
  const { lib } = options;
  const look = routeLook(options.look);
  const ids = options.ids ?? layerIds();
  const tr = options.translator ?? createTranslator(options);
  let room = options.kmLabelRoom ?? 50;
  const readyAfter = options.readyAfter ?? 8000;
  const rule = options.labels === false ? null : options.labels ?? DEFAULT_LABEL_RULE;
  const bounds = new lib.LngLatBounds([data.bbox[0], data.bbox[1]], [data.bbox[2], data.bbox[3]]);

  const map = new lib.Map({
    container,
    style: options.styleUrl ?? DEFAULT_STYLE_URL,
    bounds,
    fitBoundsOptions: { padding: look.padding },
    interactive: false,
    cooperativeGestures: false,
    pixelRatio: Math.max(options.pixelRatio ?? 2, typeof devicePixelRatio === 'number' ? devicePixelRatio : 1),
    trackResize: false, // refit() follows the page; printing must not touch the drawn picture
    fadeDuration: 0,
    canvasContextAttributes: { preserveDrawingBuffer: true },
    attributionControl: { compact: false }, // written out: nobody can open an ⓘ on paper
    locale: tr.locale,
    ...options.mapOptions,
  });
  const owner = {}; // of the container's state
  let styleLoaded = false;
  let failure: Error | null = null; // why there is no map: its style did not load
  let placed = false; // the arrows were just placed: the labels make room for them in the next frame
  let track: { every: number; marks: TrackMarkers | null } = { every: 0, marks: null };

  const waiting: { resolve(): void; reject(error: Error): void }[] = [];
  let timer: ReturnType<typeof setTimeout> | undefined;
  let isReady = false;
  let destroyed = false;
  const wait = () => new Promise<void>((resolve, reject) => waiting.push({ resolve, reject }));
  /** Whoever waits, who then waits no more. */
  const waiters = () => waiting.splice(0);
  const done = () => {
    clearTimeout(timer);
    isReady = true;
    setState(container, owner, 'live');
    for (const { resolve } of waiters()) resolve();
  };
  const fail = (error: Error) => {
    clearTimeout(timer);
    failure = error;
    setState(container, owner, 'error');
    if (!waiting.length) console.error(error); // MapLibre does not log it: we listen
    for (const { reject } of waiters()) reject(error);
  };
  const busy = () => {
    isReady = false;
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (styleLoaded) done();
      else fail(new Error(`route-map: the map style did not load in ${readyAfter / 1000} s`));
    }, readyAfter);
  };
  // only until the style is there: a tile's error is not the map's, and MapLibre logs what nobody listens to
  const onError = ({ error }: { error?: unknown }) =>
    fail(error instanceof Error ? error : new Error(`route-map: ${error ? String(error) : 'the map style did not load'}`));

  // the marks along the route, every other km label on a small map
  const drawTrack = () => {
    const every = pxPerKm(map.getZoom(), map.getCenter().lat) * 10 < room ? 2 : 1;
    if (every === track.every) return;
    track.marks?.remove();
    track = {
      every,
      marks: addTrackMarkers(map, data, lib, {
        look,
        every,
        ids,
        kmText: (km) => tr.t('RouteMarkers.Km', { km: tr.number(km) }),
        ...(options.classes ? { classes: options.classes } : {}),
        render: { ...(options.render?.arrow ? { arrow: options.render.arrow } : {}), ...(options.render?.kmLabel ? { kmLabel: options.render.kmLabel } : {}) },
        onDraw: () => { placed = true; obstacles(map, { ids }); },
      }),
    };
  };
  const onIdle = () => {
    if (placed) { placed = false; return; } // the next 'idle' has the labels placed around the new marks
    done();
  };
  /** Heard after the marks' own 'idle', which places them: new marks add theirs at the end. */
  const listenLast = () => { map.off('idle', onIdle); map.on('idle', onIdle); };

  const takeDown = () => {
    clearTimeout(timer);
    map.off('error', onError);
    track.marks?.remove();
    map.remove();
    clearState(container, owner);
  };

  try {
    container.style.setProperty('--rm-route-color', cssColor(data.color));
    map.getCanvas().setAttribute('aria-label', tr.t('RouteMap.Region'));
    setState(container, owner, 'loading');
    const { pins, points } = placeNotes(data.notes, options.maxPins ?? MAX_PINS, options.noteTypes);
    map.on('error', onError);
    map.on('style.load', () => {
      styleLoaded = true;
      map.off('error', onError);
      if (failure) { // a slow one, or another given by the host
        failure = null;
        setState(container, owner, 'loading');
        busy();
      }
      if (rule) localiseLabels(map, tr.language.split('-')[0]!.toLowerCase(), rule);
      addRouteLayers(map, data, look, { ids });
      addNotePoints(map, data, points, ids);
      addPlaces(map, data, look, { ids });
      obstacles(map, { ids });
    });
    for (const i of pins) {
      const n = data.notes[i]!;
      const title = noteTitle(tr, n);
      const custom = options.render?.pin?.(n, title);
      const element = asPart(custom ? toElement(custom) : document.createElement('span'), 'pin', options.classes) as HTMLElement;
      element.setAttribute('data-type', n.type);
      namePin(element, title, false);
      new lib.Marker({ element }).setLngLat([n.lng!, n.lat!]).addTo(map);
    }
    drawTrack();
    busy();
    listenLast();
  } catch (error) { // a render hook, a note off the globe: the caller gets no map to take down
    takeDown();
    throw error;
  }

  return {
    map,
    ready: () => (isReady || destroyed ? Promise.resolve() : failure ? Promise.reject(failure) : wait()),
    refit(next = {}) {
      if (destroyed) return Promise.resolve();
      if (next.kmLabelRoom !== undefined) room = next.kmLabelRoom;
      if (!failure) busy();
      map.resize();
      map.fitBounds(bounds, { padding: look.padding, duration: 0 });
      drawTrack();
      listenLast();
      if (map.isStyleLoaded()) obstacles(map, { ids });
      map.triggerRepaint(); // an 'idle' also when the map kept its size
      return failure ? Promise.reject(failure) : wait();
    },
    snapshot: () => new Promise((resolve) => map.getCanvas().toBlob(resolve)),
    destroy() {
      destroyed = true;
      takeDown();
      // whoever waits for ready() goes on; the container is not marked live: there is no map
      for (const { resolve } of waiters()) resolve();
    },
  };
}
