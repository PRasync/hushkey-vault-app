import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { resetApp, unlock } from "./helpers";
import { server } from "./fakeSupabase";
import { useGuardianStore } from "../src/stores/guardianStore";

vi.mock("../src/supabaseClient", () => import("./fakeSupabase"));
vi.spyOn(console, "error").mockImplementation(() => {});

const guardian = () => useGuardianStore.getState();
const item = (password: string) =>
  ({ id: crypto.randomUUID(), name: password, type: "LOGIN", data: { password } }) as any;
const open = (type: string) =>
  server.rows("guardian_findings").filter((f) => f.finding_type === type && !f.obsolete);

/** Hash of "password", as the service lists it */
const PASSWORD_SUFFIX = "1E4C9B93F3F0682250B6CF8331B7EE68FD8";
const found = () => new Response(`0018A45C4D1DEF81644B54AB7F969B88D65:1\r\n${PASSWORD_SUFFIX}:42\r\n`);
const nothing = () => new Response("0018A45C4D1DEF81644B54AB7F969B88D65:1\r\n");
const fetchMock = vi.fn();

beforeEach(async () => {
  await resetApp();
  unlock();
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  useGuardianStore.setState({ findings: [], breachCheck: null, compromisedCount: 0, error: null });
});
afterEach(() => vi.unstubAllGlobals());

it("finds a breached password and sends only 5 characters of its hash", async () => {
  fetchMock.mockImplementation(async (url: string) => (url.endsWith("/5BAA6") ? found() : nothing()));
  await guardian().startBreachCheck("user-1", [item("password"), item("s0me-0ther"), item("password")]);
  expect(open("compromised")).toHaveLength(2);
  expect(open("compromised")[0].details).toEqual({ breach_count: 42 });
  expect(guardian()).toMatchObject({ compromisedCount: 2, breachCheck: { unchecked: 0 }, error: null });
  expect(fetchMock).toHaveBeenCalledTimes(2);
  for (const [url] of fetchMock.mock.calls) expect(url).toMatch(/\/range\/[0-9A-F]{5}$/);
});

it.each([
  ["the service has an error", async () => new Response("busy", { status: 503 })],
  ["there is no connection", async () => { throw new TypeError("Failed to fetch"); }],
])("does not call passwords safe when %s", async (_name, answer) => {
  const bad = item("password");
  fetchMock.mockImplementation(async () => found());
  await guardian().startBreachCheck("user-1", [bad]);
  fetchMock.mockReset().mockImplementation(answer as any);
  await guardian().startBreachCheck("user-1", [bad, item("a1"), item("a2"), item("a3"), item("a4")]);
  expect(guardian().error).toContain("No password was checked");
  expect(fetchMock).toHaveBeenCalledTimes(3); // gives up soon
  expect(open("compromised")).toHaveLength(1); // the old warning stays
  expect(server.rows("guardian_scans")).toHaveLength(1);
});

it("says how many are missing, and keeps the old warning for those", async () => {
  const [bad, other] = [item("password"), item("s0me-0ther")];
  fetchMock.mockImplementation(async (url: string) => (url.endsWith("/5BAA6") ? found() : nothing()));
  await guardian().startBreachCheck("user-1", [bad, other]);
  fetchMock.mockImplementation(async (url: string) =>
    url.endsWith("/5BAA6") ? new Response("", { status: 500 }) : nothing());
  await guardian().startBreachCheck("user-1", [bad, other]);
  expect(guardian()).toMatchObject({ breachCheck: { unchecked: 1 }, compromisedCount: 1, error: null });
  expect(server.rows("guardian_scans").at(-1)!.scan_type).toBe("breach_check_partial");
});

it("keeps breach warnings after a password scan, and sends no password hash", async () => {
  fetchMock.mockImplementation(async () => found());
  const list = [item("password"), item("password")];
  await guardian().startBreachCheck("user-1", list);
  await guardian().startScan("user-1", list);
  expect(open("compromised")).toHaveLength(2);
  expect(open("reused")).toHaveLength(2);
  expect(JSON.stringify(server.tables)).not.toMatch(/[0-9a-f]{64}/);
});
