# SceneWindow

A small window with its own little scene on the water. The object says what the window does. Also exports `Illustration`.

- One object per job: bottle for sharing, lantern for the PIN, ring for the recovery code, boat for backup, buoy for a category.
- The object reacts: the lantern glows with each digit, the bottle gets sealed when a password is set.
- Put it on `scrim`. On a phone it is a sheet at the bottom.
- Primary first, then Cancel. The first field takes the focus.

You provide: `title`, `sub`, `object` (bottle, bottleSealed, lantern, ring, boat, buoy), `children`, `action`, `cancel`, `onClose`.
