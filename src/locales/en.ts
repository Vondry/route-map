import { ROUTE_MAP_EN, type RouteMapLocale } from '../i18n.js';
import { MAPLIBRE_EN, type MapLibreLocale } from './maplibre.js';

/** English: MapLibre's controls and the library's texts. */
const en: MapLibreLocale & RouteMapLocale = { ...MAPLIBRE_EN, ...ROUTE_MAP_EN };
export default en;
