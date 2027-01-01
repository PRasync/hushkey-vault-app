import { useCallback, useEffect, useState } from "react";

const STORAGE_KEY = "hushkey_command_bar";
const EVENT_NAME = "hushkey-command-bar";

export function readCommandBarMode(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

export function setCommandBarMode(enabled: boolean): void {
  try {
    localStorage.setItem(STORAGE_KEY, enabled ? "true" : "false");
  } catch {}
  window.dispatchEvent(new Event(EVENT_NAME));
}

export function useCommandBarMode(): [boolean, (enabled: boolean) => void] {
  const [enabled, setEnabled] = useState(readCommandBarMode);

  useEffect(() => {
    const sync = () => setEnabled(readCommandBarMode());
    window.addEventListener(EVENT_NAME, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(EVENT_NAME, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const update = useCallback((next: boolean) => {
    setCommandBarMode(next);
  }, []);

  return [enabled, update];
}
