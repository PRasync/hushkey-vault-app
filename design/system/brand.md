HushKey is a password vault that lives by the sea. A lighthouse stands over everything. It keeps watch, so the person does not have to. Be calm, warm and exact. One idea may be playful on each screen. Everything around it stays plain and quick.

## Principles

1. **The painting is the place, not the wallpaper.** It shows on the lock screen, Home, Guardian and behind the command bar. Work pages (lists, items, settings) sit on plain `panel`, so daily work stays fast.
2. **Light comes from the lighthouse.** Every raised surface is lit from the top right: a thin `edge-lit` corner, a soft gradient from `paper-top` to `paper-bottom`, and a shadow that falls straight down.
3. **Show the state of things in the world.** Weak passwords make the sea rough. Fixing them all makes it calm. Always say the same thing in words too.
4. **One strong button per view.** The rest stay quiet.
5. **Secrets stay covered until asked for.** Codes show as braille, passwords as dots. Pointing or a click opens them.

## Voice

Write as a calm person at the next desk. Short sentences. Everyday words. Sentence case everywhere, no exclamation marks, no emoji. Speak to the person as "you". HushKey does not call itself "I" or "we".

| Do | Not |
|---|---|
| Password copied. It clears in 30 seconds | Success! Copied to clipboard |
| 5 passwords to fix. Start with the leaked one | Security alert: 5 vulnerabilities detected |
| Anyone with the link can see this item. | Link sharing grants read access |
| The old one stops working. | This action will invalidate the previous code |
| Trash is empty | No data available |

- **Buttons** start with a verb: "New item", "Back up", "Scan now".
- **Windows with a scene** may play with the picture: "Set sail" for a backup, "Drop the buoy" for a category. Never in a warning, an error or a delete.
- **Questions** say what will happen: "Stop sharing? The link stops working at once."
- **Errors** say what to do next: "Give it a name".
- **Numbers** are figures, not words. Codes are split three and three: 522 439.

## Colour

There are two themes. **Day** (`light`) is mist, warm white and harbour navy. **Night** (`dark`) is deep navy and lamp gold.

- Set text in `ink`, and labels and second lines in `dim`. On glass, use `glass-dim` for second lines.
- Build a page from `panel`, then cards from `paper-top` to `paper-bottom`. Do not add more levels of grey.
- Spend `acc` on the primary button, links, the active icon and the focus ring. Text on it is `onacc`, never white by hand: at night it is dark.
- Use `fix` on `fixbg` for trouble and `ok` on `okbg` for done. Always with a word beside it.
- `lamp` is a mark, not a text colour: rings, dots, the lit PIN.
- Item types, vaults and categories have their own fixed colours (`type-`, `vault-`, `category-`). White text on all of them.
- A person can swap `acc` for one of the five `accent-` pairs. Nothing else changes.
- Tint shadows navy by day. Never use grey ones.

## Type

One family for words, **Instrument Sans**. One for secrets, **Geist Mono**. Both are in `design/assets/Fonts`.

- Use `hero` over the painting and `title` on every other page. Use `body` for text, `body-strong` for names, `label` for labels and second lines.
- 13px is the smallest text for reading. Only `keycap` is smaller.
- Pull large text tighter (-0.025em). Leave small text alone.
- Set codes, passwords, keys and account numbers in the mono styles. Set nothing else in them.
- In a new password, digits are `acc` and signs are `fix`, so 0 and O never mix.

## Shape and depth

- Corners are large and smooth. Where the browser knows `corner-shape: squircle`, use the `-squircle` radii. Elsewhere use the round ones.
- Nested corners share a centre: the thumb inside a segmented switch is 3px smaller than its track.
- Depth has four steps: flat on `panel`, `shadow-card`, `shadow-raised` over the painting, and `shadow-window` or `shadow-glass` on top.
- **Glass** (`glass` with `glass-blur`) is only for things that float over the painting: the lock card, the palette, menus and the command bar. Windows and cards are solid.
- When glass is not possible, or a person asks for less transparency, use plain `panel`.

## Icons and pictures

- Icons are one set of 64 line icons: 24px box, 1.7 stroke, round ends, no fill. Draw new ones the same way.
- No emoji and no stock pictures. The painting and the six objects are the only pictures.
- Tiles of known sites use that site's own mark. Those marks belong to their owners and are not part of this system.

## Access

- All text pairs named in the colour notes hold 4.5:1 or more, day and night.
- The focus ring is 2px of `acc`, 2px away from the control.
- Switches, PIN boxes and dashed areas have a `dim` outline, because their fills alone are too faint.
- By day, `lamp` is under 3:1 on a card. Never let it be the only sign.
- Colour never stands alone. A word or an icon says the same.
- Targets are 34px or more on a desktop and 42px or more on a phone.
- Braille codes are for comfort. Give the button a name like "Copy the code of Mail", so a screen reader does not read the code out loud.
