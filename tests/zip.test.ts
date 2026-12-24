import { expect, it } from "vitest";
import ZIPService from "../src/services/zipService";

it("makes and opens an encrypted ZIP with 1 MB of text", async () => {
  const content = "Zoë,pässword\n".repeat(80_000);
  const zip = await ZIPService.createPasswordProtectedZip(
    [{ name: "items_login.csv", content }], "zip-password"
  );
  const opened = await ZIPService.decryptZip(zip, "zip-password");
  expect(Object.keys(opened)).toEqual(["items_login.csv"]);
  expect(new TextDecoder().decode(opened["items_login.csv"])).toBe(content);
  await expect(ZIPService.decryptZip(zip, "wrong")).rejects.toThrow();
});
