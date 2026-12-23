import { defineConfig } from "@playwright/test";

const url = "http://localhost:4173";

export default defineConfig({
  testDir: "e2e",
  outputDir: "node_modules/.cache/e2e-results",
  timeout: 60_000,
  forbidOnly: !!process.env.CI,
  reporter: "list",
  use: { baseURL: url, serviceWorkers: "block", trace: "off", actionTimeout: 8_000 },
  webServer: {
    command:
      "npx vite build --outDir node_modules/.cache/e2e --emptyOutDir --logLevel error && " +
      "npx vite preview --outDir node_modules/.cache/e2e --port 4173 --strictPort",
    url,
    timeout: 120_000,
    env: {
      VITE_SUPABASE_URL: "https://fake.supabase.co",
      VITE_SUPABASE_ANON_KEY: "test",
    },
  },
});
