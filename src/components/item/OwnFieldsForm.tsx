import React, { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Calendar, Eye, EyeOff, Link, Lock, Text, Trash2 } from "lucide-react";
import type { OwnField, OwnFieldKind } from "../../../types";
import { MAX_OWN_FIELDS, MAX_OWN_LABEL, MAX_OWN_VALUE, ownFieldError } from "../../utils/ownFields";
import { Button } from "../ui/Button";
import { FieldGroup } from "../ui/FieldGroup";
import { IconButton } from "../ui/IconButton";
import { Menu } from "../ui/Menu";
import { fieldId } from "./fields";
import { errorProps, FieldError, NO_AUTOFILL } from "./ItemForm";

const KINDS: { kind: OwnFieldKind; name: string; icon: React.ElementType; example: string }[] = [
  { kind: "text", name: "Text", icon: Text, example: "Member number" },
  { kind: "hidden", name: "Hidden", icon: Lock, example: "Secret answer" },
  { kind: "date", name: "Date", icon: Calendar, example: "Renew before" },
  { kind: "link", name: "Link", icon: Link, example: "Help page" },
];

const OwnFieldRow: React.FC<{
  field: OwnField;
  /** Saving was tried, so show what is wrong */
  checked: boolean;
  isFirst: boolean;
  isLast: boolean;
  onChange: (next: Partial<OwnField>) => void;
  onMove: (step: -1 | 1) => void;
  onRemove: () => void;
}> = ({ field, checked, isFirst, isLast, onChange, onMove, onRemove }) => {
  const { id, label, kind, value } = field;
  const [show, setShow] = useState(false);
  const { name, example } = KINDS.find((entry) => entry.kind === kind)!;
  const error = checked ? ownFieldError(field) : null;
  const labelId = fieldId(`own-${id}-label`);
  const valueId = fieldId(`own-${id}-value`);
  const labelError = error?.part === "label" ? error.text : undefined;
  const valueError = error?.part === "value" ? error.text : undefined;
  const title = label.trim() || `${name.toLowerCase()} field`;

  return (
    <FieldGroup className="overflow-hidden">
      <div className={`hk-field ${labelError ? "hk-field-bad" : ""}`}>
        <label htmlFor={labelId} className="block text-label text-dim">Name of the {name.toLowerCase()} field</label>
        <div className="flex items-center gap-1">
          <input
            {...NO_AUTOFILL}
            {...errorProps(labelId, labelError)}
            className="focus-visible:!shadow-none"
            maxLength={MAX_OWN_LABEL}
            placeholder={example}
            value={label}
            onChange={(event) => onChange({ label: event.target.value })}
          />
          <Menu
            label={`More options for ${title}`}
            options={[
              !isFirst && { label: "Move up", icon: ArrowUp, onSelect: () => onMove(-1) },
              !isLast && { label: "Move down", icon: ArrowDown, onSelect: () => onMove(1) },
              { label: "Remove", icon: Trash2, onSelect: onRemove, danger: true },
            ]}
          />
        </div>
        <FieldError id={labelId} text={labelError} />
      </div>
      <div className={`hk-field ${valueError ? "hk-field-bad" : ""}`}>
        <label htmlFor={valueId} className="block text-label text-dim">{kind === "link" ? "Address" : kind === "date" ? "Day" : "Value"}</label>
        <div className="flex items-center gap-1">
          <input
            {...NO_AUTOFILL}
            {...errorProps(valueId, valueError)}
            type={kind === "date" ? "date" : kind === "hidden" && !show ? "password" : "text"}
            autoComplete={kind === "hidden" ? "new-password" : "off"}
            inputMode={kind === "link" ? "url" : undefined}
            autoCapitalize={kind === "text" ? undefined : "none"}
            spellCheck={false}
            className={`focus-visible:!shadow-none ${kind === "hidden" ? "font-mono text-secret" : ""}`}
            maxLength={kind === "date" ? undefined : MAX_OWN_VALUE}
            value={value}
            onChange={(event) => onChange({ value: event.target.value })}
          />
          {kind === "hidden" && (
            <IconButton label={`${show ? "Hide" : "Show"} ${title}`} onClick={() => setShow(!show)}>
              {show ? <EyeOff size={18} /> : <Eye size={18} />}
            </IconButton>
          )}
        </div>
        <FieldError id={valueId} text={valueError} />
      </div>
    </FieldGroup>
  );
};

/** Fields that a person adds to an item. They are saved with the item. */
export const OwnFieldsForm: React.FC<{
  fields: OwnField[];
  errors: Record<string, string>;
  onChange: (fields: OwnField[]) => void;
}> = ({ fields, errors, onChange }) => {
  const [added, setAdded] = useState("");
  const list = useRef<HTMLFieldSetElement>(null);

  // Start typing in the new field at once
  useEffect(() => {
    if (added) document.getElementById(fieldId(`own-${added}-label`))?.focus();
  }, [added]);

  const add = (kind: OwnFieldKind) => {
    const id = crypto.randomUUID();
    onChange([...fields, { id, label: "", kind, value: "" }]);
    setAdded(id);
  };
  const move = (index: number, step: -1 | 1) => {
    const next = [...fields];
    [next[index], next[index + step]] = [next[index + step], next[index]];
    onChange(next);
  };
  const remove = (id: string) => {
    onChange(fields.filter((field) => field.id !== id));
    list.current?.focus(); // the button that had the focus is gone
  };

  return (
    <fieldset ref={list} tabIndex={-1} className="outline-none">
      <legend className="mb-2 text-body-strong text-ink">Your own fields</legend>
      <div className="space-y-3">
        {fields.map((field, index) => (
          <OwnFieldRow
            key={field.id}
            field={field}
            checked={!!(errors[`own-${field.id}-label`] || errors[`own-${field.id}-value`])}
            isFirst={index === 0}
            isLast={index === fields.length - 1}
            onChange={(next) => onChange(fields.map((other) => (other.id === field.id ? { ...other, ...next } : other)))}
            onMove={(step) => move(index, step)}
            onRemove={() => remove(field.id)}
          />
        ))}
        {fields.length < MAX_OWN_FIELDS ? (
          <div role="group" aria-label="Add a field" className="flex flex-wrap items-center gap-2">
            <span className="w-full text-label text-dim">Add a field</span>
            {KINDS.map(({ kind, name, icon: Icon }) => (
              <Button key={kind} aria-label={`Add a ${name.toLowerCase()} field`} onClick={() => add(kind)}>
                <Icon size={16} /> {name}
              </Button>
            ))}
          </div>
        ) : (
          <p className="text-label text-dim">An item can have {MAX_OWN_FIELDS} of your own fields.</p>
        )}
      </div>
    </fieldset>
  );
};
