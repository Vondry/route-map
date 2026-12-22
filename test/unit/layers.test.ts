// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import {
  addPlaces, addRouteLayers, addSelectionLayers, layerIds, obstacles, paintSelection, removeRouteLayers, routeSources, setRouteData, setRouteVisible,
} from '../../src/layers.js';
import { DEFAULT_COLOR } from '../../src/color.js';
import { DEFAULT_ROUTE_LOOK, routeLook } from '../../src/look.js';
import type { RouteData } from '../../src/types.js';
import { FakeMap, fakeLib, layout } from './fake-map.js';

const data: RouteData = {
  line: [[16, 49, 400, 0], [16.1, 49, 420, 5], [16.2, 49.1, 410, 10]],
  profile: [[0, 400], [10, 410]],
  length: 10,
  bbox: [16, 49, 16.2, 49.1],
  notes: [{ type: 'caution', km: 1, kmTo: 2, segment: [[16, 49], [16.02, 49]] }, { type: 'food', km: 5 }],
  places: [{ name: 'Ruda', lat: 49.3, lng: 16.1, class: 'village', rank: 3 }, { name: 'Tišnov', lat: 49.3, lng: 16.4, class: 'town' }],
  color: '#007942',
};
const order = (map: FakeMap) => map.layers.map((l) => l.id);

describe('look', () => {
  it('merges at any depth, arrays replaced whole', () => {
    const look = routeLook({ casing: { width: 11 }, caution: { dash: [2, 1] } });
    expect(look.casing).toEqual({ ...DEFAULT_ROUTE_LOOK.casing, width: 11 });
    expect(look.caution.dash).toEqual([2, 1]);
    expect(routeLook()).toEqual(DEFAULT_ROUTE_LOOK);
  });

  it('a look parsed from JSON cannot change the look object\'s prototype', () => {
    const look = routeLook(JSON.parse('{"__proto__": {"polluted": true}, "constructor": {"x": 1}, "lineWidth": 7}'));
    expect(Object.getPrototypeOf(look)).toBe(Object.prototype);
    expect((look as unknown as { polluted?: boolean }).polluted).toBeUndefined();
    expect(look.lineWidth).toBe(7);
  });
});

describe('route layers', () => {
  it('casing, line, selection, cautions in this order, with the look', () => {
    const map = new FakeMap();
    addRouteLayers(map.asMap(), data, DEFAULT_ROUTE_LOOK, { selection: true });
    expect(order(map)).toEqual(['route-casing', 'route-line', 'selection-casing', 'selection-line', 'climb-line', 'caution-base', 'caution-dash']);
    expect(map.getLayer('route-line')!.paint!['line-color']).toBe('#007942');
    expect((map.getSource('cautions')!.data as { features: unknown[] }).features).toHaveLength(1);
  });

  it('under a layer of the style, with a prefix; no cautions without any', () => {
    const map = new FakeMap();
    map.layers.push({ id: 'labels', type: 'symbol' });
    const prefixed = layerIds('ride-');
    addRouteLayers(map.asMap(), { ...data, notes: [] }, DEFAULT_ROUTE_LOOK, { ids: prefixed, beforeId: 'labels', selection: true });
    expect(order(map)).toEqual(['ride-route-casing', 'ride-route-line', 'ride-selection-casing', 'ride-selection-line', 'ride-climb-line', 'labels']);
    const always = new FakeMap();
    addRouteLayers(always.asMap(), { ...data, notes: [] }, DEFAULT_ROUTE_LOOK, { alwaysCautions: true });
    expect(order(always)).toContain('caution-dash');
  });

  it('a colour that is none, or a variable the page does not have, is never given to the map: it would leave the line out', () => {
    const map = new FakeMap();
    addRouteLayers(map.asMap(), { ...data, color: 'url(x)' }, DEFAULT_ROUTE_LOOK, { selection: true });
    const colors = () => ['route-line', 'selection-line'].map((id) => map.getLayer(id)!.paint!['line-color']);
    expect(colors()).toEqual([DEFAULT_COLOR, DEFAULT_COLOR]);
    setRouteData(map.asMap(), data);
    paintSelection(map.asMap(), data, DEFAULT_ROUTE_LOOK, null, null, { lib: fakeLib });
    expect(colors()).toEqual([data.color, data.color]);
    setRouteData(map.asMap(), { ...data, color: 'var(--missing)' });
    paintSelection(map.asMap(), { ...data, color: 'var(--missing)' }, DEFAULT_ROUTE_LOOK, null, null, { lib: fakeLib });
    expect(colors()).toEqual([DEFAULT_COLOR, DEFAULT_COLOR]);
  });

  it('another route on the same layers', () => {
    const map = new FakeMap();
    addRouteLayers(map.asMap(), data, DEFAULT_ROUTE_LOOK, { alwaysCautions: true });
    setRouteData(map.asMap(), { ...data, color: '#1f5fa8', notes: [] });
    expect(map.getLayer('route-line')!.paint!['line-color']).toBe('#1f5fa8');
    expect((map.getSource('cautions')!.data as { features: unknown[] }).features).toHaveLength(0);
    setRouteData(new FakeMap().asMap(), data); // no layers yet: nothing to do
  });

  it('routeSources skips one-point segments', () => {
    expect(routeSources({ line: data.line, notes: [{ type: 'caution', segment: [[1, 2]] }] }).cautions.features).toHaveLength(0);
  });
});

