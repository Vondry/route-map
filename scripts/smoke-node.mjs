/**
 * Run in a project that installed the packed package (CI's `consumer` job, Node 20): what runs outside a browser —
 * the geometry, the texts, a route from coordinates or a GPX file (given as the argument), read with the parsers the docs name — imports and works from every entry point.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DOMParser as Xmldom } from '@xmldom/xmldom';
import { DOMParser as Linkedom } from 'linkedom';
import { arrowCount, createTranslator, fromCoordinates, pointAt, profileSvg, routeSvg, stretchMeter } from '@tomvondracek/route-map';
import { longestClimb } from '@tomvondracek/route-map/geometry';
import { compactRoute, fromGeoJSON, fromGpx } from '@tomvondracek/route-map/input';
import cs from '@tomvondracek/route-map/locales/cs';
import de from '@tomvondracek/route-map/locales/de';
import en from '@tomvondracek/route-map/locales/en';
import pl from '@tomvondracek/route-map/locales/pl';
import sk from '@tomvondracek/route-map/locales/sk';

const data = fromCoordinates([[16, 49, 400], [16.01, 49, 420], [16.02, 49, 470], [16.03, 49, 460]]);
assert.ok(data.length > 2 && data.length < 2.5, `length ${data.length}`);
assert.deepEqual(pointAt(data.line, 0), [16, 49]);
assert.equal(stretchMeter(data)(0, data.length).up, 70);
assert.ok(longestClimb([[0, 0, 400, 0], [0, 0, 460, 1]]));
assert.equal(arrowCount(data, 12), 3);
assert.equal(fromGeoJSON({ type: 'LineString', coordinates: [[16, 49], [16, 49.01]] }).line.length, 2);
assert.equal(createTranslator({ locale: cs, language: 'cs' }).t('RouteMap.Whole'), 'Celá trasa');
assert.equal(createTranslator({ locale: de, language: 'de' }).number(12.5, 1), '12,5');
for (const pack of [cs, de, en, pl, sk]) assert.ok(pack['RouteMap.Whole']);
for (const Parser of [Xmldom, Linkedom]) {
  const { line, notes } = fromGpx(readFileSync(process.argv[2], 'utf8'), { parser: new Parser() });
  assert.deepEqual([line.length, notes.length], [911, 1]);
}
assert.equal(compactRoute(data).line.length, 4);
assert.match(routeSvg(data), /^<svg [^]*<polyline points="0,[^]*<\/svg>$/);
assert.match(profileSvg(data), /^<svg [^]*<polygon points="0,92 [^]*<\/svg>$/);
console.log(`route-map works on Node ${process.version}`);
