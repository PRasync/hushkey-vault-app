/**
 * Locking empties the stores. The encrypted copy on this device fills them
 * again during the unlock, so that the first page does not wait for the server.
 */
import { readCategoryCache, readItemCache, readVaultCache } from "../services/itemCache";
import { useItemStore } from "./itemStore";
import { useVaultStore } from "./vaultStore";

/** Decrypt the copy. Call the result once the vault is open, to show it. */
export async function readDeviceCopy(userId: string, masterKey: Uint8Array): Promise<() => void> {
  const [items, vaults, categories] = await Promise.all([
    readItemCache(userId, masterKey),
    readVaultCache(userId, masterKey),
    readCategoryCache(userId, masterKey),
  ]);
  return () => {
    useItemStore.setState({ items, vaults, categories });
    useVaultStore.setState({
      items, vaults, categories,
      favoriteItems: items.filter((item) => item.isFavorite).slice(0, 10),
    });
  };
}
