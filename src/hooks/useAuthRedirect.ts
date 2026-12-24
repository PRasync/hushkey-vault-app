/**
 * useAuthRedirect - Reads the auth store and says which top-level view to show.
 * It depends only on the state of the account and this device, so an
 * interrupted setup continues at the right step.
 */

import { useAuthStore } from "../stores/auth";

export type AppView = "loading" | "login" | "setup" | "protect" | "device" | "app";

type State = ReturnType<typeof useAuthStore.getState>;

export function viewOf(state: State): AppView {
  if (state.isLoading) return "loading";
  if (!state.user) return "login";
  if (!state.isUnlocked) {
    return state.account === "new" && !state.hasPin ? "setup" : "login";
  }
  // After recovery the old passphrase is lost, so a new one comes first
  if (state.protect === "recovered") return "protect";
  if (!state.hasPin || state.deviceSetup) return "device";
  if (state.protect === "upgrade") return "protect";
  return "app";
}

export const useAuthRedirect = (): AppView => useAuthStore(viewOf);
