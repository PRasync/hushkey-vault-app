import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { resetApp, unlock } from "./helpers";
import { supabase } from "./fakeSupabase";
import { ProfilePanel } from "../src/components/ProfilePanel";
import { useFeedback } from "../src/stores/feedback";

vi.mock("../src/supabaseClient", () => import("./fakeSupabase"));
vi.mock("../src/services/soundService", () => ({
  SoundService: new Proxy({}, { get: () => () => {} }),
}));
vi.spyOn(console, "error").mockImplementation(() => {});

const OLD = "old-Passw0rd";
const NEW = "new-Passw0rd";
const calls: string[] = [];
let password: string;
const login = vi.fn();
const update = vi.fn();
const signOut = vi.fn();

beforeEach(async () => {
  await resetApp();
  useFeedback.setState({ toasts: [], question: null });
  unlock();
  password = OLD;
  calls.length = 0;
  login.mockReset().mockImplementation(async (given: { email: string; password: string }) => {
    calls.push("login");
    return given.email === "a@example.com" && given.password === password
      ? { data: { user: { id: "user-1" }, session: {} }, error: null }
      : { data: { user: null, session: null }, error: { code: "invalid_credentials", message: "Invalid login credentials" } };
  });
  update.mockReset().mockImplementation(async (values: { password: string }) => {
    calls.push("update");
    password = values.password;
    return { data: {}, error: null };
  });
  signOut.mockReset().mockImplementation(async ({ scope }: { scope: string }) => { calls.push(`signOut ${scope}`); return { error: null }; });
  Object.assign(supabase.auth, { signInWithPassword: login, updateUser: update, signOut });
  render(<ProfilePanel onClose={() => {}} />);
  fireEvent.click(screen.getByRole("button", { name: /Change sign-in password/ }));
});
afterEach(cleanup);

const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const save = (current: string, next = NEW, again = next) => {
  type("Current password", current);
  type("New password", next);
  type("Repeat password", again);
  fireEvent.click(screen.getByRole("button", { name: "Save password" }));
};
const problem = (label: string) => {
  const field = screen.getByLabelText(label);
  return document.getElementById(field.getAttribute("aria-describedby") ?? "")?.textContent;
};

it("changes the password when the old one is right, then signs out the others", async () => {
  save(OLD);
  await waitFor(() => expect(useFeedback.getState().toasts[0]?.text).toBe("Your password is changed"));
  expect(calls).toEqual(["login", "update", "signOut others"]);
  expect(update).toHaveBeenCalledWith({ password: NEW, current_password: OLD });
  expect(password).toBe(NEW);
});

it("changes nothing when the old one is wrong, and says which field", async () => {
  save("a guess");
  await waitFor(() => expect(problem("Current password")).toBe("This is not your current password"));
  expect(calls).toEqual(["login"]);
  expect(password).toBe(OLD);
  save(OLD); // and it can be tried again
  await waitFor(() => expect(password).toBe(NEW));
});

it("does not say that the password is wrong when the server cannot be asked", async () => {
  login.mockImplementation(async () => ({ data: {}, error: { message: "Failed to fetch" } }));
  save(OLD);
  await waitFor(() => expect(problem("Current password")).toMatch(/connection/));
  expect(update).not.toHaveBeenCalled();
});

it("asks the server only when everything is filled in well", async () => {
  save("");
  expect(problem("Current password")).toBe("Enter your current password");
  save(OLD, "short");
  expect(problem("New password")).toBe("Use at least 8 characters");
  save(OLD, NEW, "different");
  expect(problem("Repeat password")).toBe("The two passwords are different");
  save(OLD, OLD);
  expect(problem("New password")).toBe("Choose a password that is different from the old one");
  expect(calls).toEqual([]);
});
