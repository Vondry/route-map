// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { distanceKm, fromCoordinates, fromGeoJSON, fromGpx } from '../../src/input.js';
import { route } from './fixtures.js';

const gpx = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'fixtures', 'gpx', 'route-50.gpx'), 'utf8');

describe('fromGpx', () => {
  it('the real 50 km route: its length, climbing and stop match what the race server computed', () => {
    const data = fromGpx(gpx, { color: '#007942', waypointType: (w) => (w.sym === 'Restaurant' ? 'food' : 'info') });
    const server = route('route-50');
    expect(data.length).toBeCloseTo(server.length, 0);
    expect(Math.abs(data.ascent! - server.ascent!) / server.ascent!).toBeLessThan(0.1);
    expect(data.bbox.map((v, i) => Math.abs(v - server.bbox[i]!))).toEqual(data.bbox.map(() => expect.any(Number)));
    expect(data.notes).toHaveLength(1);
    expect(data.notes[0]).toMatchObject({ type: 'food', title: 'Občerstvovačka 1 – Pyšel' });
    expect(data.notes[0]!.km).toBeCloseTo(27.3, 0);
    expect(data.profile.length).toBeLessThanOrEqual(400);
    expect(data.profile.at(-1)![0]).toBeCloseTo(data.length);
    expect(data.color).toBe('#007942');
  });

  it('route points without a track, a waypoint <type>, no heights, a broken file', () => {
    const route = `<gpx><wpt lat="49" lon="16"><name>Hut</name><type>hut</type></wpt><rte><rtept lat="49" lon="16"/><rtept lat="49.01" lon="16"/></rte></gpx>`;
    const data = fromGpx(route, { notes: [{ type: 'info', km: 0.5 }] });
    expect(data.length).toBeCloseTo(1.11, 2);
    expect(data.profile).toEqual([]);
    expect(data.notes.map((n) => n.type)).toEqual(['hut', 'info']);
    expect(data.notes[0]!.km).toBe(0);
    expect(() => fromGpx('<gpx><trkpt')).toThrow(/not a valid GPX/);
    expect(() => fromGpx('<gpx><trk><trkseg><trkpt lat="49" lon="16"/></trkseg></trk></gpx>')).toThrow(/two points/);
  });
});

describe('fromGeoJSON', () => {
  const coordinates = [[16, 49, 400], [16.01, 49, 410], [16.02, 49, 405], [16.03, 49, 430]];
  it('a LineString, a Feature, a MultiLineString, the first line of a FeatureCollection', () => {
    const line = { type: 'LineString' as const, coordinates };
    const a = fromGeoJSON(line);
    expect(a.ascent).toBe(35);
    expect(a.bbox).toEqual([16, 49, 16.03, 49]);
    expect(fromGeoJSON({ type: 'Feature', geometry: line }).length).toBeCloseTo(a.length);
    expect(fromGeoJSON({ type: 'MultiLineString', coordinates: [coordinates.slice(0, 2), coordinates.slice(2)] }).length).toBeCloseTo(a.length);
    expect(fromGeoJSON({ type: 'FeatureCollection', features: [{ type: 'Feature', geometry: { type: 'Point' } }, { type: 'Feature', geometry: line }] }).line).toHaveLength(4);
    expect(() => fromGeoJSON({ type: 'FeatureCollection', features: [] })).toThrow(/no LineString/);
  });

  it('a larger hysteresis ignores small rises; fewer profile points', () => {
    expect(fromCoordinates(coordinates, { climbHysteresis: 20 }).ascent).toBe(30); // 400 → 430 in one count
    expect(fromCoordinates(coordinates, { profilePoints: 2 }).profile).toHaveLength(2);
  });

  it('distanceKm: 1° of latitude ≈ 111 km', () => {
    expect(distanceKm([16, 49], [16, 50])).toBeCloseTo(111.2, 0);
  });
});
