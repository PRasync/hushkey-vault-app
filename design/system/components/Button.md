# Button

Starts something. Quiet is the default, and primary is for the one thing a view is for.

- One primary per view. In a list of the same action, only the most urgent row is primary.
- Danger is quiet red, never a big red block.
- Start with a verb: "New item", "Scan now", "Back up". In a window with a scene the verb may play along: "Set sail", "Send it off".
- Place it at the right end of the page head. In a window, primary comes first, then Cancel.
- 40px tall. 36px in a row (`small`), 44px in windows (`large`).

You provide: `children`, `variant` (primary, quiet, danger), `size`, `icon`, `onClick`.
