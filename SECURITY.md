# Security

Please report a vulnerability privately, not in a public issue:
[report it on GitHub](https://github.com/Vondry/route-map/security/advisories/new) (Security → Report a vulnerability).
Say which version it is, and add a small route, GPX file or page that shows it if you can.

Fixes go into the latest release.

## What the library promises

- A route's data (a GPX file or GeoJSON from a visitor, titles, places, types, colours) is untrusted: it is put into the
  page as text or as a checked colour, never as markup, and must not run a script, make a request or freeze the page.
- A `render` hook that returns a string has it parsed as HTML. What you put into that string is up to you: build an element,
  or escape the route's data (see [Styling](https://github.com/Vondry/route-map/blob/main/docs/styling.md#your-own-markup)).
- In Node, `fromGpx` uses the XML parser you give it: choose one that does not resolve external entities.

A problem in MapLibre GL JS or in a map style's server belongs to those projects.
