# CodeCard

A two-factor code, shown as braille until a person points at it. Also exports `Braille` and `TimeRing`.

- Hover or focus shows the digits. A click copies, turns the card green and shows them for a moment.
- The dots are real braille digits. They stop a passing glance, not a reader of braille, so this is comfort, not security.
- The ring is the time left of 30 seconds. When the code changes, the dots move one after the other.
- Use it for the four codes used most. A full list of codes shows digits.

You provide: `name`, `code`, `tile`, `left` (0 to 1), `onCopy`.
