// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { addTrackMarkers } from '../../src/markers.js';
import { DEFAULT_ROUTE_LOOK } from '../../src/look.js';
import type { RouteData } from '../../src/types.js';
import { FakeBounds, FakeMap, FakeMarker, fakeLib, layout } from './fake-map.js';

// 0.1° of longitude = 100 px of the fake map (FakeMap.project); 30 km along the line
const data: Pick<RouteData, 'line' | 'length' | 'bbox' | 'color'> = {
  line: [[16.05, 49.2, 400, 0], [16.15, 49.2, 410, 10], [16.25, 49.2, 420, 20], [16.35, 49.2, 430, 30]],
  length: 30,
  bbox: [16.05, 49.2, 16.35, 49.2],
  color: '#b51108',
};

function setup(width = 400, height = 600) {
  const container = document.createElement('div');
  layout(container, 0, 0, width, height);
  document.body.append(container);
  return new FakeMap([], container);
}

const parts = (map: FakeMap, part: string) => [...map.container.querySelectorAll<HTMLElement>(`[data-part="${part}"]`)];

describe('km labels', () => {
  it('every 10 km by default, every other one with every: 2, own text, parts and classes', () => {
    const map = setup();
    addTrackMarkers(map.asMap(), data, fakeLib, { look: DEFAULT_ROUTE_LOOK, classes: { 'km-label': 'km bold' } });
    expect(parts(map, 'km-label').map((el) => el.textContent)).toEqual(['10 km', '20 km']);
    expect(parts(map, 'km-label')[0]!.className).toContain('km bold');
    const other = setup();
    addTrackMarkers(other.asMap(), data, fakeLib, { look: DEFAULT_ROUTE_LOOK, every: 2, kmStep: 5, kmText: (k) => `${k} km!` });
    expect(parts(other, 'km-label').map((el) => el.textContent)).toEqual(['10 km!', '20 km!']);
  });

  it('at most 100 of them, however long the route: the step grows; a step of 0 is the default', () => {
    const labels = (length: number, options: { kmStep?: number; every?: number } = {}) => {
      const map = setup();
      const track = addTrackMarkers(map.asMap(), { ...data, length }, fakeLib, { look: DEFAULT_ROUTE_LOOK, ...options });
      const texts = parts(map, 'km-label').map((el) => Number.parseInt(el.textContent!, 10));
      track.remove();
      return texts;
    };
    expect(labels(995).slice(0, 2)).toEqual([10, 20]);
    expect(labels(995)).toHaveLength(99);
    expect(labels(1500).slice(0, 2)).toEqual([20, 40]);
    expect(labels(600, { kmStep: 5 })[0]).toBe(10);
    for (const length of [1001, 40_030, 200_151, 20_015_114]) {
      expect(labels(length).length, `${length} km`).toBeLessThanOrEqual(100);
      expect(labels(length).length, `${length} km`).toBeGreaterThanOrEqual(20);
    }
    expect(labels(Number.POSITIVE_INFINITY)).toEqual([]); // 1e999 in a JSON
    expect(labels(30, { every: 0 })).toEqual([10, 20]);
    expect(labels(30, { kmStep: -5 })).toEqual([10, 20]);
  });

  it('a render hook draws the label', () => {
    const map = setup();
    addTrackMarkers(map.asMap(), data, fakeLib, { look: DEFAULT_ROUTE_LOOK, render: { kmLabel: (k, text) => `<b class="mine">${text} (${k})</b>` } });
    expect(parts(map, 'km-label')[0]!.outerHTML).toContain('10 km (10)');
    expect(parts(map, 'km-label')[0]!.tagName).toBe('B');
  });

  it('moves aside from a pin, and is left out when no side is free', () => {
    const map = setup();
    // the 10 km point is at x 150, y 300: a pin right of it
    const pin = new FakeMarker().addTo(map);
    layout(pin.element, 155, 290, 40, 20);
    const track = addTrackMarkers(map.asMap(), data, fakeLib, { look: DEFAULT_ROUTE_LOOK });
    const [ten] = parts(map, 'km-label');
    layout(ten!, 0, 0, 30, 16);
    map.fire('idle');
    const label = [...map.container.querySelectorAll('.maplibregl-marker')].indexOf(ten!);
    expect(label).toBeGreaterThan(0);
    expect(ten!.hidden).toBe(false);
    // a pin all around it: no side free
    layout(pin.element, 100, 250, 120, 100);
    map.fire('moveend');
    map.fire('idle');
    expect(ten!.hidden).toBe(true);
    track.remove();
  });
});

