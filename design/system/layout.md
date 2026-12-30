# Layout

## Page

- The sidebar is `size-sidebar` (236px). The page area sits to its right with a 10px gap at the top, right and bottom, and `radius-pane` corners.
- The page margin is 36px on a desktop and 18px on a phone. Between the two it follows `clamp(18px, 2.8vw, 36px)`.
- Title, section heads and cards share **one left line**. Do not indent a section head.
- The page title is 28px from the top. The main button stands at the right end of the title line, on every page.
- Settings and other one-column pages are 760px wide and centred. Lists, vaults, Home and Guardian use the full width.

## Home and Guardian

1. The painting, with the greeting, the state of the sea and the main button.
2. The four codes used most, half over the painting, half over the page.
3. Two columns: quick copy, then what needs attention.

The lighthouse always stands on the right. Keep words on the left.

## Rows

| Row | Height | Left inset |
|---|---|---|
| In a list | 52px, 60px on a phone | 10px |
| In a card | 62px | 17px |
| A setting | 60px or more | 17px |
| On glass | 52 to 54px | 12px |

## Command bar

It is 740px wide, and 1060px with an item open. Its top edge stays in place while it grows. The search icon, the places, the rows and the help text all start 20px in. The last button and the last key end 14px in.

## Sizes of screen

| Width | What changes |
|---|---|
| 1080px and less | The sidebar is 200px and hides the word HushKey. Codes and cards go two in a row. |
| 760px and less | The sidebar becomes a tab bar. Windows and the lock card become sheets at the bottom. Keys are hidden. Targets grow to 42px. The command bar moves to the bottom. |
