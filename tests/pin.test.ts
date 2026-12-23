import { beforeEach, expect, it, vi } from "vitest";
import { resetApp } from "./helpers";
import { server } from "./fakeSupabase";
import EncryptionService from "../src/services/encryption";
import { useAuthStore } from "../src/stores/auth";

vi.mock("../src/supabaseClient", () => import("./fakeSupabase"));
vi.mock("../src/services/soundService", () => ({
  SoundService: new Proxy({}, { get: () => () => {} }),
}));
vi.spyOn(console, "error").mockImplementation(() => {});

beforeEach(resetApp);

it("allows the first PIN, then refuses a different one", async () => {
  const salt = EncryptionService.generateSalt();
  server.rows("user_profiles").push({ id: "user-1", user_id: "user-1", salt });
  useAuthStore.setState({ user: { id: "user-1", email: "a@example.com" } });
  const { setupMasterPin } = useAuthStore.getState();

  await setupMasterPin("111111");
  const saved = await EncryptionService.encrypt("my item", useAuthStore.getState().masterKey!);
  const verification = server.rows("user_profiles")[0].pin_verification;
  expect(verification).toBeTruthy();

  await expect(setupMasterPin("222222")).rejects.toThrow("not supported");
  expect(server.rows("user_profiles")[0].pin_verification).toBe(verification);

  const key = await EncryptionService.deriveMasterKey("111111", salt);
  expect(await EncryptionService.decrypt(saved, key)).toBe("my item");
});
