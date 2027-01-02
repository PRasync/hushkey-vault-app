import type { OwnField, OwnFieldKind } from "../../types";
import { websiteUrl } from "./website";

export const MAX_OWN_FIELDS = 20;
export const MAX_OWN_LABEL = 40;
export const MAX_OWN_VALUE = 2000;

const KINDS: OwnFieldKind[] = ["text", "hidden", "date", "link"];

/** The own fields of an item. Shared links and CSV files come from outside, so check every part. */
export function readOwnFields(data: unknown): OwnField[] {
  const list = (data as { ownFields?: unknown } | null | undefined)?.ownFields;
  if (!Array.isArray(list)) return [];
  return list
    .filter((field) => field && typeof field.label === "string" && typeof field.value === "string")
    .map(({ id, label, kind, value }, index) => ({
      id: typeof id === "string" && id ? id : `own-${index}`,
      label,
      // An unknown kind may be a secret from a newer version
      kind: KINDS.includes(kind) ? kind : "hidden",
      value,
    }));
}

/** What is saved: no spaces around names, and no empty rows. Undefined when nothing is left. */
export function cleanOwnFields(data: unknown): OwnField[] | undefined {
  const fields = readOwnFields(data)
    .map((field) => ({ ...field, label: field.label.trim() }))
    .filter(({ label, value }) => label || value.trim());
  return fields.length > 0 ? fields : undefined;
}

/** What must be put right, and in which of the two inputs */
export function ownFieldError({ label, kind, value }: OwnField): { part: "label" | "value"; text: string } | null {
  if (!label.trim() && value.trim()) return { part: "label", text: "Give this field a name" };
  if (kind === "link" && value.trim() && !websiteUrl(value)) {
    return { part: "value", text: "This does not look like a website address" };
  }
  return null;
}

/** Names and values for the search. Never the value of a hidden field. */
export const ownFieldsText = (data: unknown): string =>
  readOwnFields(data)
    .map(({ label, kind, value }) => (kind === "hidden" ? label : `${label} ${value}`))
    .join(" ");
