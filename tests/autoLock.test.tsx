import { act, cleanup, renderHook } from "@testing-library/react";
import { HashRouter } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { unlock } from "./helpers";
import { useAutoLock } from "../src/hooks/useAutoLock";
import { useAuthStore } from "../src/stores/auth";

vi.mock("../src/supabaseClient", () => import("./fakeSupabase"));
vi.mock("../src/services/soundService", () => ({
  SoundService: new Proxy({}, { get: () => () => {} }),
}));

const MINUTE = 60_000;
const auth = () => useAuthStore.getState();
const touch = () => act(async () => { window.dispatchEvent(new Event("mousedown")); });
const wait = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const setHidden = (hidden: boolean) => act(async () => {
  Object.defineProperty(document, "hidden", { configurable: true, value: hidden });
  document.dispatchEvent(new Event("visibilitychange"));
});

function openApp(autoLockMinutes: number) {
  unlock();
  useAuthStore.setState({ autoLockMinutes, lastActivity: Date.now() });
  renderHook(() => useAutoLock(), { wrapper: HashRouter });
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "Date"] });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  Object.defineProperty(document, "hidden", { configurable: true, value: false });
});

it("locks after the chosen time without activity", async () => {
  openApp(5);
  await wait(4.5 * MINUTE);
  expect(auth().isUnlocked).toBe(true);
  await wait(MINUTE);
  expect(auth().isUnlocked).toBe(false);
  expect(auth().masterKey).toBeNull();
});

it("stays open while it is used", async () => {
  openApp(5);
  for (let i = 0; i < 4; i++) {
    await wait(4 * MINUTE);
    await touch();
  }
  expect(auth().isUnlocked).toBe(true);
});

it("locks when a phone wakes up late, even if the first thing is a tap", async () => {
  openApp(5);
  vi.setSystemTime(Date.now() + 60 * MINUTE); // asleep: no timer ran
  await touch();
  expect(auth().isUnlocked).toBe(false);
});

it("locks when the app is shown again after the time is over", async () => {
  openApp(5);
  await setHidden(true);
  expect(auth().isUnlocked).toBe(true);
  vi.setSystemTime(Date.now() + 6 * MINUTE);
  await setHidden(false);
  expect(auth().isUnlocked).toBe(false);
});

it("locks as soon as the app is left with Immediately", async () => {
  openApp(0);
  await wait(2 * MINUTE);
  expect(auth().isUnlocked).toBe(true);
  await setHidden(true);
  expect(auth().isUnlocked).toBe(false);
});

it("does not lock with Never", async () => {
  openApp(-1);
  await setHidden(true);
  await wait(600 * MINUTE);
  await setHidden(false);
  await touch();
  expect(auth().isUnlocked).toBe(true);
});
