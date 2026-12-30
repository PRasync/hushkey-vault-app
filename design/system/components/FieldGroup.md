# FieldGroup

A card of fields with the label inside each one. Also holds `Field` and `NameField`.

- NameField comes first, big and bare: it names the thing.
- Put related fields in one group. Short ones go side by side with `half`.
- The field in use gets `field-on` and an accent ring. A wrong one gets `fixbg`, and a sentence that says what to do.
- Secrets use `mono`.

You provide: Fields as children. Field takes `label`, `half`, `bad`, `mono`, `multiline`, `action`, and any input prop.
