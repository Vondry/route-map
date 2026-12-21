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
  center = { lng: 16.1, lat: 49.3 };
  loaded = true;

  constructor(styleLayers: FakeLayer[] = [], container: HTMLElement = document.createElement('div')) {
    this.styleLayers = styleLayers;
    this.container = container;
    this.canvas = document.createElement('canvas');
    container.append(this.canvas);
  }

  getStyle() { return { layers: [...this.styleLayers, ...this.layers], transition: { duration: 300, delay: 0 } }; }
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
  queryRenderedFeatures() { return []; }
  asMap(): Any { return this; }
}
