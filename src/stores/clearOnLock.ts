import type { StoreApi } from "zustand";
import { useAuthStore } from "./auth";

/**
 * Empty these fields of a store as soon as the vault is locked. This also
 * drops what a slow request still brings after that.
 */
export function clearOnLock<T extends object>(store: StoreApi<T>, empty: Partial<T>) {
  const fields = Object.keys(empty) as (keyof T)[];
  const clear = () => {
    if (useAuthStore.getState().isUnlocked) return;
    const state = store.getState();
    if (fields.some((field) => state[field] !== empty[field])) store.setState(empty);
  };
  useAuthStore.subscribe(clear);
  store.subscribe(clear);
}
