import { expect, it } from "vitest";
import ZIPService from "../src/services/zipService";

it("makes and opens an encrypted ZIP with 1 MB of text", async () => {
  const content = "Zoë,pässword\n".repeat(80_000);
  const zip = await ZIPService.createPasswordProtectedZip(
    [{ name: "items_login.csv", content }], "zip-password"
  );
  expect(await ZIPService.decryptZip(zip, "zip-password")).toEqual({ "items_login.csv": content });
  await expect(ZIPService.decryptZip(zip, "wrong")).rejects.toThrow();
});
