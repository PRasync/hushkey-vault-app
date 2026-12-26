import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { HashRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { login, resetApp, unlock } from "./helpers";
import DatabaseService from "../src/services/database";
import SyncService from "../src/services/syncService";
import ItemDetail from "../src/pages/ItemDetail";
import Items from "../src/pages/Items";
import { useFeedback } from "../src/stores/feedback";
import { useItemStore } from "../src/stores/itemStore";

vi.mock("../src/supabaseClient", () => import("./fakeSupabase"));
vi.mock("../src/services/soundService", () => ({
  SoundService: new Proxy({}, { get: () => () => {} }),
}));
vi.mock("../App", () => ({ useData: () => ({ settings: { clipboardClearSeconds: 30 } }) }));
vi.spyOn(console, "error").mockImplementation(() => {});
window.matchMedia ??= (() => ({ matches: false, addEventListener() {}, removeEventListener() {} })) as any;

const pushed = vi.spyOn(window.history, "pushState");
const replaced = vi.spyOn(window.history, "replaceState");
/** All that the browser keeps, also after a lock */
const browserHistory = () => JSON.stringify([...pushed.mock.calls, ...replaced.mock.calls, window.history.state, location.hash]);
let bankId: string;

beforeEach(async () => {
  await resetApp();
  useFeedback.setState({ toasts: [], question: null });
  const key = unlock();
  const vault = await DatabaseService.createVault("user-1", "Family", "User", key);
  const bank = await DatabaseService.createItem(vault.id, { ...login("Bank"), notes: "my note", isFavorite: true, archivedAt: undefined }, key);
  bankId = bank.id;
  await useItemStore.getState().loadItems();
  pushed.mockClear();
  replaced.mockClear();
});
afterEach(cleanup);

const open = (page: string) => {
  window.location.hash = page;
  render(
    <HashRouter>
      <Routes>
        <Route path="/items" element={<Items />} />
        <Route path="/items/new" element={<ItemDetail isNew />} />
        <Route path="/items/:itemId" element={<ItemDetail />} />
      </Routes>
    </HashRouter>
  );
};
const duplicate = async (menu: RegExp) => {
  fireEvent.click((await screen.findAllByRole("button", { name: menu }))[0]);
  fireEvent.click(await screen.findByRole("menuitem", { name: "Duplicate" }));
  await screen.findByRole("button", { name: "Save" });
};

for (const [from, page, menu] of [
  ["the list", () => "/items", /options/i],
  ["the item page", () => `/items/${bankId}`, /More options/],
] as const) {
  it(`copies an item from ${from}, and keeps nothing of it in the browser history`, async () => {
    open(page());
    await duplicate(menu);
    expect((screen.getByLabelText("Name") as HTMLInputElement).value).toBe("Bank (copy)");
    expect((screen.getByLabelText("Notes") as HTMLTextAreaElement).value).toBe("my note");
    expect(browserHistory()).not.toMatch(/s3cret-pw|joe|my note|Bank/);

    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(useFeedback.getState().toasts.map(({ text }) => text)).toEqual(["Saved"]));
    await act(() => SyncService.processSyncQueue());
    const items = useItemStore.getState().items.map(({ id, name, isFavorite, data }) => ({ id, name, isFavorite, password: data.password }));
    expect(items).toHaveLength(2);
    const copy = items.find(({ id }) => id !== bankId)!;
    expect(copy).toEqual({ id: expect.any(String), name: "Bank (copy)", isFavorite: false, password: "s3cret-pw" });
    await waitFor(() => expect(location.hash).toBe(`#/items/${copy.id}`));
    expect(await screen.findByRole("heading", { name: "Bank (copy)" })).toBeTruthy();
    expect(browserHistory()).not.toMatch(/s3cret-pw|joe|my note|Bank/);
  });
}

it("still copies after a refresh, and says so when the item is gone", async () => {
  open(`/items/new?type=LOGIN&copy=${bankId}`);
  await waitFor(() => expect((screen.getByLabelText("Name") as HTMLInputElement).value).toBe("Bank (copy)"));
  cleanup();
  open("/items/new?type=LOGIN&copy=11111111-1111-4111-8111-111111111111");
  await waitFor(() => expect(location.hash).toBe("#/items"));
  expect(useFeedback.getState().toasts.map(({ text }) => text)).toEqual(["This item is not here any more."]);
});

it("starts empty for a new item", async () => {
  open("/items/new?type=LOGIN");
  expect((await screen.findByLabelText("Name") as HTMLInputElement).value).toBe("");
});
