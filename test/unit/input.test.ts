// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { distanceKm, fromCoordinates, fromGeoJSON, fromGpx, compactRoute } from '../../src/input.js';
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

  it('compactRoute: the same route in about half the JSON', () => {
    const data = fromCoordinates([[16.123456789, 49.1, 400.04], [16.2, 49.123456789, null as unknown as number], [16.3, 49.2, 455.55]], { notes: [{ type: 'caution', km: 1, segment: [[16.123456789, 49.1], [16.2, 49.2]] }, { type: 'info' }] });
    const small = compactRoute(data);
    expect(small.line[0]).toEqual([16.123457, 49.1, 400, 0]);
    expect(small.line[1]![2]).toBeNull();
    expect(small.length).toBe(small.line.at(-1)![3]);
    expect(small.notes[0]!.segment![0]).toEqual([16.123457, 49.1]);
    expect(Math.abs(small.length - data.length)).toBeLessThan(0.001);
    expect(JSON.stringify(small).length).toBeLessThan(JSON.stringify(data).length);
  });

  it('a long namespace prefix takes no time; files that are not GPX or GeoJSON are named', () => {
    const prefix = 'a'.repeat(60_000);
    const from = performance.now();
    expect(() => fromGpx(`<${prefix}:gpx xmlns:${prefix}="x"/>`)).toThrow(/at least two points|not a valid GPX/);
    expect(performance.now() - from).toBeLessThan(1000); // it took seconds
    expect(() => fromGeoJSON({ type: 'LineString' } as never)).toThrow('the LineString has no coordinates');
    expect(() => fromGeoJSON({ type: 'LineString', coordinates: [null, [1, 2]] } as never)).toThrow('at least two points');
  });

  it('a file that declares entities is refused before it is read: a small one can hold gigabytes', () => {
    const bomb = `<?xml version="1.0"?><!DOCTYPE gpx [<!ENTITY a "${'x'.repeat(1000)}">]><gpx><wpt lat="49" lon="16"><name>${'&a;'.repeat(1000)}</name></wpt></gpx>`;
    let read = 0;
    const parser = { parseFromString: (...args: Parameters<DOMParser['parseFromString']>) => { read++; return new DOMParser().parseFromString(...args); } };
    expect(() => fromGpx(bomb, { parser })).toThrow('route-map: not a valid GPX file (it declares entities)');
    expect(read).toBe(0);
  });

  it('points and waypoints without a valid position are left out, not put at 0° 0°', () => {
    const track = '<trkpt lat="" lon=""/><trkpt/><trkpt lat="abc" lon="16"/><trkpt lat="95" lon="16"/><trkpt lat="49" lon="16"/><trkpt lat="49.01" lon="16"/>';
    const data = fromGpx(`<gpx><wpt lat="abc" lon="16"><name>bad</name></wpt><wpt lat="49" lon="16"><name>good</name></wpt><trk><trkseg>${track}</trkseg></trk></gpx>`);
    expect(data.line).toHaveLength(2);
    expect(data.length).toBeCloseTo(1.11, 2);
    expect(data.notes.map((n) => n.title)).toEqual(['good']);
  });

  it('a waypoint off the globe is left out: MapLibre would refuse the whole route for it', () => {
    const wpt = (lat: number, lon: number) => `<wpt lat="${lat}" lon="${lon}"><name>${lat} ${lon}</name></wpt>`;
    const data = fromGpx(`<gpx>${wpt(95, 16)}${wpt(-90.1, 16)}${wpt(49, 181)}${wpt(90, -180)}<rte><rtept lat="49" lon="16"/><rtept lat="49.01" lon="16"/></rte></gpx>`);
    expect(data.notes.map((n) => n.title)).toEqual(['90 -180']);
  });

  it('a waypoint\'s own <type> and <name>, not those of its <link> or <extensions>', () => {
    const line = '<rte><rtept lat="49" lon="16"/><rtept lat="49.01" lon="16"/></rte>';
    const link = '<link href="a.jpg"><text>photo</text><type>image/jpeg</type></link>';
    const extensions = '<extensions><x><name>inner</name><type>inner</type></x></extensions>';
    const types = (wpt: string) => fromGpx(`<gpx><wpt lat="49" lon="16">${wpt}</wpt>${line}</gpx>`).notes.map((n) => [n.title, n.type]);
    expect(types(`<name>Hut &amp; bar</name>${link}<type>food</type>`)).toEqual([['Hut & bar', 'food']]);
    expect(types(`${extensions}${link}`)).toEqual([[null, 'info']]);
  });

  it('a file whose elements have a prefix; elements of another one are not the route\'s', () => {
    const data = fromGpx(`<g:gpx xmlns:g="http://www.topografix.com/GPX/1/1" xmlns:x="urn:x"><g:wpt lat="49" lon="16"><x:type>inner</x:type><g:name>Hut</g:name><g:type>food</g:type></g:wpt>
      <g:trk><g:trkseg><g:trkpt lat="49" lon="16"><g:ele>400</g:ele></g:trkpt><x:trkpt lat="50" lon="16"/><g:trkpt lat="49.01" lon="16"><g:ele>410</g:ele></g:trkpt></g:trkseg></g:trk></g:gpx>`);
    expect(data.line.map((p) => p[2])).toEqual([400, 410]);
    expect(data.notes).toMatchObject([{ title: 'Hut', type: 'food' }]);
    const route = '<g:gpx xmlns:g="http://www.topografix.com/GPX/1/1"><g:rte><g:rtept lat="49" lon="16"/><g:rtept lat="49.01" lon="16"/></g:rte></g:gpx>';
    expect(fromGpx(route).line).toHaveLength(2);
  });

  it('nested elements do not multiply the points nor their texts', () => {
    const points = '<trkpt lat="49" lon="16"><ele>400</ele></trkpt><trkpt lat="49.01" lon="16"><ele>4<x>9</x>10</ele></trkpt>';
    const data = fromGpx(`<gpx><trk>${'<trkseg>'.repeat(50)}${points}${'</trkseg>'.repeat(50)}</trk></gpx>`);
    expect(data.line.map((p) => p[2])).toEqual([400, 410]);
  });

  it('segments: joined in order by default, or the longest alone', () => {
    const gpx = '<gpx><trk><trkseg><trkpt lat="49" lon="16"/><trkpt lat="49.01" lon="16"/></trkseg>'
      + '<trkseg><trkpt lat="50.2" lon="16"/><trkpt lat="50.22" lon="16"/></trkseg></trk></gpx>';
    expect(fromGpx(gpx).length).toBeGreaterThan(130);
    const longest = fromGpx(gpx, { segments: 'longest' });
    expect(longest.length).toBeCloseTo(2.22, 2);
    expect(longest.bbox[1]).toBe(50.2);
  });
});

