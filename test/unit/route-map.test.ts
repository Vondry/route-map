// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRouteMap } from '../../src/route-map.js';
import { createStaticRouteMap } from '../../src/static-map.js';
import { fromGpx } from '../../src/input.js';
import type { RouteData } from '../../src/types.js';
import { FakeLibMap, FakePopup, FakePopupMarker, fakeFullLib, layout } from './fake-map.js';
import { route } from './fixtures.js';

const data50 = route('route-50');
const data100 = route('route-100');
const lastMap = () => FakeLibMap.instances.at(-1)!;
/** The map settles: the arrows are placed, its labels make room for them, it is drawn. */
const draw = (map: FakeLibMap) => { map.fire('idle'); map.fire('idle'); map.fire('render'); };

function box() {
  const element = document.createElement('div');
  layout(element, 0, 0, 800, 500);
  document.body.append(element);
  return element;
}

beforeEach(() => { FakeLibMap.instances = []; });
afterEach(() => { document.body.innerHTML = ''; vi.unstubAllGlobals(); });

describe('createRouteMap', () => {
  it('creates the map with the options, draws the route at style.load, becomes live after it is drawn', async () => {
    const container = box();
    const rm = createRouteMap(container, { lib: fakeFullLib, language: 'cs', locale: { 'NavigationControl.ZoomIn': 'Přiblížit' }, mapOptions: { maxZoom: 16 } });
    const events: string[] = [];
    rm.on('map', () => events.push('map'));
    rm.on('style', () => events.push('style'));
    rm.on('route', () => events.push('route'));
    rm.on('live', () => events.push('live'));
    expect(rm.map).toBeNull();
    const shown = rm.show(data50);
    const map = lastMap();
    expect(rm.map).toBe(map);
    expect(map.options.locale).toEqual({ 'NavigationControl.ZoomIn': 'Přiblížit' });
    expect(map.options.maxZoom).toBe(16);
    expect(map.options.style).toBe('https://tiles.openfreemap.org/styles/liberty');
    expect(map.controls).toHaveLength(1);
    expect(container.getAttribute('data-rm-state')).toBe('loading');
    map.loadStyle();
    expect(map.layers.map((l) => l.id)).toContain('route-line');
    expect(map.layers.map((l) => l.id)).toContain('route-places-towns');
    draw(map);
    await shown;
    expect(container.getAttribute('data-rm-state')).toBe('live');
    expect(events).toEqual(['map', 'route', 'style', 'live']);
    expect(container.querySelectorAll('[data-part="pin"]').length).toBe(data50.notes.filter((n) => n.lat != null).length);
    const pin = container.querySelector<HTMLButtonElement>('[data-part="pin"]')!;
    expect(pin.type).toBe('button');
    expect(pin.getAttribute('aria-label')).toBe('Start a cíl');
    expect(container.style.getPropertyValue('--rm-route-color')).toBe(data50.color);
  });

  it('another route on the kept map: transparent until drawn, the same map', async () => {
    const rm = createRouteMap(box(), { lib: fakeFullLib });
    const first = rm.show(data50);
    const map = lastMap();
    map.loadStyle();
    draw(map);
    await first;
    const placeholder = document.createElement('div');
    const second = rm.show(data100, { placeholder });
    expect(placeholder.hasAttribute('data-rm-placeholder')).toBe(true);
    expect(map.getPaintProperty('route-line', 'line-opacity')).toBe(0);
    expect(map.getPaintProperty('route-line', 'line-color')).toBe(data100.color);
    draw(map);
    await second;
    expect(map.getPaintProperty('route-line', 'line-opacity')).not.toBe(0);
    expect(FakeLibMap.instances).toHaveLength(1);
    // a quick switch: the older route does not reveal over the newer one
    const a = rm.show(data50);
    const b = rm.show(data100);
    draw(map);
    draw(map);
    await Promise.all([a, b]);
    expect(rm.data).toBe(data100);
  });

  it('labels do not fade while a route waits to be shown, and do again once it is live', async () => {
    const container = box();
    const rm = createRouteMap(container, { lib: fakeFullLib });
    const first = rm.show(data50);
    const map = lastMap();
    expect(map._fadeDuration).toBe(0);
    map.loadStyle();
    map.fire('idle'); // the arrows are placed: the labels still make room for them
    map.fire('render');
    expect(container.getAttribute('data-rm-state')).toBe('loading');
    map.fire('idle');
    expect(map._fadeDuration).toBe(0);
    map.fire('render');
    await first;
    expect(container.getAttribute('data-rm-state')).toBe('live');
    expect(map._fadeDuration).toBe(300);
    // a quick switch: the older route does not bring the fade back while the newer one waits
    const a = rm.show(data100);
    map.fire('idle');
    map.fire('idle');
    const b = rm.show(data50);
    map.fire('render');
    expect(map._fadeDuration).toBe(0);
    draw(map);
    await Promise.all([a, b]);
    expect(map._fadeDuration).toBe(300);
    // parked while it waits
    void rm.show(data100);
    expect(map._fadeDuration).toBe(0);
    rm.park();
    expect(map._fadeDuration).toBe(300);
  });

  it("the host's own map keeps its label fade", () => {
    const own = new FakeLibMap({ container: box() });
    own.loadStyle();
    void createRouteMap(own.asMap(), { lib: fakeFullLib }).show(data50);
    expect(own._fadeDuration).toBe(300);
  });

  it('a route shown before the style has loaded waits for it', async () => {
    const rm = createRouteMap(box(), { lib: fakeFullLib });
    const shown = rm.show(data50);
    const map = lastMap();
    map.fire('idle'); // no style yet
    map.loadStyle();
    draw(map);
    await shown;
    expect(rm.map!.getLayer('route-line')).toBeTruthy();
  });

  it('the profile drives the dot and the stretch; back and fitWhole return to the whole', async () => {
    document.body.innerHTML = '<span id="h"></span><svg id="p"></svg><span id="s"></span><button id="c">x</button><button id="b"></button>';
    const svg = document.getElementById('p') as unknown as SVGSVGElement;
    Object.defineProperty(svg, 'clientWidth', { value: 800 });
    Object.defineProperty(svg, 'clientHeight', { value: 110 });
    svg.getBoundingClientRect = () => ({ left: 0, width: 800 }) as DOMRect;
    const back = document.getElementById('b')!;
    const rm = createRouteMap(box(), { lib: fakeFullLib, language: 'cs', classes: { dot: 'my-dot' } });
    const selects: unknown[] = [];
    const hovers: unknown[] = [];
    rm.on('select', (_s, fit) => selects.push(fit));
    rm.on('hover', (km) => hovers.push(km));
    void rm.show(data100, { back, profile: { svg, hover: document.getElementById('h'), status: document.getElementById('s'), clearButton: document.getElementById('c') } });
    const map = lastMap();
    map.loadStyle();
    expect(back.hidden).toBe(true);
    svg.dispatchEvent(new PointerEvent('pointermove', { clientX: 400, pointerId: 1, pointerType: 'mouse' }));
    const dot = document.querySelector<HTMLElement>('[data-part="dot"]')!;
    expect(dot.hidden).toBe(false);
    expect(dot.classList.contains('my-dot')).toBe(true);
    expect(hovers).toHaveLength(1);
    rm.select({ a: 10, b: 40, mark: { a: 12, b: 14 } });
    expect(back.hidden).toBe(false);
    expect(map.getPaintProperty('route-line', 'line-opacity')).toBe(0.35);
    back.click();
    expect(back.hidden).toBe(true);
    expect(map.getPaintProperty('route-line', 'line-opacity')).toBe(1);
    rm.select(null, 'whole');
    expect(selects).toEqual(['stretch', 'whole']); // the back button emits 'whole', not a select
    rm.fitWhole();
  });

  it('a note up close with its popup; the back button closes it', () => {
    const back = document.createElement('button');
    const rm = createRouteMap(box(), { lib: fakeFullLib, render: { pin: (n, title) => `<i class="pin ${n.type}">${title[0]}</i>`, popup: (n) => `<p>${n.type}</p>` } });
    void rm.show(data100, { back });
    const map = lastMap();
    map.loadStyle();
    const i = data100.notes.findIndex((n) => n.lat != null);
    rm.focusNote(i);
    expect(map.calls.some(([name]) => name === 'flyTo')).toBe(true);
    const markers = [...map.container.querySelectorAll('[data-part="pin"]')];
    expect(markers[0]!.tagName).toBe('I');
    expect(back.hidden).toBe(false);
    rm.focusNote(i + 1);
    rm.focusNote(999);
    rm.fitWhole();
    expect(back.hidden).toBe(true);
    void FakePopupMarker;
  });

  it('features off: no arrows, km labels, places, dot, popups or controls; no labels localised', () => {
    const rm = createRouteMap(box(), { lib: fakeFullLib, labels: false, features: { arrows: false, kmLabels: false, places: false, dot: false, popups: false, controls: false, obstacles: false, selection: false } });
    void rm.show(data50);
    const map = lastMap();
    map.loadStyle();
    map.fire('idle');
    expect(map.controls).toHaveLength(0);
    expect(map.container.querySelector('[data-part="km-label"], [data-part="arrow"], [data-part="dot"]')).toBeNull();
    expect(map.layers.map((l) => l.id)).not.toContain('route-places-towns');
    expect(map.layers.map((l) => l.id)).not.toContain('selection-line');
    expect(map.calls.some(([name]) => name === 'setLayoutProperty')).toBe(false);
  });

  it('park and attach move the same map; destroy removes it', () => {
    const rm = createRouteMap(box(), { lib: fakeFullLib, park: { id: 'site-park' } });
    void rm.show(data50);
    const map = lastMap();
    const host = map.container;
    rm.park();
    expect(host.parentElement!.id).toBe('site-park');
    const next = box();
    rm.attach(next);
    expect(host.parentElement).toBe(next);
    expect(host.inert).toBe(false);
    expect(map.calls.some(([name]) => name === 'resize')).toBe(true);
    void rm.show(data100);
    rm.destroy();
    expect(map.removed).toBe(true);
    expect(rm.map).toBeNull();
    rm.attach(next); // nothing to attach
    expect(next.childElementCount).toBe(0);
  });

  it('destroy is the end: show() rejects and leaves the container, by now another map\'s, as it is', async () => {
    const container = box();
    const rm = createRouteMap(container, { lib: fakeFullLib });
    void rm.show(data50);
    rm.destroy();
    const made = FakeLibMap.instances.length;
    container.setAttribute('data-rm-state', 'live');
    await expect(rm.show(data50)).rejects.toThrow(/destroyed/);
    expect(FakeLibMap.instances).toHaveLength(made);
    expect(container.getAttribute('data-rm-state')).toBe('live');
    expect(container.childElementCount).toBe(0);
    const existing = new FakeLibMap({ container: box() });
    existing.loaded = true;
    const on = createRouteMap(existing.asMap(), { lib: fakeFullLib });
    void on.show(data50);
    on.destroy();
    await expect(on.show(data50)).rejects.toThrow(/destroyed/);
    expect(existing.layers).toEqual([]);
  });

  it('attach without park, or after a park while hidden, keeps the map\'s size', () => {
    const rm = createRouteMap(box(), { lib: fakeFullLib });
    void rm.show(data50);
    const host = lastMap().container;
    const size = () => [host.style.width, host.style.height];
    expect(size()).toEqual(['100%', '100%']);
    rm.attach(box());
    expect(size()).toEqual(['100%', '100%']);
    layout(host, 0, 0, 0, 0); // in a closed tab panel
    rm.park();
    rm.attach(box());
    expect(size()).toEqual(['100%', '100%']);
  });

  it('on an existing map: no new map, the layers once its style is there', async () => {
    const container = box();
    const existing = new FakeLibMap({ container });
    existing.loaded = true;
    const rm = createRouteMap(existing.asMap(), { lib: fakeFullLib });
    const shown = rm.show(data50);
    expect(FakeLibMap.instances).toHaveLength(1);
    expect(existing.layers.map((l) => l.id)).toContain('route-line');
    draw(existing);
    await shown;
    rm.park(); // the host's map stays where it is
    expect(existing.container.parentElement).toBe(document.body);
    const before = existing.listenerCount();
    rm.destroy();
    expect(existing.removed).toBe(false);
    // the host keeps its map without the route, and without our listeners
    expect(existing.layers).toEqual([]);
    expect([...existing.sources.keys()]).toEqual([]);
    expect([...existing.images]).toEqual([]);
    expect(existing.listenerCount()).toBeLessThan(before);
    existing.fire('style.load');
    expect(existing.layers).toEqual([]);
  });

  it('destroy resolves the show() still waiting; a map parked while loading does not turn live', async () => {
    const container = box();
    const rm = createRouteMap(container, { lib: fakeFullLib });
    const shown = rm.show(data50);
    const map = lastMap();
    map.loadStyle();
    rm.park();
    draw(map);
    await shown;
    expect(container.getAttribute('data-rm-state')).toBe('loading');
    const waiting = rm.show(data100);
    rm.destroy();
    await waiting;
  });

  it('lazy: the map only when the container comes into view; a newer route replaces the waiting one; park stops it', async () => {
    let callback: (entries: { isIntersecting: boolean }[]) => void = () => {};
    const observe = vi.fn();
    const disconnect = vi.fn();
    vi.stubGlobal('IntersectionObserver', class { constructor(cb: typeof callback) { callback = cb; } observe = observe; disconnect = disconnect; });
    const rm = createRouteMap(box(), { lib: fakeFullLib, lazy: { rootMargin: '100px' } });
    const first = rm.show(data50);
    const second = rm.show(data100);
    await first; // replaced: resolved
    expect(FakeLibMap.instances).toHaveLength(0);
    callback([{ isIntersecting: false }]);
    expect(FakeLibMap.instances).toHaveLength(0);
    callback([{ isIntersecting: true }]);
    const map = lastMap();
    map.loadStyle();
    draw(map);
    await second;
    expect(rm.data).toBe(data100);

    const parked = createRouteMap(box(), { lib: fakeFullLib, lazy: true });
    const waiting = parked.show(data50);
    parked.park();
    await waiting;
    callback([{ isIntersecting: true }]);
  });

  it('lazy: parked before it came into view, attached: the map waits for the new container, then comes', async () => {
    const watched: Element[] = [];
    let callback: (entries: { isIntersecting: boolean }[]) => void = () => {};
    vi.stubGlobal('IntersectionObserver', class { constructor(cb: typeof callback) { callback = cb; } observe(el: Element) { watched.push(el); } disconnect() {} });
    const rm = createRouteMap(box(), { lib: fakeFullLib, lazy: true });
    rm.attach(box()); // nothing to show yet
    const lives = vi.fn();
    rm.on('live', lives);
    const shown = rm.show(data50);
    rm.park();
    await shown;
    const next = box();
    rm.attach(next);
    expect(watched.at(-1)).toBe(next);
    expect(next.getAttribute('data-rm-state')).toBe('loading');
    callback([{ isIntersecting: true }]);
    const map = lastMap();
    expect(next.contains(map.container)).toBe(true);
    map.loadStyle();
    draw(map);
    expect(next.getAttribute('data-rm-state')).toBe('live');
    expect(lives).toHaveBeenCalledTimes(1);

    // attached elsewhere without park(): the same show() waits for the new container
    const other = createRouteMap(box(), { lib: fakeFullLib, lazy: true });
    const waiting = other.show(data50);
    const moved = box();
    other.attach(moved);
    expect(watched.at(-1)).toBe(moved);
    callback([{ isIntersecting: true }]);
    lastMap().loadStyle();
    draw(lastMap());
    await waiting;
    expect(moved.getAttribute('data-rm-state')).toBe('live');
  });
});

