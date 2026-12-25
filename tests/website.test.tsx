import { useState } from "react";
import { cleanup, createEvent, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

vi.mock("../src/supabaseClient", () => import("./fakeSupabase"));

import { WebsiteField } from "../src/components/WebsiteField";
import { checkUrlSupports2FA } from "../src/services/twoFactorChecker";
import { websiteUrl } from "../src/utils/website";

afterEach(cleanup);

let saved = "";
function Form({ start = "" }) {
  const [value, setValue] = useState(start);
  saved = value;
  return <WebsiteField label="Website" value={value} onChange={setValue} isEditing labelClass="" />;
}
const field = () => screen.getByLabelText<HTMLInputElement>("Website");
const show = (start?: string) => { render(<Form start={start} />); fireEvent.focus(field()); };
const type = (text: string) => {
  for (const char of text) fireEvent.change(field(), { target: { value: field().value + char } });
};
/** Returns true when the field handled it, instead of the browser */
const paste = (text: string) => {
  const event = createEvent.paste(field(), { clipboardData: { getData: () => text } });
  fireEvent(field(), event);
  return event.defaultPrevented;
};

it.each([
  ["https://www.example.com/login?next=1#top", "https://www.example.com/login?next=1#top", "www.example.com/login?next=1#top"],
  ["  HTTPS://Example.com \n", "https://Example.com", "Example.com"],
  ["http://192.168.1.1:8080/admin", "http://192.168.1.1:8080/admin", "192.168.1.1:8080/admin"],
])("takes the start off a pasted address: %s", (pasted, value, shown) => {
  show("https://old.com");
  expect(paste(pasted)).toBe(true);
  expect(saved).toBe(value);
  expect(field().value).toBe(shown);
});

it("lets the browser paste text without https", () => {
  show();
  expect(paste("example.com")).toBe(false);
});

it("handles a typed https:// or http://, letter by letter", () => {
  show();
  type("http://nas.home:5000/x");
  expect(saved).toBe("http://nas.home:5000/x");
  expect(field().value).toBe("nas.home:5000/x");
  expect(screen.getByRole("button", { name: "http://" })).toBeTruthy();
});

it("keeps http for a saved address, and changes it with the button", () => {
  show("http://router.lan");
  type("/a");
  expect(saved).toBe("http://router.lan/a");
  fireEvent.click(screen.getByRole("button", { name: "http://" }));
  expect(saved).toBe("https://router.lan/a");
});

it("keeps the choice of http in an empty field", () => {
  show();
  fireEvent.click(screen.getByRole("button", { name: "https://" }));
  type("nas");
  expect(saved).toBe("http://nas");
  fireEvent.click(screen.getByLabelText("Clear website"));
  expect(saved).toBe("");
});

it("offers endings while a name is typed, and Enter takes .com", () => {
  show();
  type("github");
  fireEvent.click(screen.getByRole("button", { name: "github.in" }));
  expect(saved).toBe("https://github.in");
  expect(screen.queryByRole("button", { name: "github.in" })).toBeNull();
  fireEvent.click(screen.getByLabelText("Clear website"));
  type("netflix.");
  fireEvent.keyDown(field(), { key: "Enter" });
  expect(saved).toBe("https://netflix.com");
});

it("complains only after the field is left", () => {
  show();
  type("a b"); // spaces do not belong here, so they disappear
  expect(field().value).toBe("ab");
  type("^c");
  expect(screen.queryByRole("alert")).toBeNull();
  fireEvent.blur(field());
  expect(screen.getByRole("alert").textContent).toContain("does not look like");
});

it("links only to websites", () => {
  expect(websiteUrl("httpbin.org")?.href).toBe("https://httpbin.org/");
  expect(websiteUrl("localhost:3000")?.href).toBe("https://localhost:3000/");
  for (const bad of ["javascript:alert(1)", "https://javascript:alert(1)", "data:text/html,x", "ftp://a.com", "a b.com", "", undefined]) {
    expect(websiteUrl(bad)).toBeNull();
  }
  render(<WebsiteField label="Website" value="javascript:alert(1)" onChange={() => {}} isEditing={false} labelClass="" />);
  expect(screen.queryByRole("link")).toBeNull();
});

it("knows sites with 2FA by their real name", () => {
  expect(checkUrlSupports2FA("https://accounts.google.com/x")).toBe(true);
  expect(checkUrlSupports2FA("https://notgoogle.com")).toBe(false);
});
