import type React from "react";
import { Briefcase, CreditCard, Folder, Shield, User } from "lucide-react";

/** The icons a person can pick for a vault. The name is stored with the vault. */
export const VAULT_ICONS: Record<string, React.ElementType> = { Folder, Briefcase, CreditCard, User, Shield };

const COLORS = ["teal", "blue", "rose", "violet", "amber", "cyan", "purple", "slate"];

/**
 * A vault has no colour of its own yet. This picks one of the vault tokens from its id,
 * so a vault keeps the same colour in every place and on every device.
 */
export function vaultColor(id: string): string {
  let hash = 0;
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return `var(--vault-${COLORS[hash % COLORS.length]})`;
}