describe('what the audit found', () => {
  const live = async (rm: ReturnType<typeof createRouteMap>, data: RouteData, options = {}) => { const shown = rm.show(data, options); if (!lastMap().loaded) lastMap().loadStyle(); draw(lastMap()); await shown; };

  it('a listener that throws stops neither show() nor the other listeners', async () => {
    const reported = vi.fn();
    vi.stubGlobal('reportError', reported);
    const container = box();
    const rm = createRouteMap(container, { lib: fakeFullLib });
    const heard = vi.fn();
    for (const type of ['route', 'live'] as const) { rm.on(type, () => { throw new Error(type); }); rm.on(type, heard); }
    await live(rm, data50);
    expect(container.getAttribute('data-rm-state')).toBe('live');
    expect(heard).toHaveBeenCalledTimes(2);
    expect(reported.mock.calls.map(([e]) => (e as Error).message)).toEqual(['route', 'live']);
  });

  it('a route shown while another style loads waits for it', async () => {
    const container = box();
    const rm = createRouteMap(container, { lib: fakeFullLib });
    await live(rm, data50);
    const map = lastMap();
    map.layers = [];
    map.sources.clear(); // setStyle(url, { diff: false })
    map.fire('styledataloading');
    const shown = rm.show(data100);
    expect(map.sources.size).toBe(0);
    map.loadStyle();
    draw(map);
    await shown;
    expect(container.getAttribute('data-rm-state')).toBe('live');
  });

  it('a route without heights leaves nothing of the last profile', async () => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    Object.defineProperty(svg, 'clientWidth', { value: 800 });
    Object.defineProperty(svg, 'clientHeight', { value: 110 });
    const [hover, status, clearButton] = [document.createElement('div'), document.createElement('div'), document.createElement('button')];
    const rm = createRouteMap(box(), { lib: fakeFullLib });
    await live(rm, data50, { profile: { svg, hover, status, clearButton } });
    rm.select({ a: 30, b: 10 }); // from code, the wrong way round
    expect(clearButton.hidden).toBe(false);
    await live(rm, { ...data100, profile: [] }, { profile: { svg, hover, status, clearButton } });
    expect([svg.childElementCount, status.textContent, clearButton.hidden, svg.hasAttribute('role')]).toEqual([0, '', true, false]);
  });

  it('over maxPins notes: the stops keep their pins, the others are points with a popup', async () => {
    const notes = Array.from({ length: 30 }, (_, i) => ({ type: i === 29 ? 'food' : 'info', title: `N${i}`, lat: 49.3, lng: 16.1 }));
    const container = box();
    const rm = createRouteMap(container, { lib: fakeFullLib, maxPins: 5 });
    await live(rm, { ...data50, notes });
    expect([...container.querySelectorAll('[data-part="pin"]')].map((p) => p.getAttribute('aria-label'))).toEqual(['N0', 'N1', 'N2', 'N3', 'N29']);
    expect((lastMap().sources.get('route-notes')!.data as { features: unknown[] }).features).toHaveLength(25);
  });

  it("the host's own map paints a stretch again after park() and attach()", async () => {
    const host = new FakeLibMap({ container: box() });
    host.loadStyle();
    const rm = createRouteMap(host.asMap(), { lib: fakeFullLib });
    const shown = rm.show(data50);
    rm.park(); // before it was drawn
    draw(host);
    await shown;
    rm.attach(box());
    draw(host);
    expect(host.container.getAttribute('data-rm-state')).toBe('live');
    rm.select({ a: 10, b: 20 });
    expect(host.getPaintProperty('route-line', 'line-opacity')).toBe(rm.look.selection.dimOpacity);
  });

  it('the credit is folded unless the host wants it written out', () => {
    for (const [compact, folded] of [[undefined, true], [true, true], [false, false]] as const) {
      const container = box();
      const credit = Object.assign(document.createElement('details'), { className: 'maplibregl-ctrl-attrib' });
      container.append(credit);
      const lib = { ...fakeFullLib, Map: class extends FakeLibMap { constructor(o: Record<string, unknown>) { super(o); this.container = container; } } } as unknown as typeof fakeFullLib;
      void createRouteMap(container, { lib, ...(compact === undefined ? {} : { mapOptions: { attributionControl: { compact } } }) }).show(data50);
      expect(credit.classList.contains('maplibregl-compact')).toBe(folded);
    }
  });

  it('a long recording is drawn with fewer points and measured with all of them', async () => {
    const line = Array.from({ length: 12_000 }, (_, i): [number, number, number, number] => [16 + i * 1e-5, 49.3 + Math.sin(i / 900) * 0.01, 400, i * 0.001]);
    const rm = createRouteMap(box(), { lib: fakeFullLib });
    await live(rm, { ...data50, line, profile: [[0, 400], [11.999, 400]], length: 11.999, notes: [] });
    const drawn = (lastMap().sources.get('route')!.data as { geometry: { coordinates: number[][] } }).geometry.coordinates;
    expect(drawn.length).toBeLessThan(3000);
    expect([drawn[0], drawn.at(-1)]).toEqual([line[0]!.slice(0, 2), line.at(-1)!.slice(0, 2)]);
    expect(rm.data!.line).toHaveLength(12_000);
  });

  it('on demand: connects to the map\'s server while MapLibre is on its way, once', async () => {
    document.head.querySelectorAll('link[rel="preconnect"]').forEach((link) => link.remove());
    const links = () => [...document.head.querySelectorAll<HTMLLinkElement>('link[rel="preconnect"]')].map((link) => link.getAttribute('href'));
    const lib = () => new Promise<typeof fakeFullLib>(() => {});
    void createRouteMap(box(), { lib: fakeFullLib }).show(data50);
    for (const styleUrl of ['/style.json', 'pmtiles://x', 'http://[']) void createRouteMap(box(), { lib, styleUrl }).show(data50);
    expect(links()).toEqual([]);
    void createRouteMap(box(), { lib }).show(data50);
    void createRouteMap(box(), { lib }).show(data50);
    expect(links()).toEqual(['https://tiles.openfreemap.org']);
  });

  it('a static map that cannot be made leaves no map behind', () => {
    const container = box();
    expect(() => createStaticRouteMap(container, data50, { lib: fakeFullLib, render: { pin: () => { throw new Error('hook'); } } })).toThrow('hook');
    expect(lastMap().removed).toBe(true);
    expect(container.hasAttribute('data-rm-state')).toBe(false);
  });
});

