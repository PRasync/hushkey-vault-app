import DatabaseService from "./database";
import SyncService from "./syncService";
import { isListed } from "../utils/archive";
import { itemFromChange } from "../utils/pendingChanges";
import type { Item, Vault } from "../../types";

export const EMPTY_VAULT = "This vault has no items to share";

export interface SharedVault {
  name: string;
  description?: string;
  notes?: string;
  items: Pick<Item, "name" | "type" | "notes" | "data">[];
}

/** Collect a vault and its current items for a share link */
export async function buildVaultShare(
  vault: Vault,
  masterKey: Uint8Array
): Promise<SharedVault> {
  const pending = await SyncService.getPending("item");
  const serverItems = await DatabaseService.getItems(vault.id, masterKey);
  const items = SyncService.applyPending(
    serverItems,
    pending,
    itemFromChange
  ).filter((item) => item.vaultId === vault.id && isListed(item));

  if (items.length === 0) throw new Error(EMPTY_VAULT);

  return {
    name: vault.name,
    description: vault.description,
    notes: vault.notes,
    items: items.map(({ name, type, notes, data }) => ({
      name,
      type,
      notes,
      data,
    })),
  };
}
