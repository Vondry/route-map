// in Node, without a DOM: as a server runs it
import { describe, expect, it } from 'vitest';
import { fromCoordinates } from '../../src/input.js';
import { profileSvg, routeSvg } from '../../src/svg.js';
import type { RouteData } from '../../src/types.js';
import { route, ROUTES } from './fixtures.js';

const pointsOf = (svg: string) => [...svg.matchAll(/ points="([^"]*)"/g)].map((m) => m[1]!.split(' ').map((p) => p.split(',').map(Number) as [number, number]));
const near = (a: [number, number], b: [number, number]) => Math.hypot(a[0] - b[0], a[1] - b[1]);

describe('routeSvg', () => {
  it.each(ROUTES)('%s: a small picture of the whole line, in the frame of its bbox', (name) => {
    const data = route(name);
    const svg = routeSvg(data);
    const [, w, h] = svg.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/)!.map(Number);
    expect(Math.max(w!, h!)).toBe(1000);
    const [casing, line] = pointsOf(svg);
    expect(line).toEqual(casing);
    expect(line!.length).toBeGreaterThan(50);
    expect(Math.min(...line!.map((p) => p[0]))).toBeCloseTo(0, 0);
    expect(Math.max(...line!.map((p) => p[1]))).toBeCloseTo(h!, 0);
    expect(svg.length).toBeLessThan(25_000);
  });

  it('the look and colour of the map; a name for screen readers, or hidden from them', () => {
    const data = { ...route('route-50'), color: 'var(--brand)' };
    const svg = routeSvg(data, { look: { lineWidth: 7, casing: { color: '#eee' } }, label: 'Pyšel & "back"' });
    expect(svg).toContain('stroke="var(--brand)" stroke-width="7"');
    expect(svg).toContain('stroke="#eee" stroke-width="9" stroke-opacity="0.95"');
    expect(svg).toContain('role="img" aria-label="Pyšel &#38; &#34;back&#34;"');
    expect(svg).not.toContain('aria-hidden');
    expect(routeSvg(data)).toContain('aria-hidden="true"');
    expect(svg).not.toMatch(/ style=|<style|<script/); // a strict Content-Security-Policy
  });

  it('data from a visitor stays data', () => {
    const evil = '"><script>alert(1)</script>';
    const data = { ...route('route-50'), color: `rgb(${'" onload="x'})` };
    data.line = [[evil, evil, null, 0], ...data.line.slice(0, 5)] as never;
    for (const svg of [routeSvg(data), profileSvg(data), routeSvg({ ...data, bbox: [evil, evil, evil, evil] as never }), profileSvg({ ...data, profile: [[evil, evil], [1, 2]] as never })]) {
      expect(svg).not.toMatch(/<script| onload="/);
    }
    expect(routeSvg({ ...data, color: 'url(https://outside.test/x)' })).not.toContain('outside.test');
  });

  it('a hostile line of 100,000 points is thinned before the slow part; the poles have an end', () => {
    const zigzag = Array.from({ length: 100_000 }, (_, i) => [16 + i / 1e5, 49 + (i % 2) * (i / 1e5)]);
    const start = performance.now();
    expect(pointsOf(routeSvg(fromCoordinates(zigzag)))[0]!.length).toBeLessThanOrEqual(5001);
    expect(performance.now() - start).toBeLessThan(3000);
    expect(routeSvg(fromCoordinates([[0, -90], [10, 90]]))).not.toMatch(/NaN|Infinity/);
    expect(routeSvg(fromCoordinates([[16, 49], [16, 49]]))).not.toMatch(/NaN|Infinity/); // both in one place
  });
});

describe('profileSvg', () => {
  it('keeps the highest and lowest point, from side to side', () => {
    const data = route('route-100');
    const svg = profileSvg(data, { height: 200 });
    expect(svg).toContain('viewBox="0 0 1000 200" preserveAspectRatio="none" height="200"');
    const [area, line] = pointsOf(svg);
    expect(area!.slice(1, -1)).toEqual(line);
    expect([line![0]![0], line!.at(-1)![0]]).toEqual([0, 1000]);
    const top = data.profile.reduce((a, b) => (b[1] > a[1] ? b : a));
    expect(Math.min(...line!.map((p) => near(p, [(top[0] / data.length) * 1000, Math.min(...line!.map((q) => q[1]))])))).toBeLessThan(2);
  });

  it('nothing for a route without heights or a length', () => {
    const none = fromCoordinates([[16, 49], [16.1, 49]]);
    expect(profileSvg(none)).toBe('');
    expect(profileSvg({ ...(route('route-50') as RouteData), length: 0 })).toBe('');
  });
});
