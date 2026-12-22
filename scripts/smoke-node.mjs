/**
 * Run in a project that installed the packed package (CI's `consumer` job, Node 20): what runs outside a browser —
 * the geometry, the texts, a route from coordinates — imports and works from every entry point.
 */
import assert from 'node:assert/strict';
import { arrowCount, createTranslator, fromCoordinates, pointAt, profileSvg, routeSvg, stretchMeter } from '@tomvondracek/route-map';
import { longestClimb } from '@tomvondracek/route-map/geometry';
import { fromGeoJSON } from '@tomvondracek/route-map/input';
import cs from '@tomvondracek/route-map/locales/cs';
import de from '@tomvondracek/route-map/locales/de';

const data = fromCoordinates([[16, 49, 400], [16.01, 49, 420], [16.02, 49, 470], [16.03, 49, 460]]);
assert.ok(data.length > 2 && data.length < 2.5, `length ${data.length}`);
assert.deepEqual(pointAt(data.line, 0), [16, 49]);
assert.equal(stretchMeter(data)(0, data.length).up, 70);
assert.ok(longestClimb([[0, 0, 400, 0], [0, 0, 460, 1]]));
assert.equal(arrowCount(data, 12), 3);
assert.equal(fromGeoJSON({ type: 'LineString', coordinates: [[16, 49], [16, 49.01]] }).line.length, 2);
assert.equal(createTranslator({ locale: cs, language: 'cs' }).t('RouteMap.Whole'), 'Celá trasa');
assert.equal(createTranslator({ locale: de, language: 'de' }).number(12.5, 1), '12,5');
assert.match(routeSvg(data), /^<svg [^]*<polyline points="0,[^]*<\/svg>$/);
assert.match(profileSvg(data), /^<svg [^]*<polygon points="0,92 [^]*<\/svg>$/);
console.log(`route-map works on Node ${process.version}`);
