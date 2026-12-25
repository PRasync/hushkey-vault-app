import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../src/supabaseClient", () => import("./fakeSupabase"));

import { findErrors } from "../src/components/item/fields";
import { Dialog } from "../src/components/ui/Dialog";
import { generateMemorablePassword, generatePassword } from "../src/services/passwordGenerator";
import { copySecret, useClipboard } from "../src/stores/clipboard";
import { useAuthStore } from "../src/stores/auth";
import { itemSummary } from "../src/utils/itemSummary";
import { shareStatus } from "../src/utils/shareStatus";
import { ItemType, type Item, type Share } from "../types";

afterEach(cleanup);

describe("password generator", () => {
  const all = { uppercase: true, numbers: true, symbols: true };

  it("uses every chosen kind, also in a short password", () => {
    for (let i = 0; i < 50; i++) {
      const password = generatePassword(4, all);
      expect(password).toHaveLength(4);
      for (const kind of [/[a-z]/, /[A-Z]/, /\d/, /[^a-zA-Z\d]/]) expect(password).toMatch(kind);
    }
    expect(generatePassword(30, { uppercase: false, numbers: false, symbols: false })).toMatch(/^[a-z]{30}$/);
  });

  it("does not use Math.random", async () => {
    const weak = vi.spyOn(Math, "random");
    generatePassword(20, all);
    await generateMemorablePassword();
    expect(weak).not.toHaveBeenCalled();
    weak.mockRestore();
  });
});

describe("clipboard", () => {
  const writeText = vi.fn(async (_text: string) => {});
  beforeEach(() => {
    vi.useFakeTimers();
    writeText.mockClear();
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
  });
  afterEach(() => vi.useRealTimers());

  it("starts the time again when something else is copied", async () => {
    await copySecret("a", "first", 10);
    await vi.advanceTimersByTimeAsync(8000);
    await copySecret("b", "second", 10);
    await vi.advanceTimersByTimeAsync(5000);
    expect(writeText).toHaveBeenLastCalledWith("second");
    expect(useClipboard.getState().copiedId).toBe("b");
    await vi.advanceTimersByTimeAsync(6000);
    expect(writeText).toHaveBeenLastCalledWith("");
  });

  it("keeps the text when the time is Never", async () => {
    await copySecret("a", "text", 0);
    await vi.advanceTimersByTimeAsync(120_000);
    expect(writeText).toHaveBeenCalledTimes(1);
  });
});

it("activity does not draw the app again", () => {
  const listener = vi.fn();
  const stop = useAuthStore.subscribe(listener);
  useAuthStore.getState().updateActivity();
  stop();
  expect(listener).not.toHaveBeenCalled();
});

it("a dialog closes with Escape, only the top one, and gives the focus back", () => {
  function Page() {
    const [open, setOpen] = useState(0);
    return (
      <>
        <button onClick={() => setOpen(1)}>Open</button>
        {open > 0 && (
          <Dialog label="First" onClose={() => setOpen(0)}>
            <button onClick={() => setOpen(2)}>More</button>
            {open > 1 && <Dialog label="Second" onClose={() => setOpen(1)}><button>Inside</button></Dialog>}
          </Dialog>
        )}
      </>
    );
  }
  render(<Page />);
  const button = screen.getByText("Open");
  button.focus();
  fireEvent.click(button);
  fireEvent.click(screen.getByText("More"));
  expect(screen.getAllByRole("dialog")).toHaveLength(2);
  fireEvent.keyDown(document.activeElement!, { key: "Escape" });
  expect(screen.getAllByRole("dialog")).toHaveLength(1);
  fireEvent.keyDown(document.activeElement!, { key: "Escape" });
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(document.activeElement).toBe(button);
});

describe("items", () => {
  const item = (type: ItemType, data: object) => ({ id: "1", name: "Name", vaultId: "v", type, data }) as unknown as Item;

  it("a list never shows a full number", () => {
    expect(itemSummary(item(ItemType.CARD, { number: "4111 1111 1111 1234" }))).toBe("•••• 1234");
    expect(itemSummary(item(ItemType.CARD, { number: "123" }))).not.toContain("123");
    expect(itemSummary(item(ItemType.BANK, { bankName: "Bank", accountNumber: "99887766" }))).toBe("Bank •••• 7766");
    expect(itemSummary(item(ItemType.NOTE, { content: "secret" }))).not.toContain("secret");
  });

  it("says which fields need work", () => {
    expect(Object.keys(findErrors({ type: ItemType.LOGIN, name: " ", vaultId: "v", data: {} as any }))).toEqual(["name", "username", "password"]);
    expect(findErrors(item(ItemType.CARD, { expiry: "13/29" }))).toHaveProperty("expiry");
    expect(findErrors(item(ItemType.CARD, { expiry: "08/29" }))).toEqual({});
    expect(findErrors(item(ItemType.WIFI, { ssid: "Home", securityType: "nopass" }))).toEqual({});
  });
});

it("knows why a link does not work", () => {
  const share = (fields: Partial<Share>) => shareStatus({ viewCount: 0, ...fields } as Share);
  expect(share({})).toBe("active");
  expect(share({ oneTimeAccess: true, viewCount: 1, revoked: true })).toBe("used");
  expect(share({ maxViews: 3, viewCount: 2 })).toBe("active");
  expect(share({ revoked: true })).toBe("revoked");
  expect(share({ expiresAt: "2020-01-01T00:00:00Z" })).toBe("expired");
});
