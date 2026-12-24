// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { foldCredit, localiseLabels, pageLanguage } from '../../src/labels.js';
import { loadMapLibre, prefetchMapLibre } from '../../src/loader.js';
import { isParked, parkElement, restoreElement } from '../../src/park.js';
import { FakeMap } from './fake-map.js';

const module = (body: string) => `data:text/javascript,${encodeURIComponent(body)}`;

/** The stylesheet <link> the loader adds, held back from the document: the test fires its load or error. */
function holdLink(): () => HTMLLinkElement {
  const append = vi.spyOn(document.head, 'append').mockImplementation(() => {});
  return () => append.mock.calls.at(-1)![0] as HTMLLinkElement;
}

afterEach(() => {
  vi.restoreAllMocks();
  document.head.innerHTML = '';
  document.body.innerHTML = '';
  document.documentElement.lang = '';
});

describe('loadMapLibre', () => {
  it('loads the module once, sets the worker, and the stylesheet once', async () => {
    const url = module('export class Map {} export function setWorkerUrl(u) { globalThis.__worker = u; } globalThis.__loads = (globalThis.__loads ?? 0) + 1;');
    holdLink();
    document.head.insertAdjacentHTML('beforeend', '<link rel="stylesheet" href="/assets/maplibre-gl.css">');
    const [a, b] = await Promise.all([
      loadMapLibre({ module: url, css: '/assets/maplibre-gl.css', worker: '/assets/worker.js' }),
      loadMapLibre({ module: url }),
    ]);
    expect(a).toBe(b);
    expect(typeof a.Map).toBe('function');
    expect((globalThis as Record<string, unknown>).__loads).toBe(1);
    expect((globalThis as Record<string, unknown>).__worker).toMatch(/\/assets\/worker\.js$/);
    expect(document.head.querySelectorAll('link')).toHaveLength(1);
  });

  it('the module is there already: a later call still brings its stylesheet and its worker', async () => {
    const url = module('export class Map {} export function setWorkerUrl(u) { globalThis.__later = u; } // later');
    const link = holdLink();
    const lib = await loadMapLibre({ module: url });
    expect(vi.mocked(document.head.append)).not.toHaveBeenCalled();
    let styled = 0;
    const calls = [1, 2].map(() => loadMapLibre({ module: url, css: '/later.css', worker: '/later-worker.js' }).then((l) => { styled++; return l; }));
    await new Promise((resolve) => setTimeout(resolve));
    expect(vi.mocked(document.head.append)).toHaveBeenCalledTimes(1); // one link, both wait for it
    expect(styled).toBe(0);
    link().dispatchEvent(new Event('load'));
    expect(await Promise.all(calls)).toEqual([lib, lib]);
    expect((globalThis as Record<string, unknown>).__later).toMatch(/\/later-worker\.js$/);
  });

  it('takes a default export too, and adds a missing stylesheet', async () => {
    const url = module('const lib = { Map: class {}, setWorkerUrl() {} }; export default lib;');
    const link = holdLink();
    const promise = loadMapLibre({ module: url, css: '/maplibre-gl.css' });
    expect(link().href).toMatch(/\/maplibre-gl\.css$/);
    link().dispatchEvent(new Event('load'));
    expect(typeof (await promise).Map).toBe('function');
  });

  it('a module that is not MapLibre, or cannot take a worker URL, is refused', async () => {
    await expect(loadMapLibre({ module: module('export const x = 1;') })).rejects.toThrow(/not MapLibre/);
    await expect(loadMapLibre({ module: module('export class Map {}'), worker: '/w.js' })).rejects.toThrow(/setWorkerUrl/);
  });

  it('a failed load rejects and may be tried again', async () => {
    const url = module('export class Map {}');
    const link = holdLink();
    const promise = loadMapLibre({ module: url, css: '/missing.css' });
    link().dispatchEvent(new Event('error'));
    await expect(promise).rejects.toThrow(/did not load/);
    const again = loadMapLibre({ module: url });
    await expect(again).resolves.toBeTruthy();
  });
});