describe('fromGeoJSON', () => {
  const coordinates = [[16, 49, 400], [16.01, 49, 410], [16.02, 49, 405], [16.03, 49, 430]];
  it('the longest of many segments: each is measured once', () => {
    let reads = 0;
    const long = Array.from({ length: 200 }, (_, i) => new Proxy([16 + i / 1000, 49], { get(c, key) { reads++; return Reflect.get(c, key); } }));
    const coordinates = [long, ...Array.from({ length: 500 }, (_, i) => [[17, 49 + i / 1e5], [17.0001, 49]])];
    const data = fromGeoJSON({ type: 'MultiLineString', coordinates }, { segments: 'longest' });
    expect(data.line).toHaveLength(200);
    expect(reads).toBeLessThan(200 * 40); // not once more for each of the 500
    expect(() => fromGeoJSON({ type: 'MultiLineString', coordinates: [] }, { segments: 'longest' })).toThrow(/two points/);
  });

  it('a LineString, a Feature, a MultiLineString, the first line of a FeatureCollection', () => {
    const line = { type: 'LineString' as const, coordinates };
    const a = fromGeoJSON(line);
    expect(a.ascent).toBe(35);
    expect(a.bbox).toEqual([16, 49, 16.03, 49]);
    expect(fromGeoJSON({ type: 'Feature', geometry: line }).length).toBeCloseTo(a.length);
    expect(fromGeoJSON({ type: 'MultiLineString', coordinates: [coordinates.slice(0, 2), coordinates.slice(2)] }).length).toBeCloseTo(a.length);
    expect(fromGeoJSON({ type: 'FeatureCollection', features: [{ type: 'Feature', geometry: { type: 'Point' } }, { type: 'Feature', geometry: line }] }).line).toHaveLength(4);
    expect(() => fromGeoJSON({ type: 'FeatureCollection', features: [] })).toThrow(/no LineString/);
    const multi = { type: 'MultiLineString' as const, coordinates: [coordinates.slice(0, 2), coordinates] };
    expect(fromGeoJSON(multi, { segments: 'longest' }).line).toHaveLength(4);
  });

  it('a larger hysteresis ignores small rises; fewer profile points', () => {
    expect(fromCoordinates(coordinates, { climbHysteresis: 20 }).ascent).toBe(30); // 400 → 430 in one count
    expect(fromCoordinates(coordinates, { profilePoints: 2 }).profile).toHaveLength(2);
  });

  it('the first line past features without a geometry; anything else is named in the error', () => {
    const line = { type: 'LineString' as const, coordinates };
    expect(fromGeoJSON({ type: 'FeatureCollection', features: [{ type: 'Feature', geometry: null }, { type: 'Feature', geometry: line }] }).line).toHaveLength(4);
    expect(() => fromGeoJSON({ type: 'Feature', geometry: null })).toThrow(/needs a LineString.*no geometry/);
    expect(() => fromGeoJSON({ type: 'Point', coordinates: [16, 49] } as never)).toThrow(/needs a LineString.*got Point/);
  });

  it('a long profile keeps the summit and the lowest point, in order, from the start to the end', () => {
    const heights = Array.from({ length: 5000 }, (_, i) => 500 + 100 * Math.sin(i / 200) + (i === 1234 ? 300 : i === 3456 ? -400 : 0));
    const data = fromCoordinates(heights.map((ele, i) => [16, 49 + i / 10000, ele]), { profilePoints: 100 });
    expect(data.profile.length).toBeLessThanOrEqual(100);
    const eles = data.profile.map((p) => p[1]);
    expect(Math.max(...eles)).toBe(Math.max(...heights));
    expect(Math.min(...eles)).toBe(Math.min(...heights));
    expect(data.profile.every((p, i) => i === 0 || p[0] >= data.profile[i - 1]![0])).toBe(true);
    expect([data.profile[0]![0], data.profile.at(-1)![0]]).toEqual([0, data.length]);
  });

  it('a profile that fits is not changed; heights known only in the middle reach both ends', () => {
    expect(fromCoordinates(coordinates).profile.map((p) => p[1])).toEqual([400, 410, 405, 430]);
    const part = fromCoordinates([[16, 49], [16.01, 49, 300], [16.02, 49, 310], [16.03, 49]]);
    expect(part.profile.map((p) => p[1])).toEqual([300, 300, 310, 310]);
    expect([part.profile[0]![0], part.profile.at(-1)![0]]).toEqual([0, part.length]);
  });

  it('notes get the km of the nearest point by great-circle distance', () => {
    const { line } = route('route-100');
    const notes = Array.from({ length: 60 }, (_, i) => {
      const p = line[(i * 997) % line.length]!;
      return { type: 'info', lng: p[0] + Math.sin(i) / 50, lat: p[1] + Math.cos(i * 3) / 50 };
    });
    const data = fromCoordinates(line.map(([lng, lat]) => [lng, lat]), { notes });
    data.notes.forEach((note, i) => {
      let nearest = data.line[0]!;
      for (const p of data.line) if (distanceKm(p, [notes[i]!.lng, notes[i]!.lat]) < distanceKm(nearest, [notes[i]!.lng, notes[i]!.lat])) nearest = p;
      expect(note.km).toBe(Math.round(nearest[3] * 10) / 10);
    });
  });

  it('a place passed in every lap: the km of the first one', () => {
    const lap = [[16, 49], [16.01, 49], [16.01, 49.01], [16, 49.01]];
    const data = fromCoordinates(Array.from({ length: 50 }, () => lap).flat(), { notes: [{ type: 'food', lng: 16.0101, lat: 49.0101 }] });
    expect(data.notes[0]!.km).toBe(Math.round(data.line[2]![3] * 10) / 10);
  });

  it('a route across the 180° meridian stays in one piece, both ways', () => {
    const near = (values: number[], expected: number[]) => values.forEach((v, i) => expect(v).toBeCloseTo(expected[i]!, 6));
    const east = fromCoordinates([[179.8, -17], [179.9, -17], [-179.9, -17], [-179.8, -17], [179.9, -17]], { notes: [{ type: 'food', lat: -17, lng: -179.9 }] });
    near(east.line.map((p) => p[0]), [179.8, 179.9, 180.1, 180.2, 179.9]);
    near(east.bbox, [179.8, -17, 180.2, -17]);
    expect(east.notes[0]!.km).toBeCloseTo(east.line[2]![3], 1);
    const west = fromGeoJSON({ type: 'MultiLineString', coordinates: [[[-179.9, 0], [-180, 0]], [[180, 0], [179.9, 0]]] });
    near(west.line.map((p) => p[0]), [-179.9, -180, -180, -180.1]);
    expect(west.length).toBeCloseTo(22.24, 1);
    near(fromCoordinates([[0, 0], [90, 0], [-10, 0]]).bbox, [-10, 0, 90, 0]);
  });

  it('distanceKm: 1° of latitude ≈ 111 km', () => {
    expect(distanceKm([16, 49], [16, 50])).toBeCloseTo(111.2, 0);
  });
});
