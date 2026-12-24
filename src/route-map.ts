import type { MapLayerMouseEvent, Marker, MapOptions, Popup } from 'maplibre-gl';
import { cssColor } from './color.js';
import { asPart, h, namePin, spokenText, toElement, type Classes } from './dom.js';
import { emitter, type Listener } from './events.js';
import { createTranslator, noteTitle as titleOf, type Translator, type TranslatorOptions } from './i18n.js';
import { foldCredit, localiseLabels, DEFAULT_LABEL_RULE } from './labels.js';
import { mapLibreIn } from './maplibre.js';
import {
  addNotePoints, addPlaces, addRouteLayers, layerIds, obstacles, paintSelection, removeRouteLayers, setRouteData, setRouteVisible, type LayerIds,
} from './layers.js';
import { routeLook, type DeepPartial } from './look.js';
import { addTrackMarkers, type TrackMarkers, type TrackMarkersOptions } from './markers.js';
import { MAX_PINS, placeNotes } from './notes.js';
import { parkElement, restoreElement, type ParkOptions } from './park.js';
import { onRoute, createElevationProfile, type ElevationProfile, type ElevationProfileOptions } from './profile.js';
import { pointAt } from './geometry/line.js';
import { clearState, setState as markState } from './state.js';
import { DEFAULT_STYLE_URL } from './style-url.js';
import { forDrawing } from './thin.js';
import type { ClimbRule } from './geometry/climb.js';
import type { MapLibre, MapLibreMap, RouteData, RouteLook, RouteNote, Stretch } from './types.js';

export { DEFAULT_STYLE_URL };

export interface Features {
  arrows: boolean;
  kmLabels: boolean;
  places: boolean;
  obstacles: boolean;
  selection: boolean;
  dot: boolean;
  popups: boolean;
  controls: boolean;
}

export interface ProfileElements {
  svg: SVGSVGElement;
  hover?: HTMLElement | null;
  status?: HTMLElement | null;
  clearButton?: HTMLElement | null;
}

export interface RouteMapOptions extends TranslatorOptions {
  /**
   * The host's MapLibre (`import * as maplibregl from 'maplibre-gl'`, or loadMapLibre's), or a function that loads it
   * (`() => import('maplibre-gl')`): called once, when the map is needed. The profile works before it is there.
   */
  lib: MapLibre | (() => Promise<MapLibre>);
  /** A MapLibre style URL or object. */
  styleUrl?: string | import('maplibre-gl').StyleSpecification;
  /** The map's labels in the language (localiseLabels); false keeps the style's. */
  labels?: { labels: readonly string[]; localiseWhen: string } | false;
  look?: DeepPartial<RouteLook>;
  features?: Partial<Features>;
  translator?: Translator;
  classes?: Classes;
  render?: {
    /** A note's pin (the library makes it a button and gives it its name). */
    pin?: (note: RouteNote, title: string) => Element | string;
    /** A note's popup content. */
    popup?: (note: RouteNote, title: string) => Element | string;
    arrow?: NonNullable<TrackMarkersOptions['render']>['arrow'];
    kmLabel?: NonNullable<TrackMarkersOptions['render']>['kmLabel'];
  };
  attrs?: ElevationProfileOptions['attrs'];
  dismissTooltip?: ElevationProfileOptions['dismissTooltip'];
  climb?: ClimbRule;
  /** Km over which a stretch's steepest gradient is measured (default 0.2). */
  steepWindow?: number;
  noteTypes?: ElevationProfileOptions['noteTypes'];
  /**
   * Notes with a pin at most (default 1000). The browser moves each pin with the map: 100 are smooth on a weak phone, 500
   * are not. The start, the stops and the cautions come first; the others are points drawn by the map, with their popups.
   */
  maxPins?: number;
  /** Km labels: every `step` km (default 10), only every `every`-th. */
  kmLabels?: { step?: number; every?: number };
  /** Anything else for `new Map()`. */
  mapOptions?: Partial<MapOptions>;
  ids?: LayerIds;
  /**
   * Create the map only when the container comes near the viewport (IntersectionObserver rootMargin, default 300px). With
   * a `lib` that is a function MapLibre is loaded only then too, once the page itself has loaded.
   */
  lazy?: boolean | { rootMargin: string };
  /** Bring the map into view when a note or a climb is shown on it while it is mostly scrolled away. */
  scrollIntoView?: boolean;
  /** Where park() keeps the map (one park for all of a site's maps). */
  park?: ParkOptions;
}

