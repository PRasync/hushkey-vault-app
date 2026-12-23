import type { Item, Vault } from "../../types";
import type { PendingChange } from "../services/syncService";

/** Build the list entry for an item the server does not have yet */
export const itemFromChange = (change: PendingChange): Item => ({
  isFavorite: false,
  lastUpdated: change.timestamp,
  ...change.data,
  id: change.entityId,
});

/** Build the list entry for a vault the server does not have yet */
export const vaultFromChange = (change: PendingChange): Vault => ({
  createdAt: change.timestamp,
  itemCount: 0,
  isShared: false,
  sharedWith: [],
  ...change.data,
  id: change.entityId,
});
