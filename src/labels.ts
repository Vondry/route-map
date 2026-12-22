import type { ExpressionSpecification } from 'maplibre-gl';
import { languageTag } from './i18n.js';
import type { MapLibreMap } from './types.js';

export interface LabelRule {
  /** Text fields, first present wins; `{lang}` becomes the language: e.g. ['name:{lang}', 'name:latin', 'name']. */
  labels: readonly string[];
  /** Only labels whose text field mentions this field are changed (place names, not road numbers or house numbers). */
  localiseWhen: string;
}

/** OpenMapTiles-based styles (OpenFreeMap, MapTiler, …): names in the language, else in Latin script, else local. */
export const DEFAULT_LABEL_RULE: Readonly<LabelRule> = Object.freeze({ labels: ['name:{lang}', 'name:latin', 'name'], localiseWhen: 'name:latin' });

/** The language of the page: <html lang>'s primary subtag, else English. */
export const pageLanguage = (): string => languageTag(document.documentElement.lang).split('-')[0]!.toLowerCase();

/**
 * Shows the map's labels in a language: every symbol layer whose text field mentions `localiseWhen` gets the field
 * order of `labels`. Call it at 'style.load' (a style change brings the style's own fields back).
 */
export function localiseLabels(map: MapLibreMap, language: string = pageLanguage(), rule: LabelRule = DEFAULT_LABEL_RULE): void {
  const expression = ['coalesce', ...rule.labels.map((field) => ['get', field.replace('{lang}', language)])] as ExpressionSpecification;
  for (const layer of map.getStyle().layers) {
    const field = layer.type === 'symbol' ? layer.layout?.['text-field'] : undefined;
    if (field && JSON.stringify(field).includes(rule.localiseWhen)) {
      map.setLayoutProperty(layer.id, 'text-field', expression);
    }
  }
}

/**
 * The map data's credit folded behind MapLibre's ⓘ from the start (it opens on the first render otherwise, covering
 * the map on a phone): ⓘ opens it, ⓘ again or dragging the map folds it. Call right after creating the map with
 * `attributionControl: { compact: true }`.
 */
export function foldCredit(map: MapLibreMap): void {
  const credit = map.getContainer().querySelector('.maplibregl-ctrl-attrib');
  if (!credit) return;
  credit.classList.add('maplibregl-compact');
  credit.classList.remove('maplibregl-compact-show');
  credit.removeAttribute('open');
}
