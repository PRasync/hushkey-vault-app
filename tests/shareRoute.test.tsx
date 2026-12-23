import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { HashRouter } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";

vi.mock("../src/supabaseClient", () => import("./fakeSupabase"));
vi.mock("../src/pages/ShareAccess", () => ({ default: () => <p>share page</p> }));
vi.mock("../src/pages/LoginV2", () => ({ default: () => <p>login page</p> }));

import { AppRoutes } from "../App";
import { useAuthStore } from "../src/stores/auth";

afterEach(cleanup);

const go = (hash: string) =>
  act(async () => {
    window.location.hash = hash;
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  });

it("opens and leaves a share link while the app is open", async () => {
  useAuthStore.setState({ isLoading: false, user: null });
  render(<HashRouter><AppRoutes /></HashRouter>);
  await screen.findByText("login page");

  await go("#/share/token#key");
  await screen.findByText("share page");
  expect(window.location.hash).toBe("#/share/token#key");

  await go("#/");
  await waitFor(() => screen.getByText("login page"));
});
