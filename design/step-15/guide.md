# Step 15: own fields on items

The code is written and tested on `revamp` at 74f17b0. Apply it. Do not design or rewrite it.

The owner agreed to this step, and to the change in `src/services/csvExporter.ts`. No other file in `src/services` or `src/stores` changes.

## 1. Apply

```bash
git fetch origin
git switch -c design/own-fields origin/revamp
git show origin/cc/tender-mendel-ikvotb:design/step-15/own-fields.patch | git apply --3way --index
git diff --cached --stat
```

Expect 11 files. If a part does not apply, stop and say which file. Do not guess.

## 2. What each file does

| File | Change |
|---|---|
| `types.ts` | `OwnField`, and `ownFields` inside `item.data` |
| `src/utils/ownFields.ts` | New. Reads, cleans and checks the list. Limits: 20 fields, name 40, value 2000 |
| `src/components/item/OwnFieldsForm.tsx` | New. Add, edit, move and remove |
| `src/components/item/ItemForm.tsx` | Shows that form at the end |
| `src/components/item/ItemView.tsx` | Section "Your own fields" |
| `src/components/item/fields.ts` | Checks them before saving |
| `src/pages/ItemDetail.tsx` | Drops empty rows when saving |
| `src/utils/searchUtils.ts`, `src/components/CommandWorkspace.tsx` | Search finds names and values, never a hidden value |
| `src/services/csvExporter.ts` | Column "Own fields", written and read back |
| `tests/ownFields.test.tsx` | 13 tests |

## 3. Rules that must stay true

- The list stays in `item.data`. At the top level of an item, sharing a vault would lose it.
- A field of an unknown kind counts as hidden.
- Links open only through `WebsiteField`, which accepts only websites. A shared item can come from anyone.

## 4. Check once

```bash
npm run -s typecheck && npx vitest run --reporter=dot && npm run -s build
```

Expect 28 test files and 196 tests. Then, in the running app with made-up data:

1. Edit a login. Add one field of each kind, save, reload. All four are there.
2. The hidden one shows dots until the eye is pressed.
3. Search for the hidden value: nothing is found. Search for its name: the item is found.
4. Share the item and open the link. The fields show, and the hidden one shows dots.

Take after screenshots of the form and the item page: 1280 by 800 and 390 by 844.

## 5. Finish

Commit as `feat: own fields on items`. Open a draft pull request into `revamp`, not `master`. Mark it ready when the checks pass.
