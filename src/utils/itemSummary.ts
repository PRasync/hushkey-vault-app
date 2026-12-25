import type { Item } from "../../types";
import { typeLabel } from "../components/itemTypes";

/** "•••• 1234". Shows nothing of a number that is too short to hide. */
export function lastDigits(number?: string): string {
  const digits = (number ?? "").replace(/\s/g, "");
  return digits.length > 4 ? `•••• ${digits.slice(-4)}` : "";
}

/** The second line of an item in a list. Never a secret, and never a full number. */
export function itemSummary({ type, data }: Item): string {
  const join = (...parts: (string | undefined)[]) => parts.filter(Boolean).join(" ");
  const text = {
    LOGIN: () => data?.username || data?.url,
    CARD: () => lastDigits(data?.number),
    NOTE: () => "",
    IDENTITY: () => data?.email || join(data?.firstName, data?.lastName),
    WIFI: () => data?.ssid,
    BANK: () => join(data?.bankName, lastDigits(data?.accountNumber)),
    DATABASE: () => data?.databaseName || data?.host,
    SERVER: () => data?.hostname || data?.ip,
    SSH_KEY: () => data?.host,
    ID_CARD: () => data?.idName || data?.fullName,
    FILE: () => data?.fileName,
  }[type]?.();
  return text || typeLabel(type);
}
