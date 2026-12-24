import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { BiometricCancelledError, BiometricService } from "../src/services/biometric";
import DeviceKeys from "../src/services/deviceKeys";
import { newVaultKey } from "../src/services/vaultKey";

const user = { id: "user-1", email: "a@example.com" };
const secret = new Uint8Array(32).fill(7).buffer;
const answer = (prf: unknown) => ({
  rawId: new Uint8Array([1, 2, 3]).buffer,
  getClientExtensionResults: () => ({ prf }),
});
const create = vi.fn();
const get = vi.fn();

beforeEach(async () => {
  await DeviceKeys.clear();
  create.mockReset();
  get.mockReset();
  Object.defineProperty(navigator, "credentials", { configurable: true, value: { create, get } });
});
afterEach(() => { delete (navigator as any).credentials; });

it.each([
  ["the secret when it is made", { enabled: true, results: { first: secret } }, 0],
  ["the secret only at the next check", { enabled: true }, 1],
  ["a wrong 'no' when it is made", { enabled: false }, 1],
  ["nothing when it is made", undefined, 1],
])("works with a passkey that gives %s", async (_name, atCreate, checks) => {
  create.mockResolvedValue(answer(atCreate));
  get.mockResolvedValue(answer({ results: { first: secret } }));
  const key = newVaultKey();
  await BiometricService.enable(user, key);
  expect(get).toHaveBeenCalledTimes(checks);
  expect(create.mock.calls[0][0].publicKey.authenticatorSelection).toMatchObject({
    residentKey: "required", userVerification: "required",
  });
  expect(await BiometricService.unlock(user.id)).toEqual(key);
});

it("stays off when the device gives no secret, or the check is cancelled", async () => {
  create.mockResolvedValue(answer({ enabled: false }));
  get.mockResolvedValue(answer(undefined));
  await expect(BiometricService.enable(user, newVaultKey())).rejects.toThrow("cannot protect");
  get.mockRejectedValue(Object.assign(new Error("no"), { name: "NotAllowedError" }));
  await expect(BiometricService.enable(user, newVaultKey())).rejects.toThrow(BiometricCancelledError);
  expect(await BiometricService.isEnabled(user.id)).toBe(false);
});