describe('MapLibre loaded on demand', () => {
  type Lib = typeof fakeFullLib;
  /** A `lib` function whose download ends when the test says so. */
  const download = () => {
    const waiting: { resolve(lib: unknown): void; reject(error?: unknown): void }[] = [];
    const lib = vi.fn(() => new Promise<Lib>((resolve, reject) => { waiting.push({ resolve: resolve as (lib: unknown) => void, reject }); }));
    return { lib, arrives: (module: unknown = fakeFullLib) => waiting.at(-1)!.resolve(module), breaks: (error?: unknown) => waiting.at(-1)!.reject(error) };
  };
  const turn = () => new Promise((resolve) => { setTimeout(resolve, 5); });
  /** The viewport: `reach()` brings the container last watched near it. */
  const viewport = () => {
    let callback: (entries: { isIntersecting: boolean }[]) => void = () => {};
    vi.stubGlobal('IntersectionObserver', class { constructor(cb: typeof callback) { callback = cb; } observe() {} disconnect() {} });
    return { reach: () => callback([{ isIntersecting: true }]) };
  };

  it('is asked for once, by the first show(); then the map is the same as with MapLibre given', async () => {
    const seen = async (lib: Lib | (() => Promise<Lib>)) => {
      const container = box();
      const rm = createRouteMap(container, { lib, language: 'en', mapOptions: { maxZoom: 16 } });
      const events: string[] = [];
      for (const type of ['map', 'route', 'style', 'live', 'error'] as const) rm.on(type, () => events.push(type));
      const shown = rm.show(data50);
      await turn();
      const map = lastMap();
      map.loadStyle();
      draw(map);
      await shown;
      return { events, options: { ...map.options, container: null }, layers: map.layers, calls: map.calls, controls: map.controls.length, html: container.innerHTML, state: container.getAttribute('data-rm-state') };
    };
    const lib = vi.fn(async () => fakeFullLib);
    expect(await seen(lib)).toEqual(await seen(fakeFullLib));
    expect(lib).toHaveBeenCalledTimes(1);

    const later = download();
    const rm = createRouteMap(box(), { lib: later.lib });
    expect(later.lib).not.toHaveBeenCalled();
    void rm.show(data50);
    expect(later.lib).toHaveBeenCalledTimes(1);
  });

  it('while it is on its way the profile works, and a stretch picked on it is on the map when it comes', async () => {
    const { lib, arrives } = download();
    const container = box();
    const rm = createRouteMap(container, { lib, language: 'en' });
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    Object.defineProperty(svg, 'clientWidth', { value: 800 });
    Object.defineProperty(svg, 'clientHeight', { value: 110 });
    const back = document.createElement('button');
    const shown = rm.show(data50, { profile: { svg, hover: document.createElement('div') }, back });
    expect(svg.querySelectorAll('[data-part="profile-line"]')).toHaveLength(1);
    expect(container.getAttribute('data-rm-state')).toBe('loading');
    rm.select({ a: 10, b: 20 });
    rm.focusNote(0); // no map to show it on yet
    rm.fitWhole();
    rm.select({ a: 10, b: 20 });
    expect(rm.map).toBeNull();
    arrives();
    await turn();
    lastMap().loadStyle();
    draw(lastMap());
    await shown;
    expect(lastMap().getPaintProperty('route-line', 'line-opacity')).toBe(rm.look.selection.dimOpacity);
  });

  it('lazy: not before the map is near and the page has loaded', async () => {
    const { reach } = viewport();
    vi.stubGlobal('requestIdleCallback', (run: () => void) => { setTimeout(run); });
    const ready = vi.spyOn(document, 'readyState', 'get').mockReturnValue('interactive');
    const { lib, arrives } = download();
    const shown = createRouteMap(box(), { lib, lazy: true }).show(data50);
    await turn();
    expect(lib).not.toHaveBeenCalled();
    reach();
    await turn();
    expect(lib).not.toHaveBeenCalled();
    window.dispatchEvent(new Event('load'));
    await turn();
    expect(lib).toHaveBeenCalledTimes(1);
    arrives();
    await turn();
    lastMap().loadStyle();
    draw(lastMap());
    await shown;
    ready.mockRestore();
  });

  it('lazy: a page that never finishes loading keeps the map away for 3 s at most, also in Safari', async () => {
    vi.useFakeTimers();
    try {
      const { reach } = viewport();
      vi.stubGlobal('requestIdleCallback', undefined);
      const ready = vi.spyOn(document, 'readyState', 'get').mockReturnValue('interactive');
      const { lib } = download();
      void createRouteMap(box(), { lib, lazy: true }).show(data50);
      reach();
      await vi.advanceTimersByTimeAsync(2900);
      expect(lib).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(300);
      expect(lib).toHaveBeenCalledTimes(1);
      ready.mockRestore();
    } finally { vi.useRealTimers(); }
  });

  it('a download that fails: show() rejects, the listeners hear it, the next show() asks again', async () => {
    const { lib, arrives, breaks } = download();
    const container = box();
    const rm = createRouteMap(container, { lib });
    const heard: string[] = [];
    rm.on('error', (e) => heard.push(e.message));
    const tries: [() => void, RegExp][] = [
      [() => breaks(new Error('offline')), /^offline$/],
      [() => breaks(), /MapLibre did not load/],
      [() => arrives({ default: {} }), /did not give MapLibre/],
      [() => arrives(null), /did not give MapLibre/],
    ];
    for (const [happens, message] of tries) {
      const shown = rm.show(data50);
      await turn();
      happens();
      await expect(shown).rejects.toThrow(message);
      expect(container.getAttribute('data-rm-state')).toBe('error');
    }
    expect(heard).toHaveLength(4);
    const shown = rm.show(data50);
    expect(container.getAttribute('data-rm-state')).toBe('loading');
    await turn();
    arrives({ default: fakeFullLib }); // a UMD build through some bundlers
    await turn();
    lastMap().loadStyle();
    draw(lastMap());
    await shown;
    expect(container.getAttribute('data-rm-state')).toBe('live');
    expect(FakeLibMap.instances).toHaveLength(1);
  });

  it('another route, park(), destroy() and attach() while it is on its way', async () => {
    const { lib, arrives, breaks } = download();
    const rm = createRouteMap(box(), { lib });
    const first = rm.show(data50);
    const second = rm.show(data100);
    await first; // replaced: resolved at once
    const next = box();
    rm.attach(next); // the map comes into the new container
    arrives();
    await turn();
    expect(lib).toHaveBeenCalledTimes(1);
    expect(FakeLibMap.instances).toHaveLength(1);
    expect(next.contains(lastMap().container)).toBe(true);
    lastMap().loadStyle();
    draw(lastMap());
    await second;
    expect(rm.data).toBe(data100);

    for (const leave of ['park', 'destroy'] as const) {
      const gone = download();
      const container = box();
      const other = createRouteMap(container, { lib: gone.lib });
      const error = vi.fn();
      other.on('error', error);
      const shown = other.show(data50);
      await turn();
      other[leave]();
      await shown; // resolved at once
      if (leave === 'park') gone.arrives(); else gone.breaks(new Error('offline'));
      await turn();
      expect(FakeLibMap.instances).toHaveLength(1);
      expect(container.getAttribute('data-rm-state')).toBe(leave === 'park' ? 'loading' : null);
      expect(error).not.toHaveBeenCalled();
      if (leave === 'destroy') continue;
      other.attach(container); // back: the map comes after all
      await turn();
      expect(FakeLibMap.instances).toHaveLength(2);
      FakeLibMap.instances.pop();
    }
    breaks();
  });

  it("the host's own map: the route is on it once MapLibre is there", async () => {
    const { lib, arrives } = download();
    const host = new FakeLibMap({ container: box() });
    host.loadStyle();
    const rm = createRouteMap(host.asMap(), { lib });
    const first = rm.show(data50);
    const second = rm.show(data100);
    await first;
    expect(host.layers).toHaveLength(0);
    arrives();
    await turn();
    draw(host);
    await second;
    expect(host.layers.map((l) => l.id)).toContain('route-line');
    expect(FakeLibMap.instances).toHaveLength(1); // the host's alone
  });
});

