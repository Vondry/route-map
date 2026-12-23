---
'@tomvondracek/route-map': patch
---

Another route is shown some 600 ms sooner: `show()` waited for the map's labels to fade out and in under the placeholder. They
do not fade while a route waits to be shown. A route is `live` once the labels have made room for its arrows: before, they moved
after the placeholder had gone.
