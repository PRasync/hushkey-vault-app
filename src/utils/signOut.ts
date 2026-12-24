import { useAuthStore } from "../stores/auth";

/** Signing out forgets this device, so say what is needed to come back. */
export async function signOutWithWarning(): Promise<boolean> {
  const { account, hasPin, signOut } = useAuthStore.getState();
  if (
    account === "ready" &&
    hasPin &&
    !window.confirm(
      "Signing out removes your PIN from this device. To come back you need your password and your passphrase, or your recovery code.\n\nTo keep the PIN, use Lock instead. Sign out now?"
    )
  ) {
    return false;
  }
  await signOut();
  return true;
}
