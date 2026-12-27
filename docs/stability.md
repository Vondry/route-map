# Versions and stability

From 1.0.0 the package follows [semantic versioning](https://semver.org): what is public changes incompatibly only in a new major
version, and the [changelog](../CHANGELOG.md) says how to move.

**Public**

- what `@tomvondracek/route-map` and its paths `/geometry`, `/input`, `/locales/*` and `/styles.css` export, with their types
- options, methods, events and the shape of `RouteData`
- the attributes `data-part`, `data-type`, `data-state` and `data-rm-state`, and the names of the parts
- the `--rm-*` custom properties
- the keys of the texts, and the names `layerIds()` gives

**Not public**, and may change in any version

- how elements are nested, and attributes not named above
- where exactly arrows and labels stand, and the default look to the pixel
- the wording of the language packs
- the exact markup `routeSvg` and `profileSvg` return
- other files in the package

A new optional field, option, event, part or text is a minor version. A pack of your own then falls back to English for a new text;
in TypeScript a pack typed as `RouteMapLocale` asks you for it.

## What it runs on

| | |
|---|---|
| MapLibre GL JS | 5 from 5.24.1, and 6 from 6.4.1: in earlier ones the credit of a map's data [can run a script](https://github.com/advisories/GHSA-jrc7-96c5-q579). Dropping 5 or 6 is a major version |
| Node | 20 and later, for [what runs on a server](server-rendering.md). Node 20 has had no security fixes since April 2026: the next major version will drop it |
| Browsers | tested in the current Chromium, Firefox and WebKit (Safari's engine), with WebGL. The library itself is written for ES2020; MapLibre 6 may ask for newer browsers |
| Modules | ES modules only |

Fixes go into the latest version.
