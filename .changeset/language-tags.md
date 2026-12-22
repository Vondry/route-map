---
'@vondry/route-map': patch
---

A page with `<html lang="cs_CZ">` (or `language: 'cs_CZ'`) no longer stops the map: the tag is read as `cs-CZ`, one
`Intl` does not know as its language alone, else as English.
