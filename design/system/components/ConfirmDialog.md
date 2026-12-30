# ConfirmDialog

Asks before something that cannot be undone, or that others will notice.

- The title is the question. The text says what happens. The button repeats the verb.
- If Undo is possible, do it at once and show a Toast instead.

You provide: `icon`, `title`, `children`, `action`, `onAction`, `onClose`.
