import { ItemType, type Item } from "../../../types";
import { ownFieldError, readOwnFields } from "../../utils/ownFields";
import { websiteUrl } from "../../utils/website";

export type ItemData = Record<string, any>;

/**
 * text      one line
 * secret    hidden until it is asked for
 * password  a secret that can be generated and checked
 * number    a card or account number: only the last digits show
 * long      more lines
 * longSecret  more lines, hidden until it is asked for
 */
export interface Field {
  key: string;
  label: string;
  kind?: "text" | "secret" | "password" | "number" | "long" | "longSecret" | "date" | "select" | "website" | "expiry";
  options?: [value: string, label: string][];
  placeholder?: string;
  /** Takes half of the row */
  half?: boolean;
  /** Next to another field, when the screen is wide enough */
  pair?: boolean;
  required?: boolean;
  /** For codes that people read letter by letter */
  mono?: boolean;
  numeric?: boolean;
  maxLength?: number;
  /** Clean the typed text */
  clean?: (text: string) => string;
}

export interface FieldGroup {
  title?: string;
  fields: Field[];
}

const digits = (text: string) => text.replace(/\D/g, "");

const cardExpiry = (text: string) => {
  const value = digits(text).slice(0, 4);
  return value.length > 2 ? `${value.slice(0, 2)}/${value.slice(2)}` : value;
};

const username = (required = true): Field => ({ key: "username", label: "Username", required, pair: true });
const password = (required = true): Field => ({ key: "password", label: "Password", kind: "password", required, pair: true });
const EXPIRY: Field = { key: "passwordExpiryInterval", label: "Remind me to change it", kind: "expiry", pair: true };