describe('a map that cannot be shown', () => {
  const settled = (p: Promise<void>) => p.then(() => 'shown', (e: Error) => e.message);

  it('a style that does not load: show() rejects, the listeners hear it; another style brings the route', async () => {
    const container = box();
    const rm = createRouteMap(container, { lib: fakeFullLib });
    const errors: string[] = [];
    rm.on('error', (e) => errors.push(e.message));
    const shown = settled(rm.show(data50));
    const map = lastMap();
    map.fire('error', { error: new Error('style: 404') });
    expect(await shown).toBe('style: 404');
    expect(errors).toEqual(['style: 404']);
    expect(container.getAttribute('data-rm-state')).toBe('error');
    expect(await settled(rm.show(data100))).toBe('style: 404'); // at once, not never
    map.fire('styledataloading'); // the host: map.setStyle(another)
    const again = settled(rm.show(data100));
    map.loadStyle();
    draw(map);
    draw(map);
    expect(await again).toBe('shown');
    expect(container.getAttribute('data-rm-state')).toBe('live');
    // a tile that fails later is not the route map's: MapLibre logs it, as nobody listens
    expect(map.listens('error')).toBe(false);
  });

  const WORKER = 'Worker failed to load. Check that the worker URL is correct.';
  it.each(['before', 'after'])('a worker that did not start, said %s the style has loaded: show() rejects, once for all workers', async (when) => {
    const container = box();
    const rm = createRouteMap(container, { lib: fakeFullLib });
    const errors = vi.fn();
    rm.on('error', errors);
    const shown = settled(rm.show(data50));
    const map = lastMap();
    if (when === 'after') map.loadStyle();
    for (let i = 0; i < 3; i++) map.fire('error', { error: new Error(WORKER) });
    if (when === 'before') map.loadStyle();
    expect(await shown).toBe(WORKER);
    expect(errors).toHaveBeenCalledTimes(1);
    expect(container.getAttribute('data-rm-state')).toBe('error');
    expect(await settled(rm.show(data100))).toBe(WORKER); // the style is there, the worker still is not
  });

  it('a worker that says nothing (MapLibre 5): show() rejects after a while; a slow one still brings the route', async () => {
    vi.useFakeTimers();
    try {
      const container = box();
      const rm = createRouteMap(container, { lib: fakeFullLib });
      const shown = settled(rm.show(data50));
      const map = lastMap();
      map.loadStyle();
      map.fire('sourcedata', { sourceId: 'route', sourceDataType: 'visibility' }); // comes without a worker
      map.fire('sourcedata', { sourceId: 'places', sourceDataType: 'content' });
      vi.advanceTimersByTime(14_000);
      expect(container.getAttribute('data-rm-state')).toBe('loading');
      vi.advanceTimersByTime(2000);
      expect(await shown).toMatch(/worker has not answered in 15 s.*worker-src/);
      expect(container.getAttribute('data-rm-state')).toBe('error');
      map.fire('sourcedata', { sourceId: 'route', sourceDataType: 'content' });
      draw(map);
      expect(container.getAttribute('data-rm-state')).toBe('live');
      const next = settled(rm.show(data100));
      draw(map);
      expect(await next).toBe('shown');
    } finally { vi.useRealTimers(); }
  });

  it('a worker that answers is watched no more, nor is a destroyed map', () => {
    vi.useFakeTimers();
    try {
      const container = box();
      const rm = createRouteMap(container, { lib: fakeFullLib });
      void rm.show(data50);
      const map = lastMap();
      map.loadStyle();
      map.fire('sourcedata', { sourceId: 'route', sourceDataType: 'content' });
      expect(vi.getTimerCount()).toBe(0);
      expect([map.listens('error'), map.listens('sourcedata')]).toEqual([false, false]);
      const other = createRouteMap(box(), { lib: fakeFullLib });
      void other.show(data50);
      lastMap().loadStyle();
      expect(vi.getTimerCount()).toBe(1);
      other.destroy();
      expect(vi.getTimerCount()).toBe(0);
    } finally { vi.useRealTimers(); }
  });

  it('a tile that fails before the route is drawn: logged as MapLibre would, unless the host listens', () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const container = box();
    void createRouteMap(container, { lib: fakeFullLib }).show(data50);
    const map = lastMap();
    map.loadStyle();
    const error = new Error('tile: 404');
    map.fire('error', { error });
    expect(log.mock.calls).toEqual([[error]]);
    map.on('error', () => {});
    map.fire('error', { error });
    expect(log).toHaveBeenCalledTimes(1);
    expect(container.getAttribute('data-rm-state')).toBe('loading');
    log.mockRestore();
  });

  it('no WebGL: show() rejects, also lazily, nothing is left in the container, a later show() tries again', async () => {
    let broken = true;
    const lib = { ...fakeFullLib, Map: class extends FakeLibMap { constructor(o: Record<string, unknown>) { if (broken) throw new Error('no WebGL'); super(o); } } } as unknown as typeof fakeFullLib;
    const container = box();
    const rm = createRouteMap(container, { lib });
    const shown = settled(rm.show(data50));
    const heard = new Promise((resolve) => rm.on('error', resolve)); // a listener added after show() hears it too
    expect(await shown).toBe('no WebGL');
    expect(await heard).toBeInstanceOf(Error);
    expect(container.children).toHaveLength(0);
    broken = false;
    const again = settled(rm.show(data50));
    lastMap().loadStyle();
    draw(lastMap());
    expect(await again).toBe('shown');

    broken = true;
    let callback: (entries: { isIntersecting: boolean }[]) => void = () => {};
    vi.stubGlobal('IntersectionObserver', class { constructor(cb: typeof callback) { callback = cb; } observe() {} disconnect() {} });
    const lazy = settled(createRouteMap(box(), { lib, lazy: true }).show(data50));
    callback([{ isIntersecting: true }]);
    expect(await lazy).toBe('no WebGL');
  });
});

