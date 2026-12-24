import { expect, it } from "vitest";
import {
  checkPassphrase, cleanPassphrase, lockWithPassphrase, lockWithRecoveryCode, newRecoveryCode, newVaultKey,
  openWithPassphrase, openWithRecoveryCode, suggestPassphrase, WrongSecretError,
} from "../src/services/vaultKey";
import { getWordHelp, replaceWord } from "../src/services/wordHelp";

it("opens with the passphrase only, for the same user only", async () => {
  const key = newVaultKey();
  const lock = await lockWithPassphrase(key, "correct horse  battery", "user-1");
  expect(await openWithPassphrase(lock, "correct horse  battery", "user-1")).toEqual(key);
  // A phone keyboard adds spaces and capital letters
  expect(await openWithPassphrase(lock, " Correct horse BATTERY ", "user-1")).toEqual(key);
  await expect(openWithPassphrase(lock, "correct horse batery", "user-1")).rejects.toThrow(WrongSecretError);
  await expect(openWithPassphrase(lock, "correct horse  battery", "user-2")).rejects.toThrow(WrongSecretError);
  expect(JSON.stringify(lock)).not.toContain("horse");
});

it("opens with the recovery code, typed in any common way", async () => {
  const key = newVaultKey();
  const code = "01ABC-DEFGH-JKMNP-QRSTV-WXYZ9";
  const lock = await lockWithRecoveryCode(key, code, "user-1");
  for (const typed of [code, "oiabc defgh jkmnp qrstv wxyz9", "OLABCDEFGHJKMNPQRSTVWXYZ9"]) {
    expect(await openWithRecoveryCode(lock, typed, "user-1")).toEqual(key);
  }
  await expect(openWithRecoveryCode(lock, newRecoveryCode(), "user-1")).rejects.toThrow(WrongSecretError);
});

it("makes random recovery codes and passphrases that pass the check", async () => {
  const codes = new Set(Array.from({ length: 200 }, newRecoveryCode));
  expect(codes.size).toBe(200);
  for (const code of codes) expect(code).toMatch(/^([0-9A-HJKMNP-TV-Z]{5}-){4}[0-9A-HJKMNP-TV-Z]{5}$/);
  const phrases = new Set(await Promise.all(Array.from({ length: 200 }, suggestPassphrase)));
  expect(phrases.size).toBe(200);
  for (const phrase of phrases) {
    expect(phrase.split(" ")).toHaveLength(5);
    expect(checkPassphrase(phrase)).toBeNull();
  }
});

// Existing passphrases stop working if this ever changes
it("keeps the rules that clean a passphrase", () => {
  expect(cleanPassphrase("  My  DOG\teats\nÉclairs ２ ")).toBe("my dog eats éclairs 2");
});

it("helps with the spelling of words from the list", async () => {
  const { WORDS } = await import("../src/services/wordlist");
  const help = (text: string) => getWordHelp(text, WORDS);
  expect(help("vaguely capi")).toEqual({ index: 1, kind: "complete", options: ["capillary", "capital", "capitol"] });
  expect(help("Vagely ripeness ")).toMatchObject({ index: 0, kind: "correct" });
  expect(help("Vagely ripeness ")!.options[0]).toBe("vaguely");
  expect(help("vaguely capilary spud")!.options).toContain("capillary");
  expect(help("vaguely ripeness rundown spud jovial")).toBeNull();
  expect(help("")).toBeNull();
  expect(replaceWord("Vagely ripeness", 0, "vaguely")).toBe("vaguely ripeness ");
});

it("refuses weak passphrases", () => {
  for (const weak of ["", "short", "123456789012", "aaaaaaaaaaaaaa", "password1234", "abababababab"]) {
    expect(checkPassphrase(weak)).toBeTruthy();
  }
  expect(checkPassphrase("my dog eats blue socks")).toBeNull();
});
