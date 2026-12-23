import "fake-indexeddb/auto";
import { webcrypto } from "node:crypto";
import { vi } from "vitest";

// The jsdom environment has no crypto.subtle
vi.stubGlobal("crypto", webcrypto);

export const network = { online: true };
Object.defineProperty(navigator, "onLine", {
  configurable: true,
  get: () => network.online,
});