describe('a route that cannot be shown', () => {
  it('a line without points: show() rejects, never throws, the listeners hear it; the next route is shown', async () => {
    const container = box();
    const rm = createRouteMap(container, { lib: fakeFullLib });
    const errors = vi.fn();
    rm.on('error', errors);
    for (const line of [[], data50.line.slice(0, 1), undefined]) await expect(rm.show({ ...data50, line } as RouteData)).rejects.toThrow(/at least two points/);
    expect(errors).toHaveBeenCalledTimes(3);
    expect(container.getAttribute('data-rm-state')).toBe('error');
    expect(FakeLibMap.instances).toHaveLength(0);
    const shown = rm.show(data50);
    const map = lastMap();
    map.loadStyle();
    // refused while a good route is being drawn: that one still comes
    await expect(rm.show({ ...data100, line: [] })).rejects.toThrow(/at least two points/);
    draw(map);
    await shown;
    expect(rm.data).toBe(data50);
    expect(container.getAttribute('data-rm-state')).toBe('live');
  });

  it('a render hook that throws: a rejection, also when the map comes later (lazy)', async () => {
    let callback: (entries: { isIntersecting: boolean }[]) => void = () => {};
    vi.stubGlobal('IntersectionObserver', class { constructor(cb: typeof callback) { callback = cb; } observe() {} disconnect() {} });
    const render = { pin: () => { throw new Error('my pin'); } };
    await expect(createRouteMap(box(), { lib: fakeFullLib, render }).show(data50)).rejects.toThrow('my pin');
    const container = box();
    const lazy = createRouteMap(container, { lib: fakeFullLib, lazy: true, render }).show(data50);
    callback([{ isIntersecting: true }]);
    await expect(lazy).rejects.toThrow('my pin');
    expect(container.getAttribute('data-rm-state')).toBe('error');
  });
});

