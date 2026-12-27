/**
 * Website icons. Asked once for each site through our own server (api/icons),
 * then kept on this device, encrypted: the names of the sites are private.
 */
import { create } from "zustand";
import IndexedDBService from "../services/indexedDB";
import { supabase } from "../supabaseClient";
import { websiteUrl } from "../utils/website";
import { useAuthStore } from "./auth";
import { isPublicHost } from "../../api/_publicHost.js";

interface Entry {
  /** Data address, or null: this site has none */
  icon: string | null;
  at: number;
}

const DAY = 24 * 60 * 60 * 1000;
const BATCH = 20;
const isFresh = ({ icon, at }: Entry) => Date.now() - at < (icon ? 60 : 7) * DAY;

/** The name to ask for, or null for addresses at home or without a site */
export function iconHost(text?: string): string | null {
  const host = websiteUrl(text)?.hostname.toLowerCase().replace(/^www\./, "");
  return host && isPublicHost(host) ? host : null;
}

interface IconState {
  icons: Record<string, Entry>;
  request: (host: string) => void;
  clear: () => void;
}

let userId: string | null = null;
let loaded: Promise<void> | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
let failures = 0;
const waiting = new Set<string>();

export const useIconStore = create<IconState>((set, get) => {
  const load = (id: string) => {
    userId = id;
    return IndexedDBService.getIcons<Record<string, Entry>>(id).then(
      (saved) => userId === id && saved && set({ icons: { ...saved, ...get().icons } }),
      (error) => console.error("Failed to load icons:", error)
    ).then(() => {});
  };

  const fetchWaiting = async () => {
    timer = null;
    const id = userId;
    await loaded;
    const hosts = [...waiting].filter((host) => {
      const entry = get().icons[host];
      return !entry || !isFresh(entry);
    });
    waiting.clear();
    if (hosts.length === 0) return;
    // Without a login the server does not answer. The icons can wait for the next time.
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token) return;
    for (let i = 0; i < hosts.length && failures < 2 && navigator.onLine; i += BATCH) {
      const batch = hosts.slice(i, i + BATCH);
      try {
        const response = await fetch("/api/icons", {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
          body: JSON.stringify({ hosts: batch }),
        });
        if (!response.ok) throw new Error(`Icons: ${response.status}`);
        const { icons } = (await response.json()) as { icons: Record<string, string | null> };
        if (userId !== id || !id) return; // locked meanwhile
        failures = 0;
        const at = Date.now();
        const found = Object.fromEntries(
          Object.entries(icons).map(([host, icon]) => [host, { icon, at }])
        );
        set({ icons: { ...get().icons, ...found } });
        await IndexedDBService.saveIcons(id, get().icons);
      } catch (error) {
        failures++; // a host without this function: stop asking
        console.error("Failed to load icons:", error);
      }
    }
  };

  return {
    icons: {},

    request(host) {
      const id = IndexedDBService.currentUser();
      if (!id) return;
      if (id !== userId) loaded = load(id);
      if (get().icons[host] && isFresh(get().icons[host])) return;
      waiting.add(host);
      timer ??= setTimeout(fetchWaiting, 100);
    },

    clear() {
      userId = null;
      failures = 0;
      waiting.clear();
      set({ icons: {} });
    },
  };
});

useAuthStore.subscribe((state) => {
  if (!state.isUnlocked && userId) useIconStore.getState().clear();
});
