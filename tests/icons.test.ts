import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db, resetApp, unlock } from "./helpers";
import { server } from "./fakeSupabase";
import { network } from "./setup";
import icons, { hostsToTry } from "../api/icons.js";
import { isPublicHost } from "../api/_publicHost.js";
import { useAuthStore } from "../src/stores/auth";
import { iconHost, useIconStore } from "../src/stores/iconStore";
import { detectCardType } from "../src/utils/cardType";

vi.mock("../src/supabaseClient", () => import("./fakeSupabase"));
vi.spyOn(console, "error").mockImplementation(() => {});
const fetchMock = vi.fn();
beforeEach(() => { fetchMock.mockReset(); vi.stubGlobal("fetch", fetchMock); });
afterEach(() => vi.unstubAllGlobals());

const image = (text = "img", type = "image/png") =>
  new Response(text, { headers: { "content-type": type } });
const none = () => new Response("globe", { status: 404, headers: { "content-type": "image/png" } });
const asked = () => fetchMock.mock.calls.map(([url]) => String(url));
const LOGIN = "https://login.invalid/auth/v1/user";
vi.stubEnv("VITE_SUPABASE_URL", "https://login.invalid");
vi.stubEnv("VITE_SUPABASE_ANON_KEY", "public-key");

describe("the icon function on our server", () => {
  /** What the login service answers. The other requests go to fetchMock. */
  let login: () => Promise<Response>;
  const loginCalls: RequestInit[] = [];
  beforeEach(() => {
    login = async () => Response.json({ id: "user-1" });
    loginCalls.length = 0;
    vi.stubGlobal("fetch", (url: string | URL, init: RequestInit) => {
      if (String(url) !== LOGIN) return fetchMock(url, init);
      loginCalls.push(init);
      return login();
    });
  });
  const ask = async (body: unknown, headers: Record<string, string> = {}) => {
    const answer = await icons.fetch(new Request("https://app/api/icons", {
      method: "POST", body: JSON.stringify(body), headers: { authorization: "Bearer good", ...headers },
    }));
    return { status: answer.status, body: await answer.json(), cache: answer.headers.get("cache-control") };
  };

  it("goes from a subdomain up to the main site, but not to co.uk", async () => {
    expect(hostsToTry("mail.shop.example.com")).toEqual(["mail.shop.example.com", "shop.example.com", "example.com"]);
    expect(hostsToTry("www.bank.co.uk")).toEqual(["www.bank.co.uk", "bank.co.uk"]);
    fetchMock.mockImplementation(async (url: string) => (/[=/]github\.com/.test(url) ? image() : none()));
    const { body, cache } = await ask({ hosts: ["login.github.com"] });
    expect(body.icons).toEqual({ "login.github.com": "data:image/png;base64,aW1n" });
    expect(cache).toBe("no-store");
  });

  it("uses the second service when the first has nothing", async () => {
    fetchMock.mockImplementation(async (url: string) =>
      url.includes("duckduckgo") ? image("ico", "image/x-icon") : none());
    expect((await ask({ hosts: ["a.com"] })).body.icons["a.com"]).toMatch(/^data:image\/x-icon;base64,/);
  });

  it("tells 'no icon' and 'could not ask' apart", async () => {
    fetchMock.mockImplementation(async (url: string) => {
      if (url.includes("down.com")) throw new Error("timeout");
      return none();
    });
    expect((await ask({ hosts: ["none.com", "down.com"] })).body.icons).toEqual({ "none.com": null });
  });

  it("takes only pictures of a normal size", async () => {
    fetchMock.mockImplementation(async (url: string) =>
      url.includes("google") ? image("<html>", "text/html") : image("x".repeat(200_000)));
    expect((await ask({ hosts: ["a.com"] })).body.icons).toEqual({ "a.com": null });
  });

  it("asks only the two icon services, never a given address", async () => {
    fetchMock.mockImplementation(async () => none());
    await ask({ hosts: ["127.0.0.1", "localhost", "router.lan", "169.254.169.254", "a.com/../x", "a.com&x=1", "a.com"] });
    expect(asked()).toHaveLength(2);
    for (const url of asked()) {
      expect(["www.google.com", "icons.duckduckgo.com"]).toContain(new URL(url).hostname);
    }
  });

  it("refuses other pages and wrong requests", async () => {
    expect((await ask({ hosts: ["a.com"] }, { "sec-fetch-site": "cross-site" })).status).toBe(403);
    expect((await ask({ hosts: Array(21).fill("a.com") })).status).toBe(400);
    expect((await ask({ hosts: [1] })).status).toBe(400);
    expect((await ask(null)).status).toBe(400);
    expect((await icons.fetch(new Request("https://app/api/icons"))).status).toBe(405);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("answers only signed-in users", async () => {
    fetchMock.mockImplementation(async () => image());
    for (const authorization of ["", "Bearer", "Basic abc"]) {
      expect((await ask({ hosts: ["a.com"] }, { authorization })).status).toBe(401);
    }
    expect(loginCalls).toHaveLength(0);

    login = async () => new Response("", { status: 403 });
    expect((await ask({ hosts: ["a.com"] })).status).toBe(401);
    login = async () => { throw new Error("offline"); };
    expect((await ask({ hosts: ["a.com"] })).status).toBe(503);
    login = async () => new Response("", { status: 500 });
    expect((await ask({ hosts: ["a.com"] })).status).toBe(503);
    vi.stubEnv("VITE_SUPABASE_URL", "");
    expect((await ask({ hosts: ["a.com"] })).status).toBe(503);
    vi.stubEnv("VITE_SUPABASE_URL", "https://login.invalid");
    expect(fetchMock).not.toHaveBeenCalled();

    login = async () => Response.json({ id: "user-1" });
    expect((await ask({ hosts: ["a.com"] })).status).toBe(200);
    expect(loginCalls.at(-1)!.headers).toEqual({ apikey: "public-key", authorization: "Bearer good" });
    // The icon services never see the login
    expect(JSON.stringify(fetchMock.mock.calls)).not.toMatch(/good|public-key/);
  });

  it("does little work for one request, also with very long names", async () => {
    const long = `${"a.".repeat(120)}example.com`;
    expect(hostsToTry(long)).toEqual([long, "a.example.com", "example.com"]);
    fetchMock.mockImplementation(async () => none());
    await ask({ hosts: Array.from({ length: 20 }, (_, i) => `${"a.".repeat(100)}example${i}.com`) });
    expect(fetchMock).toHaveBeenCalledTimes(20 * 3 * 2);
  });
});

describe("icons in the app", () => {
  const store = () => useIconStore.getState();
  const reply = (icons: object) => Response.json({ icons });
  const done = () => new Promise((resolve) => setTimeout(resolve, 200));

  beforeEach(async () => {
    store().clear();
    await resetApp();
    unlock();
  });

  it("asks once for all sites, only our own server, and keeps the answer encrypted", async () => {
    fetchMock.mockImplementation(async () => reply({ "github.com": "data:image/png;base64,aW1n", "none.com": null }));
    for (const host of ["github.com", "none.com", "github.com"]) store().request(host);
    await done();
    expect(asked()).toEqual(["/api/icons"]);
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ hosts: ["github.com", "none.com"] });
    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBe("Bearer login-token");
    expect(store().icons["github.com"].icon).toMatch(/^data:/);
    expect(JSON.stringify(await db.metadata.toArray())).not.toMatch(/github|aW1n/);

    store().request("github.com");
    store().request("none.com");
    await done();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("forgets them when locked, and reads them back without internet", async () => {
    fetchMock.mockImplementation(async () => reply({ "github.com": "data:image/png;base64,aW1n" }));
    const key = unlock();
    store().request("github.com");
    await done();
    useAuthStore.setState({ isUnlocked: false, masterKey: null });
    expect(store().icons).toEqual({});
    network.online = false;
    unlock("user-1", key.slice());
    store().request("github.com");
    await done();
    expect(store().icons["github.com"].icon).toMatch(/^data:/);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("stops asking on a host without the function", async () => {
    fetchMock.mockImplementation(async () => new Response("", { status: 404 }));
    for (const host of ["a.com", "b.com", "c.com", "d.com"]) {
      store().request(host);
      await done();
    }
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("waits for the next time when there is no login, for example after a long time offline", async () => {
    server.sessionUserId = null;
    store().request("github.com");
    await done();
    expect(fetchMock).not.toHaveBeenCalled();
    server.sessionUserId = "user-1";
    fetchMock.mockImplementation(async () => reply({ "github.com": "data:image/png;base64,aW1n" }));
    store().request("github.com");
    await done();
    expect(store().icons["github.com"].icon).toMatch(/^data:/);
  });

  it("never asks for addresses at home", () => {
    expect(iconHost("https://www.GitHub.com/login?x=1")).toBe("github.com");
    expect(iconHost("mail.example.co.uk:8443/a")).toBe("mail.example.co.uk");
    for (const url of ["http://192.168.1.1", "http://localhost:3000", "nas.local", "router", "", undefined, "javascript:alert(1)", "http://[::1]/"]) {
      expect(iconHost(url)).toBeNull();
    }
    expect(isPublicHost("xn--bcher-kva.example-shop.de")).toBe(true);
  });
});

it("knows the card type from the first digits", () => {
  const types = { "4": "visa", "4111111111111111": "visa", "51": "mastercard", "2221": "mastercard", "2720": "mastercard",
    "34": "amex", "37": "amex", "60": "rupay", "6521": "rupay", "508": "rupay", "8175": "rupay" };
  for (const [number, type] of Object.entries(types)) expect(detectCardType(number)).toBe(type);
  for (const number of ["", "5", "50", "2", "22", "2220", "2721", "9"]) expect(detectCardType(number)).toBeUndefined();
});
