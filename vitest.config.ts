import { defineConfig } from "vitest/config";

export default defineConfig({
  define: { __APP_VERSION__: JSON.stringify("test") },
  resolve: {
    // Made by the PWA plugin, which tests do not load
    alias: { "virtual:pwa-register/react": "/tests/pwaStub.ts" },
  },
  test: {
    environment: "jsdom",
    include: ["tests/**/*.test.{ts,tsx}"],
    setupFiles: ["tests/setup.ts"],
    // Starting a Postgres takes a few seconds on a busy computer
    testTimeout: 30_000,
    hookTimeout: 30_000,
    env: {
      VITE_SUPABASE_URL: "https://test.invalid",
      VITE_SUPABASE_ANON_KEY: "test",
    },
  },
});
