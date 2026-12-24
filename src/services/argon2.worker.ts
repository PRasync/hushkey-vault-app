import { argon2id } from "hash-wasm";

self.onmessage = async ({ data: { id, options } }) => {
  try {
    self.postMessage({ id, key: await argon2id(options) });
  } catch (error) {
    self.postMessage({ id, error: String(error) });
  }
};
