import { useAuthStore } from "../stores/auth";
import { ask } from "../stores/feedback";

/** Signing out forgets this device, so say what is needed to come back. */
export async function signOutWithWarning(): Promise<boolean> {
  const { account, hasPin, signOut } = useAuthStore.getState();
  if (account === "ready" && hasPin) {
    const sure = await ask({
      title: "Sign out?",
      message:
        "This removes your PIN from this device. To come back you need your password and your passphrase, or your recovery code.\n\nTo keep the PIN, use Lock instead.",
      confirmText: "Sign out",
      type: "warning",
    });
    if (!sure) return false;
  }
  await signOut();
  return true;
}
