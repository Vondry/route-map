# Languages

```ts
import cs from '@tomvondracek/route-map/locales/cs';

createRouteMap(element, { lib: maplibregl, locale: cs, language: 'cs' });
```

Packs: `cs`, `de`, `en`, `pl`, `sk`. Each translates the library and MapLibre's own controls and hints together.

`language` decides numbers (`12,5 km`), plurals and the map's labels. Without it the page's `<html lang>` is used, else English.
Give both: a pack alone does not change the language.

## Changing a text

`locale` is a flat object in the format of MapLibre's `locale` option. Spread a pack and change what you need; what is missing
falls back to English:

```ts
const locale = { ...cs, 'RouteMap.Note.food': 'Bufet', 'ElevationProfile.Clear': 'Zpět na celou trasu' };
```

The keys and English texts are in `ROUTE_MAP_EN`, and MapLibre's (`NavigationControl.ZoomIn`, …) in its own documentation.
A note type of your own is named by `RouteMap.Note.<type>`.

## Templates

`{name}` is a parameter. A plural picks its form by the language:

```
{km} km
{count, plural, one {# map} few {# maps} other {# maps}}
```

`#` is the number, and `=0 {…}` matches an exact one. `formatMessage` and `createTranslator` are exported, if you want them for
texts of your own.

## With another i18n library

`format` gets each key first. Return `undefined` to leave a key to the dictionary:

```ts
createRouteMap(element, {
  lib: maplibregl,
  language: i18next.language,
  format: (key, params) => (i18next.exists(key) ? i18next.t(key, params) : undefined),
});
```

The keys have dots in them: in i18next set `keySeparator: false`. MapLibre's own controls do not go through `format`; put their
texts in `locale`.

## The map's labels

Place names are shown in `language`, else in Latin script, else as they are there. That suits styles built on OpenMapTiles
(OpenFreeMap, MapTiler). For another schema say which fields to use, or keep the style's own labels:

```ts
createRouteMap(element, { lib: maplibregl, labels: { labels: ['name_{lang}', 'name'], localiseWhen: 'name' } });
createRouteMap(element, { lib: maplibregl, labels: false });
```

The rule used without this option is `DEFAULT_LABEL_RULE`.

## A pack for another language

Type it as `MapLibreLocale & RouteMapLocale`, and TypeScript tells you which texts are missing. A pull request with it is welcome:
see [CONTRIBUTING.md](../CONTRIBUTING.md).