describe('the kept map', () => {
  const live = async (options: Partial<Parameters<typeof createRouteMap>[1]> = {}, show = {}) => {
    const rm = createRouteMap(box(), { lib: fakeFullLib, ...options });
    const shown = rm.show(data50, show);
    const map = lastMap();
    map.loadStyle();
    draw(map);
    await shown;
    return { rm, map };
  };

  it('park drops the stretch; attach brings the colour and the state to the new container', async () => {
    const { rm, map } = await live();
    rm.select({ a: 5, b: 15 });
    expect(map.getPaintProperty('route-line', 'line-opacity')).toBe(0.35);
    rm.park();
    const next = box();
    rm.attach(next);
    expect(map.getPaintProperty('route-line', 'line-opacity')).toBe(1);
    expect(next.style.getPropertyValue('--rm-route-color')).toBe(data50.color);
    expect(next.getAttribute('data-rm-state')).toBe('live');
  });

  it('parked before it was drawn: live once attached again, and only once', async () => {
    const rm = createRouteMap(box(), { lib: fakeFullLib });
    const lives = vi.fn();
    rm.on('live', lives);
    const shown = rm.show(data50);
    const map = lastMap();
    map.loadStyle();
    rm.park();
    draw(map);
    await shown;
    const next = box();
    rm.attach(next);
    expect(next.getAttribute('data-rm-state')).toBe('loading');
    draw(map);
    expect(next.getAttribute('data-rm-state')).toBe('live');
    // the usual way: attach, then show the same route before the map has drawn
    rm.park();
    rm.attach(box());
    void rm.show(data50);
    void rm.show(data50);
    draw(map);
    draw(map);
    expect(lives).toHaveBeenCalledTimes(2);
  });

  it('the casing keeps its opacity for another route, also without the stretch layers', async () => {
    const { rm, map } = await live({ features: { selection: false }, look: { casing: { opacity: 0.3 } } });
    const second = rm.show(data100);
    expect(map.getPaintProperty('route-casing', 'line-opacity')).toBe(0);
    draw(map);
    await second;
    expect(map.getPaintProperty('route-casing', 'line-opacity')).toBe(0.3);
  });

  it('select() with a still profile (its svg alone) paints the stretch', async () => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    const { rm, map } = await live({}, { profile: { svg } });
    const select = vi.fn();
    rm.on('select', select);
    rm.select({ a: 5, b: 15 });
    expect(select).toHaveBeenCalledTimes(1);
    expect(map.getPaintProperty('route-line', 'line-opacity')).toBe(0.35);
  });

  it('names the map and a back button without a name; a colour that is none stays out of the page', async () => {
    const [icon, text] = [document.createElement('button'), document.createElement('button')];
    text.textContent = 'Zpět';
    const { rm, map } = await live({ language: 'en' }, { back: icon });
    expect(map.canvas.getAttribute('aria-label')).toBe('Map of the route');
    expect(icon.getAttribute('aria-label')).toBe('Whole route');
    void rm.show({ ...data50, color: 'url(https://outside.test/x)' }, { back: text });
    expect(text.hasAttribute('aria-label')).toBe(false);
    expect(document.body.innerHTML).not.toContain('outside.test');
  });
});