describe('selection', () => {
  it('draws the stretch, dims the route, frames the mark or the stretch, returns to the whole', () => {
    const map = new FakeMap();
    addRouteLayers(map.asMap(), data, DEFAULT_ROUTE_LOOK, { selection: true });
    const options = { lib: fakeLib, bounds: [[16, 49], [16.2, 49.1]] as [[number, number], [number, number]], duration: 0 };
    expect(paintSelection(map.asMap(), data, DEFAULT_ROUTE_LOOK, { a: 2, b: 8 }, 'stretch', options)).toBe(true);
    expect(map.getLayer('route-line')!.paint!['line-opacity']).toBe(DEFAULT_ROUTE_LOOK.selection.dimOpacity);
    const fit = map.calls.filter(([name]) => name === 'fitBounds');
    expect(fit).toHaveLength(1);
    paintSelection(map.asMap(), data, DEFAULT_ROUTE_LOOK, { a: 2, b: 8, mark: { a: 3, b: 4 } }, 'stretch', options);
    expect((map.getSource('climb')!.data as { type: string }).type).toBe('Feature');
    paintSelection(map.asMap(), data, DEFAULT_ROUTE_LOOK, null, 'whole', options);
    expect(map.getLayer('route-line')!.paint!['line-opacity']).toBe(1);
    expect(map.calls.filter(([name]) => name === 'fitBounds')).toHaveLength(3);
    paintSelection(map.asMap(), data, DEFAULT_ROUTE_LOOK, null, 'whole', { lib: fakeLib }); // no bounds: the camera stays
    expect(map.calls.filter(([name]) => name === 'fitBounds')).toHaveLength(3);
  });

  it('before the layers exist it says so', () => {
    const map = new FakeMap();
    expect(paintSelection(map.asMap(), data, DEFAULT_ROUTE_LOOK, { a: 1, b: 2 }, null, { lib: fakeLib })).toBe(false);
    addSelectionLayers(map.asMap(), data, DEFAULT_ROUTE_LOOK);
    expect(order(map)).toEqual(['selection-casing', 'selection-line', 'climb-line']);
  });
});