describe('arrows', () => {
  it('placed at idle, at least the minimum, turned along the road, staggered; removed with their listeners', () => {
    const map = setup();
    const before = map.listenerCount();
    let draws = 0;
    const track = addTrackMarkers(map.asMap(), data, fakeLib, { look: DEFAULT_ROUTE_LOOK, onDraw: () => { draws += 1; } });
    expect(track.settled()).toBe(false);
    map.fire('idle');
    expect(draws).toBe(1);
    expect(track.settled()).toBe(true);
    const arrows = parts(map, 'arrow');
    expect(arrows.length).toBeGreaterThanOrEqual(3);
    expect(track.arrows()).toHaveLength(arrows.length);
    const icon = arrows[0]!.firstElementChild as SVGElement;
    expect(icon.getAttribute('data-part')).toBe('arrow-icon');
    expect(icon.style.transform).toBe('rotate(90deg)');
    expect(arrows[1]!.style.getPropertyValue('--rm-arrow-delay')).toBe('50ms');
    // nothing moved: no new placing
    map.fire('idle');
    expect(draws).toBe(1);
    map.fire('resize');
    map.fire('idle');
    expect(draws).toBe(2);
    expect(map.calls.filter(([name]) => name === 'triggerRepaint').length).toBeGreaterThanOrEqual(2);
    track.remove();
    expect(parts(map, 'arrow')).toHaveLength(0);
    expect(map.listenerCount()).toBe(before);
  });

  it('none where the map edge would cut it, none in view: none at all', () => {
    const map = setup(60, 60);
    addTrackMarkers(map.asMap(), data, fakeLib, { look: DEFAULT_ROUTE_LOOK });
    map.fire('idle');
    expect(parts(map, 'arrow')).toHaveLength(0);
  });

  it('a map label under every place: the arrows still stand (the label yields), a marker with data-yields gives way', () => {
    const map = setup();
    map.styleLayers.push({ id: 'place', type: 'symbol' }, { id: 'marker-obstacles', type: 'symbol' });
    map.rendered = [{ id: 'a label' }];
    const sight = new FakeMarker().addTo(map);
    sight.element.dataset.yields = '';
    layout(sight.element, 0, 0, 400, 600);
    addTrackMarkers(map.asMap(), data, fakeLib, { look: DEFAULT_ROUTE_LOOK, render: { arrow: (color) => `<i style="color:${color}">↑</i>` } });
    map.fire('idle');
    const arrows = parts(map, 'arrow');
    expect(arrows.length).toBeGreaterThanOrEqual(3);
    expect(arrows[0]!.firstElementChild!.tagName).toBe('I');
    expect(sight.element.hidden).toBe(true);
    map.fire('moveend');
    map.fire('idle');
    expect(sight.element.hidden).toBe(true); // shown again for the placing, then hidden again
  });

  it('remove() brings back the markers that gave way', () => {
    const map = setup();
    const sight = new FakeMarker().addTo(map);
    sight.element.dataset.yields = '';
    layout(sight.element, 0, 0, 400, 600);
    map.rendered = [{ id: 'a label' }];
    map.styleLayers.push({ id: 'place', type: 'symbol' });
    const track = addTrackMarkers(map.asMap(), data, fakeLib, { look: DEFAULT_ROUTE_LOOK });
    map.fire('idle');
    expect(sight.element.hidden).toBe(true);
    track.remove();
    expect(sight.element.hidden).toBe(false);
  });

  it('a route past the 180° meridian has its arrows on whichever side of it the map is', () => {
    const past = { ...data, line: data.line.map(([lng, ...rest]) => [lng + 164, ...rest]) as RouteData['line'], bbox: [180.05, 49.2, 180.35, 49.2] as RouteData['bbox'] };
    for (const world of [0, -360]) {
      const map = setup();
      map.center = { lng: 180.2 + world, lat: 49.2 };
      map.bounds = new FakeBounds([180 + world, 49], [180.4 + world, 49.5]);
      map.project = (point) => { const [lng, lat] = Array.isArray(point) ? point : [point.lng, point.lat]; return { x: (lng - 180 - world) * 1000, y: (49.5 - lat) * 1000 }; };
      const track = addTrackMarkers(map.asMap(), past, fakeLib, { look: DEFAULT_ROUTE_LOOK, kmLabels: false });
      map.fire('idle');
      expect(track.arrows().length, `world ${world}`).toBeGreaterThanOrEqual(3);
      track.remove();
    }
  });

  it('arrows that leave the view go, new ones come in', () => {
    const map = setup();
    const track = addTrackMarkers(map.asMap(), data, fakeLib, { look: DEFAULT_ROUTE_LOOK });
    map.fire('idle');
    const all = track.arrows();
    map.bounds.sw = [16.2, 0];
    map.fire('moveend');
    map.fire('idle');
    expect(track.arrows().length).toBeLessThan(all.length);
    expect(track.arrows().every((k) => k > 10)).toBe(true);
  });
});
