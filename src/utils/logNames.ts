import { useItemStore } from "../stores/itemStore";
import { useVaultStore } from "../stores/vaultStore";

const UUID = /[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}/g;

/**
 * The log on the server holds ids, because it is readable there. The names
 * are filled in here, from the unlocked vault.
 */
export function withNames<T extends { details: string }>(logs: T[]): T[] {
  const names = new Map(
    [
      ...useItemStore.getState().items,
      ...useItemStore.getState().vaults,
      ...useVaultStore.getState().vaults,
    ].map(({ id, name }) => [id, name])
  );
  return logs.map((log) => ({
    ...log,
    details: log.details.replace(
      UUID,
      (id) => names.get(id) || `${id.slice(0, 8)} (no longer in the vault)`
    ),
  }));
}
