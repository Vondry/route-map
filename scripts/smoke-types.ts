/** Type-checked in a project that installed the packed package (CI's `consumer` job): its types stand on their own. */
import type { GeoJSONSource, Map } from 'maplibre-gl';
import { createRouteMap, fromCoordinates, routeSources } from '@tomvondracek/route-map';

const { route, cautions } = routeSources(fromCoordinates([[16, 49], [16.1, 49]]));
// @ts-expect-error the type of a line, not any
export const wrong: number = route.geometry.type;

export function draw(map: Map): void {
  map.addSource('route', { type: 'geojson', data: route });
  (map.getSource('route') as GeoJSONSource).setData(cautions);
  createRouteMap(document.body, { lib: () => import('maplibre-gl') });
}
