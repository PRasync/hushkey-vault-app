import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

vi.mock("../src/supabaseClient", () => import("./fakeSupabase"));

import { ProfilePanel } from "../src/components/ProfilePanel";
import DatabaseService from "../src/services/database";
import EncryptionService from "../src/services/encryption";
import { server } from "./fakeSupabase";
import { resetApp, unlock } from "./helpers";

afterEach(cleanup);
beforeEach(resetApp);

const row = () => server.rows("user_profiles")[0];
const field = (name: string) => screen.getByLabelText<HTMLInputElement>(name);

async function open() {
  const key = unlock();
  const recovery_email_encrypted = await EncryptionService.encrypt("me@example.com", key);
  server.rows("user_profiles").push({ user_id: "user-1", recovery_email_encrypted });
  const onClose = vi.fn();
  return { recovery_email_encrypted, onClose, show: () => render(<ProfilePanel onClose={onClose} />) };
}

it("keeps the recovery email when it could not be read", async () => {
  const { recovery_email_encrypted, onClose, show } = await open();
  vi.spyOn(console, "error").mockImplementation(() => {});
  const read = vi.spyOn(DatabaseService, "getUserProfile").mockRejectedValue(new Error("offline"));
  show();
  fireEvent.change(field("Name"), { target: { value: "Sam" } });
  fireEvent.click(screen.getByText("Save profile"));
  await waitFor(() => expect(onClose).toHaveBeenCalled());
  expect(row().recovery_email_encrypted).toBe(recovery_email_encrypted);
  read.mockRestore();
});

it("opens each task in the same panel, and Escape goes one step back", async () => {
  const { onClose, show } = await open();
  show();
  await waitFor(() => expect(field("Recovery email").value).toBe("me@example.com"));
  fireEvent.click(screen.getByText("Delete account"));
  expect(screen.getAllByRole("dialog")).toHaveLength(1);
  const button = screen.getAllByText<HTMLButtonElement>("Delete account").find((element) => element.tagName === "BUTTON")!;
  expect(button.disabled).toBe(true);
  fireEvent.keyDown(document.activeElement!, { key: "Escape" });
  expect(screen.getByText("Your profile")).toBeTruthy();
  expect(onClose).not.toHaveBeenCalled();
});
