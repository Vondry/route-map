---
'@vondry/route-map': patch
---

After `destroy()` a `show()` rejects saying so and leaves the page as it is (it left a second map in the container), and
`attach()` does nothing.
