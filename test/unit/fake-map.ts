/**
 * A typed stand-in for a MapLibre map, for the code that only talks to the map's API: it records the calls and keeps the
 * sources, layers and listeners as MapLibre would.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

export interface FakeLayer { id: string; type: string; source?: string; layout?: Record<string, unknown>; paint?: Record<string, unknown>; filter?: unknown }

export class FakeMap {
  container: HTMLElement;
  canvas: HTMLCanvasElement;
  layers: FakeLayer[] = [];
  sources = new Map<string, { data?: unknown; setData(data: unknown): void }>();
  images = new Set<string>();
  listeners = new Map<string, Set<(e?: Any) => void>>();
  calls: [string, ...unknown[]][] = [];
  styleLayers: FakeLayer[];
  zoom = 10;
  tilt = 0;
  center = { lng: 16.1, lat: 49.3 };
  loaded = true;

  constructor(styleLayers: FakeLayer[] = [], container: HTMLElement = document.createElement('div')) {
    this.styleLayers = styleLayers;
    this.container = container;
    this.canvas = document.createElement('canvas');
    container.append(this.canvas);
  }

  getStyle() { return { layers: [...this.styleLayers, ...this.layers], transition: { duration: 300, delay: 0 } }; }
  getLayersOrder() { return [...this.styleLayers, ...this.layers].map((l) => l.id); }
  getContainer() { return this.container; }
  getCanvas() { return this.canvas; }
  setLayoutProperty(id: string, name: string, value: unknown) { this.calls.push(['setLayoutProperty', id, name, value]); }
  setPaintProperty(id: string, name: string, value: unknown) {
    this.calls.push(['setPaintProperty', id, name, value]);
    const layer = this.getLayer(id);
    if (layer) layer.paint = { ...layer.paint, [name]: value };
  }
  setFilter(id: string, filter: unknown) { this.calls.push(['setFilter', id, filter]); }
  addSource(id: string, spec: { data?: unknown }) {
    const source = { data: spec.data, setData(data: unknown) { this.data = data; } };
    this.sources.set(id, source);
  }
  getSource(id: string) { return this.sources.get(id); }
  addLayer(layer: FakeLayer, before?: string) {
    const index = before ? this.layers.findIndex((l) => l.id === before) : -1;
    if (index >= 0) this.layers.splice(index, 0, layer);
    else this.layers.push(layer);
  }
  getLayer(id: string) { return this.layers.find((l) => l.id === id) ?? this.styleLayers.find((l) => l.id === id); }
  removeLayer(id: string) { this.layers = this.layers.filter((l) => l.id !== id); }
  removeSource(id: string) { this.sources.delete(id); }
  listImages() { return [...this.images]; }
  removeImage(id: string) { this.images.delete(id); }
  hasImage(id: string) { return this.images.has(id); }
  addImage(id: string) { this.images.add(id); }
  isStyleLoaded() { return this.loaded; }
  on(type: string, fn: (e?: Any) => void) { (this.listeners.get(type) ?? this.listeners.set(type, new Set()).get(type)!).add(fn); return this; }
  once(type: string, fn: (e?: Any) => void) {
    const wrap = (e?: Any) => { this.off(type, wrap); fn(e); };
    return this.on(type, wrap);
  }
  off(type: string, fn: (e?: Any) => void) { this.listeners.get(type)?.delete(fn); return this; }
  fire(type: string, e?: Any) { for (const fn of [...(this.listeners.get(type) ?? [])]) fn(e); }
  listens(type: string) { return Boolean(this.listeners.get(type)?.size); }
  listenerCount() { return [...this.listeners.values()].reduce((n, s) => n + s.size, 0); }
  fitBounds(bounds: unknown, options: unknown) { this.calls.push(['fitBounds', bounds, options]); }
  triggerRepaint() { this.calls.push(['triggerRepaint']); }
  resize() { this.calls.push(['resize']); }
  getZoom() { return this.zoom; }
  getCenter() { return this.center; }
  /** 1000 px per degree, the origin at 16° E 49.5° N. */
  project(point: [number, number] | { lng: number; lat: number }) {
    const [lng, lat] = Array.isArray(point) ? point : [point.lng, point.lat];
    return { x: (lng - 16) * 1000, y: (49.5 - lat) * 1000 };
  }
  unproject([x, y]: [number, number]) { return { lng: 16 + x / 1000, lat: 49.5 - y / 1000 }; }
  rendered: unknown[] = [];
  queryRenderedFeatures() { return this.rendered; }
  cameraForBounds() { return { zoom: 10 }; }
  /** The whole fake world in view unless set. */
  bounds = new FakeBounds([0, 0], [90, 90]);
  getBounds() { return this.bounds; }
  asMap(): Any { return this; }
}

