/** Copy a secret, and empty the clipboard after a while. There is one timer for the whole app. */
import { create } from "zustand";
import { toastError } from "./feedback";

interface ClipboardState {
  /** The field that was copied last */
  copiedId: string | null;
  secondsLeft: number;
  /** The time that was chosen in Settings. 0 means never. */
  clearAfter: number;
}

export const useClipboard = create<ClipboardState>(() => ({
  copiedId: null,
  secondsLeft: 0,
  clearAfter: 0,
}));

let timer: ReturnType<typeof setInterval> | undefined;

async function empty() {
  try {
    await navigator.clipboard.writeText("");
  } catch {
    // The browser refuses this while another app or tab is in front
    window.addEventListener("focus", () => void empty(), { once: true });
  }
}

export async function copySecret(id: string, text: string, clearAfter: number) {
  if (!text) return;
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    toastError("Copying did not work. Please try again.");
    return;
  }
  clearInterval(timer);
  const end = Date.now() + (clearAfter || 2) * 1000;
  useClipboard.setState({ copiedId: id, secondsLeft: clearAfter, clearAfter });

  timer = setInterval(() => {
    const secondsLeft = Math.ceil((end - Date.now()) / 1000);
    if (secondsLeft > 0) {
      if (clearAfter) useClipboard.setState({ secondsLeft });
      return;
    }
    clearInterval(timer);
    if (clearAfter) void empty();
    useClipboard.setState({ copiedId: null, secondsLeft: 0 });
  }, 1000);
}
