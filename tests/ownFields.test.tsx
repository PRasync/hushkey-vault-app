import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { HashRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ItemType, type Item, type OwnField } from "../types";
import { login, resetApp, unlock } from "./helpers";
import { network } from "./setup";
import { ItemView } from "../src/components/item/ItemView";
import ItemDetail from "../src/pages/ItemDetail";
import BackupService from "../src/services/backupService";
import CSVExporter from "../src/services/csvExporter";
import DatabaseService from "../src/services/database";
import HushKeyBackupService from "../src/services/hushkeyBackup";
import ShareEncryptionService from "../src/services/shareEncryption";
import SyncService from "../src/services/syncService";
import { buildVaultShare } from "../src/services/vaultShare";
import { useFeedback } from "../src/stores/feedback";
import { useItemStore } from "../src/stores/itemStore";
import { cleanOwnFields, readOwnFields } from "../src/utils/ownFields";
import { searchVault } from "../src/utils/searchUtils";

vi.mock("../src/supabaseClient", () => import("./fakeSupabase"));
vi.mock("../src/services/soundService", () => ({
  SoundService: new Proxy({}, { get: () => () => {} }),
}));
vi.mock("../App", () => ({ useData: () => ({ settings: { clipboardClearSeconds: 30 } }) }));
vi.spyOn(console, "error").mockImplementation(() => {});
window.matchMedia ??= (() => ({ matches: false, addEventListener() {}, removeEventListener() {} })) as any;

const FIELDS: OwnField[] = [
  { id: "a", label: "Member number", kind: "text", value: 'HC-20, "gold"\nline 2' },
  { id: "b", label: "Secret answer", kind: "hidden", value: "blue-otter" },
  { id: "c", label: "Renew before", kind: "date", value: "2031-01-02" },
  { id: "d", label: "Help page", kind: "link", value: "https://help.example.com" },
];
const withFields = (name = "Bank") => {
  const item = login(name);
  return { ...item, data: { ...item.data, ownFields: FIELDS } };
};

let key: Uint8Array;
let vault: Awaited<ReturnType<typeof DatabaseService.createVault>>;
let itemId: string;

beforeEach(async () => {
  await resetApp();
  useFeedback.setState({ toasts: [], question: null });
  key = unlock();
  vault = await DatabaseService.createVault("user-1", "Family", "User", key);
  itemId = (await DatabaseService.createItem(vault.id, withFields(), key)).id;
  await useItemStore.getState().loadItems();
});
afterEach(cleanup);

const onServer = async () => (await DatabaseService.getItems(vault.id, key)).map(({ data }) => data.ownFields);
const open = (page: string) => {
  window.location.hash = page;
  render(
    <HashRouter>
      <Routes>
        <Route path="/items/new" element={<ItemDetail isNew />} />
        <Route path="/items/:itemId" element={<ItemDetail />} />
      </Routes>
    </HashRouter>
  );
};
const press = async (name: string | RegExp) => fireEvent.click(await screen.findByRole("button", { name }));
const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const saved = () => waitFor(() => expect(useFeedback.getState().toasts.map(({ text }) => text)).toContain("Saved"));

describe("the form", () => {
  it("adds fields, asks for what is missing, and saves them without empty rows", async () => {
    open("/items/new?type=NOTE");
    await screen.findByLabelText("Name");
    type("Name", "Passport");
    await press("Add a hidden field");
    expect(document.activeElement).toBe(screen.getByLabelText("Name of the hidden field"));
    type("Value", "blue-otter");
    expect((screen.getByLabelText("Value") as HTMLInputElement).type).toBe("password");
    await press("Save");
    await screen.findByText("Give this field a name");
    type("Name of the hidden field", " Secret answer ");
    expect(screen.queryByText("Give this field a name")).toBeNull();

    await press("Add a link field");
    type("Name of the link field", "Help page");
    type("Address", "javascript:alert(1)");
    await press("Save");
    await screen.findByText("This does not look like a website address");
    type("Address", "help.example.com");
    await press("Add a date field");
    await press("Save");
    await saved();
    const item = useItemStore.getState().items.find(({ name }) => name === "Passport")!;
    expect(item.data.ownFields).toEqual([
      { id: expect.any(String), label: "Secret answer", kind: "hidden", value: "blue-otter" },
      { id: expect.any(String), label: "Help page", kind: "link", value: "help.example.com" },
    ]);
  });

  it("moves and removes fields", async () => {
    open(`/items/${itemId}`);
    await press(/^Edit$/);
    await press("More options for Secret answer");
    fireEvent.click(screen.getByRole("menuitem", { name: "Move up" }));
    await press("More options for Help page");
    fireEvent.click(screen.getByRole("menuitem", { name: "Remove" }));
    await press("Save");
    await saved();
    await act(() => SyncService.processSyncQueue());
    expect((await onServer())[0]!.map(({ id }) => id)).toEqual(["b", "a", "c"]);
  });

  it("removes the last one from the server too", async () => {
    await useItemStore.getState().updateItem(itemId, { data: { ...login("x").data, ownFields: cleanOwnFields({ ownFields: [] }) } });
    await SyncService.processSyncQueue();
    expect(await onServer()).toEqual([undefined]);
  });
});