export interface ShowOptions {
  /** Covers the map until it has drawn this route (fades by your CSS on the container's data-rm-state="live"; "error" when it cannot). */
  placeholder?: HTMLElement | null;
  /** The route's elevation profile. */
  profile?: ProfileElements | null;
  /** A "whole route" button: shown while the map shows a part of the route, its click frames the whole. */
  back?: HTMLElement | null;
}

export interface RouteMapEvents extends Record<string, unknown[]> {
  /** The map exists, before the route is put on it: add your own layers and markers. */
  map: [{ map: MapLibreMap; lib: MapLibre }];
  /** The style has loaded (again): the route's layers are on it. */
  style: [MapLibreMap];
  /** A route is being shown. */
  route: [RouteData];
  /** The route is drawn (the placeholder may go). */
  live: [RouteData];
  /** The map or the route cannot be shown: no WebGL, MapLibre or its style did not load, its worker is blocked, a line without points. A 'live' may still follow (a slow one). */
  error: [Error];
  hover: [km: number | null];
  select: [stretch: Stretch | null, fit: 'stretch' | 'whole' | null];
  /** The arrows and km labels were placed again. */
  arrows: [];
  /** The map frames the whole route again (the back button, fitWhole). */
  whole: [];
}

export interface RouteMap {
  /** The MapLibre map (null until created: lazy). */
  readonly map: MapLibreMap | null;
  readonly data: RouteData | null;
  readonly look: RouteLook;
  readonly ids: LayerIds;
  readonly translator: Translator;
  on<K extends keyof RouteMapEvents>(type: K, listener: Listener<RouteMapEvents[K]>): () => void;
  /**
   * Shows a route: the first, or another on the same map (no reload, no camera flight). Resolves when it is drawn (or
   * another route, park() or destroy() came first); rejects when the map cannot be made, MapLibre, its style or worker
   * does not load, or the route cannot be drawn (a line without points). It never throws.
   */
  show(data: RouteData, options?: ShowOptions): Promise<void>;
  /** Shows note `index` (data.notes) up close with its popup. */
  focusNote(index: number): void;
  /** Picks a stretch (as the profile would) or none. */
  select(stretch: Stretch | null, fit?: 'stretch' | 'whole' | null): void;
  /** Frames the whole route, drops the stretch. */
  fitWhole(): void;
  /** Moves the map off-screen, alive, while its page is away (soft navigation). */
  park(): void;
  /** Puts the kept map into a (new) container. */
  attach(container: HTMLElement): void;
  /** Takes the map down for good (an existing map stays, without the route); a later show() rejects. */
  destroy(): void;
}

/**
 * Ms after the style has loaded in which MapLibre's worker must have read the route's line (no network in it but the
 * worker's own script). MapLibre 5 does not say when its worker is blocked, nor does 6 to a second map on the page.
 */
const WORKER_ANSWERS_IN = 15_000;
/** MapLibre 6's error for a worker that did not start, one from each worker. */
const isWorkerError = (error: unknown) => error instanceof Error && error.message.startsWith('Worker failed to load');

const DEFAULT_FEATURES: Features = { arrows: true, kmLabels: true, places: true, obstacles: true, selection: true, dot: true, popups: true, controls: true };

/** Whether the map's style has loaded (its sources may still be loading). */
const styleReady = (map: MapLibreMap) => map.isStyleLoaded() || (map as unknown as { style?: { _loaded?: boolean } }).style?._loaded === true;

/** Ms a map in sight waits for the page to load at most: a picture that hangs must not keep it away. */
const PAGE_LOADS_IN = 3000;

/** Once the page has loaded and the browser has nothing more urgent to do. */
const quiet = () => new Promise<void>((resolve) => {
  const idle = () => {
    if (typeof requestIdleCallback === 'function') requestIdleCallback(() => resolve(), { timeout: 1000 });
    else setTimeout(resolve, 100); // Safari
  };
  if (document.readyState === 'complete') { idle(); return; }
  addEventListener('load', idle, { once: true });
  setTimeout(idle, PAGE_LOADS_IN);
});