export const FIELDS: Record<ItemType, FieldGroup[]> = {
  [ItemType.LOGIN]: [{ fields: [
    { ...username(), label: "Username or email" },
    password(),
    { key: "url", label: "Website", kind: "website", pair: true },
    EXPIRY,
  ] }],
  [ItemType.CARD]: [{ fields: [
    { key: "holderName", label: "Name on the card", clean: (text) => text.replace(/[^\p{L}\s.'-]/gu, "").toUpperCase() },
    { key: "number", label: "Card number", kind: "number", numeric: true, maxLength: 23, clean: (text) => digits(text).slice(0, 19) },
    { key: "expiry", label: "Valid until", placeholder: "MM/YY", half: true, numeric: true, clean: cardExpiry },
    { key: "cvv", label: "CVV", kind: "secret", half: true, numeric: true, clean: (text) => digits(text).slice(0, 4) },
    { key: "pin", label: "PIN", kind: "secret", half: true, numeric: true, clean: (text) => digits(text).slice(0, 6) },
  ] }],
  [ItemType.NOTE]: [{ fields: [{ key: "content", label: "Note", kind: "long", maxLength: 2500 }] }],
  [ItemType.WIFI]: [{ fields: [
    { key: "ssid", label: "Network name", pair: true },
    password(),
    { key: "securityType", label: "Security", kind: "select", options: [
      ["WPA2", "WPA2"], ["WPA3", "WPA3"], ["WPA", "WPA"], ["WEP", "WEP"], ["nopass", "Open, no password"],
    ] },
  ] }],
  [ItemType.BANK]: [{ fields: [
    { key: "bankName", label: "Bank", pair: true },
    { key: "holderName", label: "Account holder", pair: true },
    { key: "accountNumber", label: "Account number", kind: "number" },
    { key: "accountType", label: "Account type", kind: "select", half: true, options: [
      ["", "Not set"], ["Checking", "Checking"], ["Savings", "Savings"], ["Business", "Business"], ["Loan", "Loan"],
    ] },
    { key: "branch", label: "Branch", half: true },
    { key: "ifsc", label: "IFSC or IBAN", mono: true, pair: true },
    { key: "swift", label: "SWIFT or BIC", mono: true, pair: true },
    { key: "website", label: "Website", kind: "website" },
  ] }],
  [ItemType.DATABASE]: [{ fields: [
    { key: "dbType", label: "Type", kind: "select", options: [
      ["", "Not set"], ["mysql", "MySQL"], ["postgres", "PostgreSQL"], ["oracle", "Oracle"], ["mssql", "SQL Server"],
      ["mongo", "MongoDB"], ["redis", "Redis"], ["other", "Other"],
    ] },
    { key: "host", label: "Host", mono: true },
    { key: "port", label: "Port", mono: true, half: true, numeric: true },
    { key: "databaseName", label: "Database", half: true },
    username(),
    password(),
    EXPIRY,
  ] }],
  [ItemType.SERVER]: [{ fields: [
    { key: "ip", label: "IP address", mono: true, pair: true },
    { key: "hostname", label: "Hostname", mono: true, pair: true },
    { key: "os", label: "System", half: true },
    { key: "hostingProvider", label: "Hosted by", half: true },
    username(),
    password(),
    EXPIRY,
  ] }],
  [ItemType.SSH_KEY]: [{ fields: [
    { key: "host", label: "Host", mono: true },
    username(),
    { key: "passphrase", label: "Passphrase", kind: "secret" },
    { key: "privateKey", label: "Private key", kind: "longSecret", mono: true },
    { key: "publicKey", label: "Public key", kind: "long", mono: true },
    EXPIRY,
  ] }],
  [ItemType.ID_CARD]: [{ fields: [
    { key: "idName", label: "Kind of ID", placeholder: "Passport, driving licence" },
    { key: "fullName", label: "Full name" },
    { key: "validTill", label: "Valid until", kind: "date" },
    { key: "relationName", label: "Name of father or husband" },
    { key: "address", label: "Address", kind: "long" },
  ] }],
  [ItemType.IDENTITY]: [
    { title: "Person", fields: [
      { key: "title", label: "Title", half: true },
      { key: "gender", label: "Gender", half: true },
      { key: "firstName", label: "First name", half: true },
      { key: "lastName", label: "Last name", half: true },
      { key: "dob", label: "Date of birth", kind: "date" },
    ] },
    { title: "Contact", fields: [
      { key: "email", label: "Email", pair: true },
      { key: "phone", label: "Phone", pair: true },
    ] },
    { title: "Address", fields: [
      { key: "address1", label: "Street", pair: true },
      { key: "address2", label: "More address details", pair: true },
      { key: "city", label: "City", half: true },
      { key: "state", label: "State", half: true },
      { key: "postalCode", label: "Postal code", half: true },
      { key: "country", label: "Country", half: true },
    ] },
    { title: "ID numbers", fields: [
      { key: "passportNumber", label: "Passport number", kind: "number" },
      { key: "licenseNumber", label: "Driving licence number", kind: "number" },
    ] },
  ],
  [ItemType.FILE]: [{ fields: [{ key: "fileName", label: "What is it?", placeholder: "Tax papers 2026" }] }],
};

export const fieldId = (key: string) => `field-${key}`;

/** Groups of four, only to read it better */
export const spaced = (number = "") => number.replace(/\s/g, "").replace(/(.{4})(?=.)/g, "$1 ");

/** What must be put right before saving. The keys are in the order of the form. */
export function findErrors(item: Partial<Item>): Record<string, string> {
  const data = (item.data ?? {}) as ItemData;
  const errors: Record<string, string> = {};
  const name = item.name?.trim() ?? "";
  if (!name) errors.name = "Give the item a name";
  else if (name.length > 100) errors.name = "Use 100 characters or less";
  if (!item.vaultId) errors.vaultId = "Choose a vault";

  for (const { key, label, kind, required } of FIELDS[item.type!].flatMap(({ fields }) => fields)) {
    const value = String(data[key] ?? "").trim();
    const isOpenWifi = key === "password" && data.securityType === "nopass";
    if (required && !value && !isOpenWifi) errors[key] = `${label} is missing`;
    if (kind === "website" && value && !websiteUrl(value)) errors[key] = "This does not look like a website address";
  }
  if (item.type === ItemType.CARD && data.expiry && !/^(0[1-9]|1[0-2])\/\d\d$/.test(data.expiry)) {
    errors.expiry = "Use month and year, like 08/29";
  }
  if (item.type === ItemType.ID_CARD && !data.idName?.trim() && !data.fullName?.trim()) {
    errors.idName = "Fill in the kind of ID or the full name";
  }
  for (const field of readOwnFields(data)) {
    const error = ownFieldError(field);
    if (error) errors[`own-${field.id}-${error.part}`] = error.text;
  }
  return errors;
}