describe('createStaticRouteMap', () => {
  it('a still map at print resolution, ready after its marks settle, refit, a picture', async () => {
    const container = box();
    const print = createStaticRouteMap(container, data50 as RouteData, { lib: fakeFullLib, pixelRatio: 3, language: 'cs', render: { pin: (n) => `<b>${n.type}</b>` } });
    const map = lastMap();
    expect(map.options.interactive).toBe(false);
    expect(map.options.pixelRatio).toBe(3);
    expect(map.options.canvasContextAttributes).toEqual({ preserveDrawingBuffer: true });
    expect(map.options.attributionControl).toEqual({ compact: false }); // the data's credit, written out
    expect(container.getAttribute('data-rm-state')).toBe('loading');
    map.loadStyle();
    expect(map.layers.map((l) => l.id)).toContain('marker-obstacles');
    let ready = false;
    void print.ready().then(() => { ready = true; });
    map.fire('idle'); // places the marks: wait for the next idle
    await Promise.resolve();
    expect(ready).toBe(false);
    map.fire('idle');
    await Promise.resolve();
    expect(ready).toBe(true);
    await print.ready();
    expect(container.getAttribute('data-rm-state')).toBe('live');
    // other km labels: new marks, placed at an 'idle' the static map must hear after them
    let refitted = false;
    const refit = print.refit({ kmLabelRoom: 1e9 }).then(() => { refitted = true; });
    map.fire('idle');
    await Promise.resolve();
    await Promise.resolve();
    expect(refitted).toBe(false);
    map.fire('idle');
    await refit;
    map.canvas.toBlob = (cb: BlobCallback) => cb(new Blob(['png']));
    expect(await print.snapshot()).toBeInstanceOf(Blob);
    const after = print.refit();
    print.destroy();
    await after; // whoever waited goes on
    expect(map.removed).toBe(true);
    expect(container.getAttribute('data-rm-state')).toBeNull(); // from the drawing before, not from destroy
  });

  it('destroyed before it was drawn: not marked live', async () => {
    const container = box();
    const print = createStaticRouteMap(container, data50 as RouteData, { lib: fakeFullLib });
    const ready = print.ready();
    print.destroy();
    await ready;
    expect(container.getAttribute('data-rm-state')).toBeNull();
    await print.ready(); // asked after it is gone: resolved too
    await print.refit();
  });

  it('ready anyway after readyAfter (no tiles); every other km label on a small map', async () => {
    vi.useFakeTimers();
    const print = createStaticRouteMap(box(), data100, { lib: fakeFullLib, readyAfter: 1000, kmLabelRoom: 1e9, labels: false });
    const map = lastMap();
    map.loadStyle();
    const ready = print.ready();
    vi.advanceTimersByTime(1000);
    await ready;
    expect(map.container.getAttribute('data-rm-state')).toBe('live');
    const labels = [...map.container.querySelectorAll('[data-part="km-label"]')].map((el) => el.textContent);
    expect(labels[0]).toBe('20 km');
    vi.useRealTimers();
  });

  it('a route without a line is refused before a map is made', () => {
    const made = FakeLibMap.instances.length;
    for (const line of [[], data50.line.slice(0, 1), undefined]) {
      expect(() => createStaticRouteMap(box(), { ...data50, line } as RouteData, { lib: fakeFullLib })).toThrow(/at least two points/);
    }
    expect(FakeLibMap.instances).toHaveLength(made);
  });

  it('a style that does not load: ready() and refit() reject and the container says so; another style brings it back', async () => {
    const container = box();
    const print = createStaticRouteMap(container, data50, { lib: fakeFullLib });
    const map = lastMap();
    const ready = print.ready();
    map.fire('error', { error: new Error('style.json: 404') });
    await expect(ready).rejects.toThrow('404');
    expect(container.getAttribute('data-rm-state')).toBe('error');
    await expect(print.ready()).rejects.toThrow('404'); // asked afterwards too
    await expect(print.refit()).rejects.toThrow('404');
    expect(container.getAttribute('data-rm-state')).toBe('error');
    map.loadStyle(); // map.setStyle() by the host
    expect(container.getAttribute('data-rm-state')).toBe('loading');
    const again = print.ready();
    map.fire('idle');
    map.fire('idle');
    await again;
    expect(container.getAttribute('data-rm-state')).toBe('live');
    expect(map.listens('error')).toBe(false); // a tile's error from now on: MapLibre logs it
  });

  it('a style that has not come by readyAfter is an error, not a drawn map', async () => {
    vi.useFakeTimers();
    const print = createStaticRouteMap(box(), data50, { lib: fakeFullLib, readyAfter: 1000 });
    const ready = expect(print.ready()).rejects.toThrow(/style did not load in 1 s/);
    vi.advanceTimersByTime(1000);
    await ready;
    expect(lastMap().container.getAttribute('data-rm-state')).toBe('error');
    vi.useRealTimers();
  });

  it('a style\'s error nobody waits for is logged; destroyed after it: ready() resolves', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const print = createStaticRouteMap(box(), data50, { lib: fakeFullLib });
    lastMap().fire('error', { error: 'no style' });
    expect(log).toHaveBeenCalledWith(expect.objectContaining({ message: 'route-map: no style' }));
    log.mockRestore();
    print.destroy();
    await print.ready();
  });
});