/** Connects to the map's server while MapLibre is still on its way: the style is asked for only once it is there. */
function connectTo(style: RouteMapOptions['styleUrl']): void {
  if (typeof style !== 'string') return;
  let origin: string;
  try { ({ origin } = new URL(style, location.href)); } catch { return; }
  if (!origin.startsWith('http') || origin === location.origin || document.head.querySelector(`link[rel="preconnect"][href="${origin}"]`)) return;
  document.head.append(Object.assign(document.createElement('link'), { rel: 'preconnect', href: origin, crossOrigin: 'anonymous' }));
}

const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * One interactive route map, kept for the whole visit: `show()` another route (a distance tab) or the same route on a
 * new page (`attach()` after `park()`) on the same MapLibre instance — the style, tiles and WebGL context stay.
 *
 * A route shown on the kept map is put under its placeholder at once: the camera jumps to it there, the route's layers
 * stay transparent until the map has drawn the new line, then the placeholder can fade — no old line in the new frame,
 * no flight over tiles not loaded yet. `target` is the container, or an existing map to draw on.
 */
export function createRouteMap(target: HTMLElement | MapLibreMap, options: RouteMapOptions): RouteMap {
  const { lib: given } = options;
  // MapLibre; with a function that loads it, there from start() on: before, no map is there to need it
  let lib = (typeof given === 'function' ? undefined : given) as MapLibre;
  const look = routeLook(options.look);
  const features = { ...DEFAULT_FEATURES, ...options.features };
  const ids = options.ids ?? layerIds();
  const tr = options.translator ?? createTranslator(options);
  const classes = options.classes;
  const events = emitter<RouteMapEvents>();
  const existing = !(target instanceof HTMLElement) ? target : null;
  const labelRule = options.labels === false ? null : options.labels ?? DEFAULT_LABEL_RULE;
  const noteTitle = (n: RouteNote) => titleOf(tr, n);

  let container: HTMLElement | null = existing ? existing.getContainer() : (target as HTMLElement);
  let host: HTMLElement | null = existing ? existing.getContainer() : null;
  let map: MapLibreMap | null = existing;
  let data: RouteData | null = null;
  let bounds: InstanceType<MapLibre['LngLatBounds']> | null = null;
  let styleLoaded = false;
  let hidden = false;
  let active = true;
  let destroyed = false;
  let markers: Marker[] = [];
  let noteMarkers: (Marker | null)[] = [];
  let points: number[] = []; // the notes drawn as points: there are too many for pins
  let pointPopup: Popup | null = null;
  let drawing: { of: RouteData; data: RouteData } | null = null; // the route as the map draws it
  let track: TrackMarkers | null = null;
  let dot: Marker | null = null;
  let profile: ElevationProfile | null = null;
  let selection: Stretch | null = null;
  let back: HTMLElement | null = null;
  let ui: AbortController | null = null;
  let observer: IntersectionObserver | null = null;
  let settle: (() => void) | null = null; // resolves the show() waiting for the map to come into view, or for MapLibre
  const pending = new Set<{ resolve(): void; reject(error: Error): void }>(); // every show() not settled yet
  let turn = 0; // counts the routes put on the map: only the last one turns live
  let failure: Error | null = null; // why the map cannot draw: its style or its worker did not load
  let workerFailed = false;
  let answered: (() => void) | null = null; // the map's worker works: nothing more to watch
  let state: 'loading' | 'live' | 'error' | null = null;
  let unwire: (() => void) | null = null; // takes the listeners off the map (one the host keeps)
  let placed = false; // the arrows were just placed: the map's labels make room for them until the next 'idle'
  let fade: number | null = null; // the map's own label fade, in ms, while its labels do not fade

  const clearOfMarks = (edges: boolean) => { if (styleLoaded && map && features.obstacles) obstacles(map, { ids, edges }); };
  const setState = (next: NonNullable<typeof state>) => { state = next; if (container) markState(container, api, next); };
  const onMap = (d: RouteData): RouteData => (drawing?.of === d ? drawing : (drawing = { of: d, data: forDrawing(d) })).data;
  /** A route cannot be shown: the listeners hear it (also one added right after show()). */
  const refuse = (cause: unknown): Error => {
    const error = cause instanceof Error ? cause : new Error(`route-map: ${cause ? String(cause) : 'the map style did not load'}`);
    setState('error');
    queueMicrotask(() => events.emit('error', error));
    return error;
  };
  /** The map cannot be shown: every show() waiting for it rejects as well. */
  const fail = (cause: unknown): Error => {
    const error = refuse(cause);
    for (const show of [...pending]) show.reject(error);
    return error;
  };
  /** What `work` throws (the route's data, a render hook) is a rejection: show() never throws. */
  const attempt = (work: () => Promise<void>): Promise<void> => {
    try { return work(); } catch (error) { return Promise.reject(refuse(error)); }
  };
  const setBack = (visible: boolean) => { if (back) back.hidden = !visible; };

  const scrollToMap = () => {
    if (options.scrollIntoView === false || !container) return;
    const r = container.getBoundingClientRect();
    const visibleHeight = Math.max(0, Math.min(r.bottom, innerHeight) - Math.max(r.top, 0));
    if (r.height > 0 && visibleHeight < r.height * 0.6) container.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'start' });
  };

  const paint = (fit: 'stretch' | 'whole' | null) => {
    if (!map || !data || !active || hidden || !styleLoaded || !bounds) return;
    paintSelection(map, onMap(data), look, selection, fit, { ids, bounds, lib });
    if (fit === 'stretch' && selection) {
      setBack(true);
      if (selection.mark) scrollToMap();
    } else if (fit === 'whole') {
      setBack(false);
    }
  };

  /** A note's pin: a button (yours from render.pin, else an empty one to style by its data-type), named. */
  const pinElement = (n: RouteNote) => {
    const title = noteTitle(n);
    const custom = options.render?.pin?.(n, title);
    const element = asPart(custom ? toElement(custom) : document.createElement('button'), 'pin', classes) as HTMLElement;
    if (element instanceof HTMLButtonElement) element.type = 'button';
    element.setAttribute('data-type', n.type);
    namePin(element, title, features.popups);
    return element;
  };

  const popupContent = (n: RouteNote) => {
    const title = noteTitle(n);
    const custom = options.render?.popup?.(n, title);
    if (custom) return toElement(custom);
    const box = h('div', 'popup', classes, {}, Object.assign(document.createElement('b'), { textContent: title }));
    if (n.place) box.append(document.createElement('br'), n.place);
    return box;
  };

  /** The popup of a note drawn as a point. */
  const openPoint = (i: number) => {
    const n = data?.notes[i];
    if (!map || !n) return;
    pointPopup?.remove();
    pointPopup = new lib.Popup({ offset: 8, closeButton: false }).setLngLat([n.lng!, n.lat!]).setDOMContent(popupContent(n)).addTo(map);
  };
  const onPoint = (e: MapLayerMouseEvent) => openPoint(Number(e.features?.[0]?.properties.note));
  const pointing = () => { map?.getCanvas().style.setProperty('cursor', 'pointer'); };
  const pointed = () => { map?.getCanvas().style.removeProperty('cursor'); };
  let listening = false; // to the points: only once there are some
  const listen = (m: MapLibreMap) => {
    if (listening || !points.length || !features.popups) return;
    listening = true;
    m.on('click', ids.notes, onPoint);
    m.on('mouseenter', ids.notes, pointing);
    m.on('mouseleave', ids.notes, pointed);
  };

  const setVisible = (visible: boolean) => {
    if (!map) return;
    hidden = !visible;
    setRouteVisible(map, visible, ids, look);
    if (visible) paint(null); // the route's own opacities (and the stretch's dimming)
  };

  /**
   * Whether the map's labels fade in and out. Not while a route waits to be shown: MapLibre is not 'idle' before the
   * fade is over, and places labels anew only once the last ones have faded, so the route would wait some 600 ms for
   * them. MapLibre does the same itself up to its first 'idle'. Its option is read only when the map is made: this is
   * the field it is kept in, the same in MapLibre 5 and 6. Without it the labels fade and the route comes later.
   */
  const labelsFade = (on: boolean) => {
    const m = map as unknown as { _fadeDuration?: number } | null;
    if (existing || typeof m?._fadeDuration !== 'number') return; // the host's map is the host's
    if (!on) {
      fade ??= m._fadeDuration;
      m._fadeDuration = 0;
    } else if (fade !== null) {
      m._fadeDuration = fade;
      fade = null;
    }
  };

  /** Resolves once the map has drawn `next`, its marks and labels in their places; it is then live. */
  const drawn = (m: MapLibreMap, next: RouteData): Promise<void> => new Promise((done, failed) => {
    const mine = ++turn;
    labelsFade(false);
    const show = {
      resolve() { pending.delete(show); done(); },
      reject(error: Error) { pending.delete(show); failed(error); },
    };
    pending.add(show);
    // another route came meanwhile (it reveals itself), or the map was parked (attach() or the next show() reveals it)
    const over = () => turn !== mine || !active || !map;
    const live = () => {
      if (over()) { show.resolve(); return; }
      if (!styleLoaded) { m.once('idle', live); return; }
      if (placed) { // the labels still move out of the way of the new arrows
        placed = false;
        m.once('idle', live);
        m.triggerRepaint();
        return;
      }
      if (hidden) setVisible(true);
      m.once('render', () => {
        answered?.();
        if (!over()) { labelsFade(true); setState('live'); events.emit('live', next); }
        show.resolve();
      });
      m.triggerRepaint();
    };
    m.once('idle', live); // also after a failure: the host may give the map another style
    if (failure) { setState('error'); show.reject(failure); }
  });

  /** Puts `next` on the map; with `reveal` the route stays transparent until the map has drawn it. */
  const apply = (next: RouteData, reveal: boolean): Promise<void> => {
    const m = map!;
    data = next;
    drawing = null;
    bounds = new lib.LngLatBounds([next.bbox[0], next.bbox[1]], [next.bbox[2], next.bbox[3]]);
    events.emit('route', next);
    if (styleLoaded) {
      if (reveal) setVisible(false);
      setRouteData(m, onMap(next), ids);
    }
    for (const marker of markers) marker.remove();
    markers = [];
    track?.remove();

    pointPopup?.remove();
    pointPopup = null;
    const notes = placeNotes(next.notes, options.maxPins ?? MAX_PINS, options.noteTypes);
    points = notes.points;
    if (styleLoaded) {
      addNotePoints(m, next, points, ids);
      if (features.places) addPlaces(m, next, look, { ids });
    }
    listen(m);
    noteMarkers = next.notes.map(() => null);
    for (const i of notes.pins) {
      const n = next.notes[i]!;
      const marker = new lib.Marker({ element: pinElement(n) }).setLngLat([n.lng!, n.lat!]);
      if (features.popups) marker.setPopup(new lib.Popup({ offset: 16, closeButton: false }).setDOMContent(popupContent(n)));
      marker.addTo(m);
      markers.push(marker);
      noteMarkers[i] = marker;
    }
    // after the pins: the km labels make room for them; then the map's labels for all the marks (and its border)
    track = features.arrows || features.kmLabels
      ? addTrackMarkers(m, next, lib, {
        look,
        arrows: features.arrows,
        kmLabels: features.kmLabels,
        every: options.kmLabels?.every ?? 1,
        ...(options.kmLabels?.step ? { kmStep: options.kmLabels.step } : {}),
        kmText: (km) => tr.t('RouteMarkers.Km', { km: tr.number(km) }),
        render: { ...(options.render?.arrow ? { arrow: options.render.arrow } : {}), ...(options.render?.kmLabel ? { kmLabel: options.render.kmLabel } : {}) },
        ...(classes ? { classes } : {}),
        ids,
        onDraw: () => { clearOfMarks(true); placed = styleLoaded && features.obstacles; events.emit('arrows'); },
      })
      : null;

    if (features.dot) {
      if (!dot) {
        const element = asPart(document.createElement('span'), 'dot', classes);
        dot = new lib.Marker({ element }).setLngLat(pointAt(next.line, 0)).addTo(m);
      }
      dot.getElement().style.setProperty('--rm-route-color', cssColor(next.color));
      dot.getElement().style.background = `var(--rm-dot, ${cssColor(next.color)})`;
      dot.setLngLat(pointAt(next.line, 0));
      dot.getElement().hidden = true;
    }
    container?.style.setProperty('--rm-route-color', cssColor(next.color));
    paint(null);
    m.fitBounds(bounds, { padding: look.padding, duration: 0 });

    return drawn(m, next);
  };

  const bindPage = (next: RouteData, show: ShowOptions) => {
    ui?.abort();
    ui = new AbortController();
    profile?.destroy();
    profile = null;
    selection = null;
    back = show.back ?? null;
    setBack(false);
    // a button without a name of its own (an icon) is named; one with its own text or label keeps it
    if (back && !back.hasAttribute('aria-label') && !back.hasAttribute('aria-labelledby') && !spokenText(back)) back.setAttribute('aria-label', tr.t('RouteMap.Whole'));
    back?.addEventListener('click', () => api.fitWhole(), { signal: ui.signal });
    if (show.profile?.svg) {
      profile = createElevationProfile(show.profile.svg, next, {
        translator: tr,
        hover: show.profile.hover ?? null,
        status: show.profile.status ?? null,
        clearButton: features.selection ? show.profile.clearButton ?? null : null,
        climbColor: look.selection.climbColor,
        ...(options.climb ? { climb: options.climb } : {}),
        ...(options.steepWindow ? { steepWindow: options.steepWindow } : {}),
        ...(options.noteTypes ? { noteTypes: options.noteTypes } : {}),
        ...(classes ? { classes } : {}),
        ...(options.attrs ? { attrs: options.attrs } : {}),
        ...(options.dismissTooltip ? { dismissTooltip: options.dismissTooltip } : {}),
      });
      profile?.on('hover', (km) => {
        events.emit('hover', km);
        if (!dot || data !== next) return;
        dot.getElement().hidden = km === null;
        if (km !== null) dot.setLngLat(pointAt(next.line, km));
      });
      profile?.on('select', (stretch, fit) => {
        selection = stretch;
        paint(fit);
        events.emit('select', stretch, fit);
      });
    }
  };

  const create = () => {
    if (map || !container || !data) return;
    host = document.createElement('div');
    host.style.cssText = 'width:100%;height:100%';
    container.append(host);
    const first = data;
    let m: MapLibreMap;
    try {
      m = new lib.Map({
        container: host,
        style: options.styleUrl ?? DEFAULT_STYLE_URL,
        bounds: [[first.bbox[0], first.bbox[1]], [first.bbox[2], first.bbox[3]]],
        fitBoundsOptions: { padding: look.padding },
        cooperativeGestures: true,
        attributionControl: { compact: true },
        locale: tr.locale,
        ...options.mapOptions,
      });
    } catch (error) { // no WebGL: nothing left behind, a later show() tries again
      host.remove();
      host = null;
      throw error;
    }
    map = m;
    m.getCanvas().setAttribute('aria-label', tr.t('RouteMap.Region'));
    // (folded only where it may be: a host that wants it written out has a reason)
    const credit = options.mapOptions?.attributionControl;
    if (!(credit && credit.compact === false)) foldCredit(m);
    if (features.controls) m.addControl(new lib.NavigationControl({ showCompass: false }));
    wire(m);
  };

  const wire = (m: MapLibreMap) => {
    const onStyle = () => {
      styleLoaded = true;
      if (!workerFailed) failure = null;
      if (labelRule) localiseLabels(m, tr.language.split('-')[0]!.toLowerCase(), labelRule);
      if (!data) return;
      if (answered && !workerFailed) {
        clearTimeout(watch);
        watch = setTimeout(() => workerError(new Error(`route-map: MapLibre's worker has not answered in ${WORKER_ANSWERS_IN / 1000} s: is it blocked (worker-src of the Content-Security-Policy) or its URL wrong?`)), WORKER_ANSWERS_IN);
      }
      addRouteLayers(m, onMap(data), look, { ids, alwaysCautions: true, selection: features.selection });
      addNotePoints(m, data, points, ids);
      if (features.places) addPlaces(m, data, look, { ids });
      clearOfMarks(true);
      paint(null);
      events.emit('style', m);
    };
    let watch: ReturnType<typeof setTimeout> | undefined;
    const workerError = (error: unknown) => {
      if (workerFailed) return; // said already
      workerFailed = true;
      failure = fail(error);
    };
    const onError = ({ error }: { error?: unknown }) => {
      if (isWorkerError(error)) { workerError(error); return; }
      if (!styleLoaded) { failure = fail(error); return; }
      // a tile, the sprite: the map goes on. MapLibre logs an error nobody listens to, and here only we may be listening
      m.off('error', onError);
      if (!m.listens('error')) console.error(error);
      m.on('error', onError);
    };
    const onLoading = () => { // the host gives the map another style
      if (!workerFailed) failure = null;
      if (!m.getSource(ids.route)) styleLoaded = false; // nothing can be put on it before its 'style.load'
    };
    // the route's line read by the worker ('visibility' comes without one, from adding the layers)
    const onSource = (e: { sourceId?: string; sourceDataType?: string }) => { if (e.sourceId === ids.route && e.sourceDataType === 'content') answered?.(); };
    const unwatch = () => { clearTimeout(watch); m.off('error', onError); m.off('sourcedata', onSource); };
    answered = () => { answered = null; workerFailed = false; failure = null; unwatch(); };
    const onMoveStart = () => clearOfMarks(false);
    m.on('error', onError);
    m.on('sourcedata', onSource);
    m.on('styledataloading', onLoading);
    m.on('style.load', onStyle);
    // a host's map may have had its 'style.load' already; isStyleLoaded() stays false while any source still loads
    if (styleReady(m)) onStyle();
    m.on('movestart', onMoveStart);
    unwire = () => { m.off('style.load', onStyle); m.off('movestart', onMoveStart); m.off('styledataloading', onLoading); m.off('click', ids.notes, onPoint); m.off('mouseenter', ids.notes, pointing); m.off('mouseleave', ids.notes, pointed); unwatch(); };
    events.emit('map', { map: m, lib });
  };

  const mount = (): Promise<void> => {
    try { create(); } catch (error) { return Promise.reject(fail(error)); }
    return attempt(() => apply(data!, false));
  };

  let coming: Promise<void> | null = null;
  /** MapLibre by the host's function, asked once; one that failed is asked again by the next show(). */
  const loadLib = (): Promise<void> => (coming ??= (async () => {
    try {
      if (!existing) connectTo(options.styleUrl ?? DEFAULT_STYLE_URL);
      const loaded = mapLibreIn(await (given as () => Promise<MapLibre>)());
      if (!loaded) throw new Error('route-map: lib did not give MapLibre GL JS');
      // MapLibre has just run, making the map takes as long again: the page gets a turn in between
      await new Promise((resolve) => { setTimeout(resolve); });
      lib = loaded;
    } catch (error) {
      coming = null;
      throw error ?? new Error('route-map: MapLibre did not load');
    }
  })());

  /**
   * Makes the map with its first route: at once, or (`lazy`) when the container comes near the viewport, and once
   * MapLibre is there. On a map of the host's the route is only drawn.
   */
  const start = (): Promise<void> => {
    // a route shown while the map waits replaces the one waiting
    observer?.disconnect();
    observer = null;
    settle?.();
    settle = null;
    const make = existing ? () => attempt(() => { map = existing; wire(existing); return apply(data!, false); }) : mount;
    const lazy = existing || typeof IntersectionObserver === 'undefined' ? false : options.lazy;
    if (!lazy && lib) return make();
    return new Promise<void>((resolve, reject) => {
      settle = resolve;
      const waits = () => settle === resolve; // no other show(), park() or destroy() since
      const go = () => {
        if (!waits()) return;
        settle = null;
        make().then(resolve, reject);
      };
      const near = () => {
        if (lib) { go(); return; }
        (lazy ? quiet().then(() => (waits() ? loadLib() : undefined)) : loadLib()).then(go, (error: unknown) => {
          if (!waits()) return;
          settle = null;
          reject(fail(error));
        });
      };
      if (!lazy) { near(); return; }
      observer = new IntersectionObserver((entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        observer?.disconnect();
        observer = null;
        near();
      }, { rootMargin: typeof lazy === 'object' ? lazy.rootMargin : '300px' });
      observer.observe(container!);
    });
  };

  const closePopups = () => {
    for (const other of noteMarkers) if (other?.getPopup()?.isOpen()) other.togglePopup();
    pointPopup?.remove();
  };

  /** After attach(): a map parked before it was drawn, for which nobody waits any more, turns live after all. */
  const goOn = () => {
    if (!map || !unwire || !data || state !== 'loading' || pending.size) return;
    drawn(map, data).catch(() => { /* reported by fail() */ });
    map.triggerRepaint();
  };

  const api: RouteMap = {
    get map() { return map; },
    get data() { return data; },
    look,
    ids,
    translator: tr,
    on: events.on,

    show(next, show = {}) {
      // the container is left as it is: another map may be in it by now
      if (destroyed) return Promise.reject(new Error('route-map: show() on a destroyed route map: create another one'));
      setState('loading');
      show.placeholder?.setAttribute('data-rm-placeholder', '');
      return attempt(() => {
        // before anything of the route shown now is touched
        if (!(next?.line?.length > 1)) throw new Error('route-map: a route needs at least two points');
        active = true;
        bindPage(next, show);
        if (unwire && data) return apply(next, true); // the kept map: under the placeholder until drawn
        data = next;
        return start();
      });
    },

    focusNote(index) {
      const marker = noteMarkers[index];
      const point = points.includes(index) ? data?.notes[index] : undefined;
      if (!map || !(marker || point)) return;
      map.flyTo({ center: marker ? marker.getLngLat() : [point!.lng!, point!.lat!], zoom: 14 });
      closePopups();
      if (marker?.getPopup()) marker.togglePopup();
      else if (point && features.popups) openPoint(index);
      setBack(true);
      scrollToMap();
    },

    select(stretch, fit = 'stretch') {
      if (profile) profile.select(stretch, fit);
      else {
        selection = data ? onRoute(stretch, data.length) : stretch;
        paint(fit);
        events.emit('select', selection, fit);
      }
    },

    fitWhole() {
      if (selection) {
        profile?.clear();
        selection = null;
        paint(null);
      }
      if (map && bounds) map.fitBounds(bounds, reducedMotion() ? { padding: look.padding, duration: 0 } : { padding: look.padding });
      closePopups();
      setBack(false);
      events.emit('whole');
    },

    park() {
      observer?.disconnect();
      observer = null;
      settle?.();
      settle = null;
      ui?.abort();
      profile?.destroy();
      profile = null;
      if (selection) { selection = null; paint(null); } // the stretch goes with its profile
      active = false;
      labelsFade(true);
      if (host && !existing && host.isConnected) parkElement(host, options.park);
    },

    attach(next) {
      if (destroyed) return;
      if (existing) { // it has stayed where it is
        const parked = !active;
        active = true;
        if (parked && data && !unwire) start().catch(() => { /* reported by fail() */ }); // parked while MapLibre was loading
        else goOn();
        return;
      }
      container = next;
      if (!host) { // not made yet
        if (!data) return;
        setState('loading');
        if (observer) { // still waiting to come into view: from now on the new container
          observer.disconnect();
          observer.observe(next);
        } else if (!settle) { // parked while it waited: it waits again (else MapLibre is loading: the map comes into `next`)
          active = true;
          start().catch(() => { /* reported by fail() */ });
        }
        return;
      }
      restoreElement(host);
      next.append(host);
      active = true;
      if (data) next.style.setProperty('--rm-route-color', cssColor(data.color));
      if (state) next.setAttribute('data-rm-state', state);
      map?.resize();
      goOn();
    },

    destroy() {
      destroyed = true;
      observer?.disconnect();
      ui?.abort();
      profile?.destroy();
      track?.remove();
      pointPopup?.remove();
      for (const marker of markers) marker.remove();
      dot?.remove();
      unwire?.();
      if (!existing) {
        map?.remove();
        host?.remove();
      } else if (styleLoaded) {
        removeRouteLayers(existing, ids); // the host keeps its map, without the route
      }
      settle?.();
      settle = null;
      for (const show of [...pending]) show.resolve();
      if (container) clearState(container, api);
      events.clear();
      map = null;
      data = null;
    },
  };
  return api;
}
