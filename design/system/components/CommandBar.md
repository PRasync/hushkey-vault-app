# CommandBar

The whole app in one bar, for people who live on the keyboard. A person turns it on in Settings.

- It opens small: search, places, and two keys. The list comes when a person types, presses ↓ or picks a place.
- Icon, places, rows and help share one left line, 20px in.
- Enter copies. Ctrl Enter opens. Tab changes the vault. Esc makes it small again.
- It keeps its top edge while it grows, so the field never moves.

You provide: `query`, `onQuery`, `scope`, `places`, `current`, `hints`, and rows as `children` when it is open.