/** Stand-ins for MapLibre's Marker and LngLatBounds (the parts the library uses). */
export class FakeMarker {
  element: HTMLElement;
  lngLat: { lng: number; lat: number } = { lng: 0, lat: 0 };
  offset: unknown;
  map: FakeMap | null = null;
  popup: { isOpen(): boolean } | null = null;
  constructor(options: { element?: HTMLElement; offset?: unknown } = {}) {
    this.element = options.element ?? document.createElement('div');
    this.element.classList.add('maplibregl-marker');
    this.offset = options.offset;
  }
  setLngLat(ll: [number, number] | { lng: number; lat: number }) { this.lngLat = Array.isArray(ll) ? { lng: ll[0], lat: ll[1] } : ll; return this; }
  getLngLat() { return this.lngLat; }
  addTo(map: FakeMap) { this.map = map; map.container.append(this.element); return this; }
  getElement() { return this.element; }
  setOffset(offset: unknown) { this.offset = offset; return this; }
  remove() { this.element.remove(); this.map = null; return this; }
}

export class FakeBounds {
  sw: [number, number];
  ne: [number, number];
  constructor(sw: [number, number], ne: [number, number]) { this.sw = [...sw]; this.ne = [...ne]; }
  extend([lng, lat]: [number, number]) {
    this.sw = [Math.min(this.sw[0], lng), Math.min(this.sw[1], lat)];
    this.ne = [Math.max(this.ne[0], lng), Math.max(this.ne[1], lat)];
    return this;
  }
  getWest() { return this.sw[0]; }
  getSouth() { return this.sw[1]; }
  getEast() { return this.ne[0]; }
  getNorth() { return this.ne[1]; }
}

export const fakeLib = { Marker: FakeMarker, LngLatBounds: FakeBounds } as unknown as typeof import('maplibre-gl');

/** Gives an element a layout box (happy-dom has none). */
export function layout(element: HTMLElement, x: number, y: number, w: number, h: number): void {
  element.getBoundingClientRect = () => ({ left: x, top: y, right: x + w, bottom: y + h, width: w, height: h, x, y, toJSON() {} }) as DOMRect;
  Object.defineProperty(element, 'offsetWidth', { value: w, configurable: true });
  Object.defineProperty(element, 'offsetHeight', { value: h, configurable: true });
}

export class FakePopup {
  content: Node | null = null;
  open = false;
  options: unknown;
  constructor(options?: unknown) { this.options = options; }
  setDOMContent(node: Node) { this.content = node; return this; }
  isOpen() { return this.open; }
}

/** MapLibre's Map as the controller sees it: a FakeMap made from the options, with what `new Map()` gives. */
export class FakeLibMap extends FakeMap {
  options: Record<string, Any>;
  controls: unknown[] = [];
  removed = false;
  _fadeDuration = 300;
  static instances: FakeLibMap[] = [];
  constructor(options: Record<string, Any>) {
    const container = options.container as HTMLElement;
    super([], container);
    this.loaded = false;
    this.options = options;
    FakeLibMap.instances.push(this);
  }
  addControl(control: unknown) { this.controls.push(control); return this; }
  remove() { this.removed = true; this.canvas.remove(); }
  flyTo(options: unknown) { this.calls.push(['flyTo', options]); }
  getPaintProperty(id: string, name: string) { return this.getLayer(id)?.paint?.[name]; }
  /** As MapLibre does after the style has loaded. */
  loadStyle() { this.loaded = true; this.fire('style.load'); }
}

export class FakePopupMarker extends FakeMarker {
  popupRef: FakePopup | null = null;
  setPopup(popup: FakePopup) { this.popupRef = popup; return this; }
  getPopup() { return this.popupRef as Any; }
  togglePopup() { if (this.popupRef) this.popupRef.open = !this.popupRef.open; return this; }
}

export const fakeFullLib = {
  Map: FakeLibMap,
  Marker: FakePopupMarker,
  Popup: FakePopup,
  LngLatBounds: FakeBounds,
  NavigationControl: class { options: unknown; constructor(o: unknown) { this.options = o; } },
} as unknown as typeof import('maplibre-gl');