describe('labels', () => {
  it('localises the place names only, in the page language by default', () => {
    document.documentElement.lang = 'cs-CZ';
    expect(pageLanguage()).toBe('cs');
    const map = new FakeMap([
      { id: 'place', type: 'symbol', layout: { 'text-field': ['coalesce', ['get', 'name:latin'], ['get', 'name']] } },
      { id: 'road-number', type: 'symbol', layout: { 'text-field': ['get', 'ref'] } },
      { id: 'water', type: 'fill' },
    ]);
    localiseLabels(map.asMap());
    expect(map.calls).toEqual([['setLayoutProperty', 'place', 'text-field', ['coalesce', ['get', 'name:cs'], ['get', 'name:latin'], ['get', 'name']]]]);
    map.calls = [];
    localiseLabels(map.asMap(), 'de', { labels: ['name_{lang}'], localiseWhen: 'ref' });
    expect(map.calls).toEqual([['setLayoutProperty', 'road-number', 'text-field', ['coalesce', ['get', 'name_de']]]]);
  });

  it('English without <html lang>', () => {
    expect(pageLanguage()).toBe('en');
    document.documentElement.lang = 'cs_CZ';
    expect(pageLanguage()).toBe('cs');
    document.documentElement.lang = '';
  });

  it('folds the credit, and does nothing without it', () => {
    const map = new FakeMap();
    foldCredit(map.asMap());
    map.container.innerHTML = '<details class="maplibregl-ctrl-attrib maplibregl-compact-show" open></details>';
    foldCredit(map.asMap());
    const credit = map.container.querySelector('details')!;
    expect(credit.className).toBe('maplibregl-ctrl-attrib maplibregl-compact');
    expect(credit.hasAttribute('open')).toBe(false);
  });
});

describe('park', () => {
  it('parks at its size, inert, and restores', () => {
    const element = document.createElement('div');
    element.getBoundingClientRect = () => ({ width: 300, height: 200 }) as DOMRect;
    document.body.append(element);
    parkElement(element);
    expect(isParked(element)).toBe(true);
    expect(element.style.width).toBe('300px');
    expect(element.inert).toBe(true);
    parkElement(element); // already there
    expect(document.querySelectorAll('#route-map-park')).toHaveLength(1);
    restoreElement(element);
    expect(element.style.width).toBe('');
    expect(element.inert).toBe(false);
  });

  it('gives back the element\'s own inline size, also after parking twice', () => {
    const element = document.createElement('div');
    element.style.cssText = 'width:100%;height:100%';
    element.getBoundingClientRect = () => ({ width: 800, height: 420 }) as DOMRect;
    document.body.append(element);
    parkElement(element);
    parkElement(element); // its pixel size must not become its own
    expect(element.style.height).toBe('420px');
    restoreElement(element);
    expect([element.style.width, element.style.height]).toEqual(['100%', '100%']);
  });

  it('a hidden element keeps its own size, a custom park, nothing for null', () => {
    const element = document.createElement('div');
    parkElement(element, { id: 'my-park' });
    expect(isParked(element, { id: 'my-park' })).toBe(true);
    expect(element.style.width).toBe('');
    parkElement(null);
    restoreElement(undefined);
  });
});

describe('prefetchMapLibre', () => {
  const links = () => [...document.head.querySelectorAll<HTMLLinkElement>('link[rel="prefetch"]')].map((link) => [link.getAttribute('href'), link.getAttribute('as'), link.crossOrigin]);
  it('asks for the files in the background once the page has loaded, not for a visitor who saves data', () => {
    const assets = { module: '/m.mjs', worker: '/w.mjs', css: '/m.css' };
    const ready = vi.spyOn(document, 'readyState', 'get').mockReturnValue('interactive');
    prefetchMapLibre(assets);
    expect(links()).toEqual([]);
    window.dispatchEvent(new Event('load'));
    expect(links().map(([href, as]) => [href, as])).toEqual([['/m.mjs', 'script'], ['/w.mjs', 'script'], ['/m.css', 'style']]);
    ready.mockRestore();
    document.head.querySelectorAll('link').forEach((link) => link.remove());
    vi.stubGlobal('navigator', { connection: { saveData: true } });
    prefetchMapLibre(assets);
    expect(links()).toEqual([]);
    vi.unstubAllGlobals();
    prefetchMapLibre({ module: '/m.mjs' });
    expect(links()).toHaveLength(1);
    document.head.querySelectorAll('link').forEach((link) => link.remove());
  });
});
