/**
 * Argon2id: makes a key from a passphrase or a PIN. It is slow and needs much
 * memory on purpose, so guessing is slow too. Runs in a worker, so the screen
 * does not freeze.
 */

export interface KdfParams {
  /** Memory in KiB */
  m: number;
  /** Rounds */
  t: number;
  /** Parallelism */
  p: number;
}

/** Stored with each locked key, so these can be raised later. */
export const KDF_PARAMS: KdfParams = { m: 65536, t: 3, p: 1 };

let worker: Worker | null = null;
let lastId = 0;
const waiting = new Map<
  number,
  { resolve: (key: Uint8Array) => void; reject: (error: Error) => void }
>();

function getWorker(): Worker {
  if (worker) return worker;
  worker = new Worker(new URL("./argon2.worker.ts", import.meta.url), {
    type: "module",
  });
  worker.onmessage = ({ data: { id, key, error } }) => {
    const call = waiting.get(id);
    waiting.delete(id);
    if (key) call?.resolve(key);
    else call?.reject(new Error(error));
  };
  worker.onerror = (event) => {
    // The worker could not start or crashed. Start a new one next time.
    worker?.terminate();
    worker = null;
    const calls = [...waiting.values()];
    waiting.clear();
    calls.forEach(({ reject }) =>
      reject(new Error(event.message || "Key derivation failed"))
    );
  };
  return worker;
}

export async function deriveKey(
  secret: string,
  salt: Uint8Array,
  { m, t, p }: KdfParams
): Promise<Uint8Array> {
  const options = {
    password: new TextEncoder().encode(secret),
    salt,
    memorySize: m,
    iterations: t,
    parallelism: p,
    hashLength: 32,
    outputType: "binary" as const,
  };
  if (typeof Worker === "undefined") {
    const { argon2id } = await import("hash-wasm");
    return argon2id(options);
  }
  return new Promise((resolve, reject) => {
    const id = ++lastId;
    waiting.set(id, { resolve, reject });
    getWorker().postMessage({ id, options });
  });
}
