---
'@tomvondracek/route-map': patch
---

Security: `cssColor()` let markup and CSS through inside a colour function (`rgb(…)`) where no canvas checks the colour, as in Node. A server that puts
a visitor's colour into its page with it, in a `<style>` or an attribute, should update. `routeSvg()` and `profileSvg()` escape it and were not affected.