describe('visibility', () => {
  it('transparent at once, back with the style transition after the next frame', () => {
    const map = new FakeMap();
    addRouteLayers(map.asMap(), data, DEFAULT_ROUTE_LOOK, { selection: true });
    setRouteVisible(map.asMap(), false);
    expect(map.getLayer('route-line')!.paint!['line-opacity']).toBe(0);
    setRouteVisible(map.asMap(), true);
    expect(map.getLayer('route-line')!.paint!['line-opacity']).toBeUndefined();
    map.fire('render');
    expect(map.getLayer('route-line')!.paint!['line-opacity-transition']).toEqual({ duration: 300, delay: 0 });
  });
});

describe('places', () => {
  it('villages and towns as two layers, then new data on the same source', () => {
    const map = new FakeMap();
    addPlaces(map.asMap(), data, DEFAULT_ROUTE_LOOK);
    expect(order(map)).toEqual(['route-places-villages', 'route-places-towns']);
    const features = (map.getSource('route-places')!.data as { features: { properties: { town: boolean; rank: number } }[] }).features;
    expect(features.map((f) => f.properties)).toEqual([{ name: 'Ruda', town: false, rank: 3 }, { name: 'Tišnov', town: true, rank: 0 }]);
    addPlaces(map.asMap(), { places: [] }, DEFAULT_ROUTE_LOOK);
    expect((map.getSource('route-places')!.data as { features: unknown[] }).features).toHaveLength(0);
    addPlaces(new FakeMap().asMap(), {}, DEFAULT_ROUTE_LOOK);
  });
});

describe('obstacles', () => {
  it('squares over the markers and controls, and along the border', () => {
    const container = document.createElement('div');
    layout(container, 0, 0, 64, 32);
    const map = new FakeMap([], container);
    const pin = document.createElement('div');
    pin.className = 'maplibregl-marker';
    layout(pin, 10, 10, 48, 24); // two squares across
    const hidden = document.createElement('div');
    hidden.className = 'maplibregl-marker';
    hidden.hidden = true;
    const flat = document.createElement('div');
    flat.className = 'maplibregl-ctrl';
    container.append(pin, hidden, flat);
    obstacles(map.asMap(), { edges: false });
    const squares = () => (map.getSource('marker-obstacles')!.data as { features: unknown[] }).features.length;
    expect(squares()).toBe(2);
    obstacles(map.asMap());
    // 5 × 2 along the top and bottom (0..64 every 16), 1 × 2 down the sides
    expect(squares()).toBe(2 + 10 + 2);
    expect(order(map)).toEqual(['marker-obstacles']);
    expect(map.images.size).toBeGreaterThan(0);
  });

  it('refuses an edge of 0 (it would never end); a long thin marker gets at most 32 squares', () => {
    const container = document.createElement('div');
    layout(container, 0, 0, 64, 32);
    const map = new FakeMap([], container);
    expect(() => obstacles(map.asMap(), { edge: 0 })).toThrow(RangeError);
    expect(() => obstacles(map.asMap(), { edge: Number.NaN })).toThrow(RangeError);
    const line = document.createElement('div');
    line.className = 'maplibregl-marker';
    layout(line, 0, 0, 1000, 0.1);
    container.append(line);
    obstacles(map.asMap(), { edges: false });
    expect((map.getSource('marker-obstacles')!.data as { features: unknown[] }).features).toHaveLength(32);
  });

  it('removeRouteLayers takes every layer, source and obstacle image off', () => {
    const map = new FakeMap([{ id: 'background', type: 'background' }]);
    addRouteLayers(map.asMap(), data, DEFAULT_ROUTE_LOOK, { selection: true, alwaysCautions: true });
    addPlaces(map.asMap(), data, DEFAULT_ROUTE_LOOK);
    map.images.add('marker-obstacles-16').add('my-icon');
    obstacles(map.asMap());
    removeRouteLayers(map.asMap());
    expect(map.getStyle().layers.map((l) => l.id)).toEqual(['background']);
    expect([...map.sources.keys()]).toEqual([]);
    expect([...map.images]).toEqual(['my-icon']);
  });
});