describe('custom parts on paper', () => {
  it('classes, own arrows and km labels, a note without a place, a translator passed in', async () => {
    const { createTranslator } = await import('../../src/i18n.js');
    const translator = createTranslator({ language: 'de' });
    const notes = [...data50.notes, { type: 'info', km: 3 }];
    createStaticRouteMap(box(), { ...data50, notes }, {
      lib: fakeFullLib,
      translator,
      classes: { 'km-label': 'km' },
      render: { arrow: () => '<i>→</i>', kmLabel: (km) => `<em>${km}</em>` },
      look: { padding: 10 },
      ids: (await import('../../src/layers.js')).layerIds('p-'),
      mapOptions: { maxZoom: 14 },
    });
    const map = lastMap();
    map.loadStyle();
    map.fire('idle');
    expect(map.layers.map((l) => l.id)).toContain('p-route-line');
    expect(map.container.querySelector('[data-part="km-label"]')!.tagName).toBe('EM');
    expect(map.container.querySelector('[data-part="arrow-icon"]')!.tagName).toBe('I');
    expect(map.options.maxZoom).toBe(14);
  });
});

describe('branches', () => {
  it('select() without a profile paints the stretch and tells the listeners; no back button, no dot', () => {
    const rm = createRouteMap(box(), { lib: fakeFullLib, features: { dot: false } });
    const selects: unknown[] = [];
    rm.on('select', (stretch, fit) => selects.push([stretch, fit]));
    void rm.show(data50);
    const map = lastMap();
    map.loadStyle();
    rm.select({ a: 2, b: 9 });
    expect(map.getPaintProperty('route-line', 'line-opacity')).toBe(0.35);
    rm.select(null, 'whole');
    expect(selects).toEqual([[{ a: 2, b: 9 }, 'stretch'], [null, 'whole']]);
    rm.focusNote(0); // no back button: nothing to show
  });

  it('the static map: its own style URL, no label rule, a note without a position, the default resolution', () => {
    vi.stubGlobal('devicePixelRatio', 3);
    const notes = [...data50.notes, { type: 'info', title: 'Nowhere' }];
    createStaticRouteMap(box(), { ...data50, notes }, { lib: fakeFullLib, styleUrl: '/my-style.json', labels: false });
    const map = lastMap();
    expect(map.options.style).toBe('/my-style.json');
    expect(map.options.pixelRatio).toBe(3);
    map.loadStyle();
    expect(map.calls.some(([name]) => name === 'setLayoutProperty')).toBe(false);
    expect(map.container.querySelectorAll('[data-part="pin"]')).toHaveLength(data50.notes.filter((n) => n.lat != null).length);
  });
});

describe('markup in a GPX file is text', () => {
  const payload = '<img src=x onerror="window.__xss=1">Stop';
  const gpx = `<?xml version="1.0"?><gpx><wpt lat="50" lon="14.01"><name>${payload.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</name></wpt>
    <trk><trkseg><trkpt lat="50" lon="14"/><trkpt lat="50" lon="14.01"/><trkpt lat="50" lon="14.02"/></trkseg></trk></gpx>`;
  const withMarkup = () => {
    const data = fromGpx(gpx);
    return { ...data, notes: data.notes.map((n) => ({ ...n, place: payload })) };
  };

  it('the default pin and popup of the map', () => {
    const popups = vi.spyOn(FakePopup.prototype, 'setDOMContent');
    const rm = createRouteMap(box(), { lib: fakeFullLib });
    void rm.show(withMarkup());
    const map = lastMap();
    map.loadStyle();
    const pin = map.container.querySelector('[data-part="pin"]')!;
    expect(pin.getAttribute('aria-label')).toBe(payload);
    expect(pin.querySelector('img')).toBeNull();
    const popup = popups.mock.calls[0]![0] as Element;
    popups.mockRestore();
    expect(popup.textContent).toBe(payload + payload);
    expect(popup.querySelector('img')).toBeNull();
    expect(document.querySelector('img')).toBeNull();
  });

  it('the default pin of the static map', () => {
    createStaticRouteMap(box(), withMarkup(), { lib: fakeFullLib });
    const map = lastMap();
    map.loadStyle();
    expect(map.container.querySelector('[data-part="pin"]')!.getAttribute('aria-label')).toBe(payload);
    expect(document.querySelector('img')).toBeNull();
  });
});