describe("the item page", () => {
  const view = (ownFields: unknown, isShared = false) =>
    render(<ItemView item={{ ...login("Bank"), id: "x", data: { ownFields } } as Item} isShared={isShared} />);

  it("hides a hidden value until it is asked for, also on a shared link", () => {
    for (const isShared of [false, true]) {
      const { container } = view(FIELDS, isShared);
      expect(container.innerHTML).not.toContain("blue-otter");
      fireEvent.click(screen.getByRole("button", { name: "Show secret answer" }));
      expect(container.textContent).toContain("blue-otter");
      cleanup();
    }
  });

  it("links only to websites, and survives damaged data", () => {
    view([{ id: "1", label: "Bad", kind: "link", value: "javascript:alert(1)" }]);
    expect(screen.queryByRole("link")).toBeNull();
    cleanup();
    for (const broken of ["text", 7, {}, [null, 1, { label: 1 }]]) expect(() => view(broken)).not.toThrow();
    cleanup();
    const { container } = view([{ id: "1", label: "New kind", kind: "future", value: "blue-otter" }]);
    expect(container.innerHTML).not.toContain("blue-otter");
  });
});

it("finds names and values, but never a hidden value", () => {
  const { items } = useItemStore.getState();
  const found = (text: string) => searchVault(text, items, []).items.length;
  expect([found("member"), found("hc-20"), found("secret answer"), found("blue-otter")]).toEqual([1, 1, 1, 0]);
});

describe("nothing is lost", () => {
  it("in an offline change", async () => {
    network.online = false;
    const changed = [{ ...FIELDS[0], value: "HC-21" }];
    await useItemStore.getState().updateItem(itemId, { data: { ...login("x").data, ownFields: changed } });
    useItemStore.setState({ items: [] });
    await useItemStore.getState().loadItems();
    expect(useItemStore.getState().items[0].data.ownFields).toEqual(changed);
    network.online = true;
    await SyncService.processSyncQueue();
    expect(await onServer()).toEqual([changed]);
  });

  it("in a duplicate", async () => {
    open(`/items/new?type=LOGIN&copy=${itemId}`);
    await waitFor(() => expect((screen.getByLabelText("Name") as HTMLInputElement).value).toBe("Bank (copy)"));
    await press("Save");
    await saved();
    expect(useItemStore.getState().items.map(({ data }) => data.ownFields)).toEqual([FIELDS, FIELDS]);
  });

  it("in a shared vault", async () => {
    const shareKey = await ShareEncryptionService.generateShareKey();
    const sent = await ShareEncryptionService.encryptForShare(await buildVaultShare(vault, key), shareKey);
    const seen = await ShareEncryptionService.decryptShare<any>(sent, shareKey);
    expect(seen.items[0].data.ownFields).toEqual(FIELDS);
  });

  it.each(["hkb", "zip"] as const)("in an encrypted %s backup", async (format) => {
    const options = { pin: "123456", password: "zip-password" };
    const { blob } = await BackupService.createBackup({ format, ...options });
    const data = format === "hkb"
      ? await HushKeyBackupService.read(blob, options.pin)
      : await BackupService.readEncryptedZip(blob, options.password);
    expect(data.items.map((item) => item.data.ownFields)).toEqual([FIELDS]);
  });

  it("in a CSV file of any type", async () => {
    for (const type of Object.values(ItemType)) {
      const csv = await CSVExporter.exportByType([{ ...withFields(), type }, { ...login("Plain"), type }], type);
      expect(CSVExporter.parseItems(csv, type).map(({ data }) => data.ownFields), type).toEqual([FIELDS, undefined]);
    }
  });

  it("in a CSV cell that was changed by hand", () => {
    const [item] = CSVExporter.parseItems("Name,Own fields\nBank,PIN is 4417", ItemType.LOGIN);
    expect(readOwnFields(item.data)).toMatchObject([{ kind: "hidden", value: "PIN is 4417" }]);
  });
});
