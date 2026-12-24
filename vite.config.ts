import path from "path";
import { defineConfig, loadEnv } from "vite";
import type { Connect } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
import { readFileSync } from "fs";

const readJson = (path: string) =>
  JSON.parse(readFileSync(new URL(path, import.meta.url), "utf-8"));
const pkg = readJson("./package.json");

// vercel.json is the only place for the security headers. Builds also get the
// CSP as a tag in the page, for hosts that do not read vercel.json.
const headers: Record<string, string> = Object.fromEntries(
  readJson("./vercel.json").headers[0].headers.map(
    ({ key, value }: { key: string; value: string }) => [key, value]
  )
);

/** Limit the page to the one server it uses. frame-ancestors works only as a header. */
const pageCsp = (serverUrl?: string) => {
  const csp = headers["Content-Security-Policy"].replace(/; frame-ancestors [^;]+/, "");
  if (!serverUrl) return csp;
  const { origin, host } = new URL(serverUrl);
  return csp
    .replace("https://*.supabase.co", origin)
    .replace("wss://*.supabase.co", `wss://${host}`);
};

/** On Vercel, the files in api/ run on the server. Do the same here. */
const runIcons: Connect.NextHandleFunction = async (req, res) => {
  const { default: icons } = await import("./api/icons.js");
  const body: Buffer[] = [];
  for await (const chunk of req) body.push(chunk as Buffer);
  const answer = await icons.fetch(
    new Request("http://localhost/api/icons", {
      method: req.method,
      body: req.method === "POST" ? Buffer.concat(body) : undefined,
    })
  );
  res.statusCode = answer.status;
  res.setHeader("Content-Type", "application/json");
  res.end(await answer.text());
};

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, ".", "");
  return {
    define: {
      __APP_VERSION__: JSON.stringify(pkg.version),
    },
    server: {
      port: 3000,
      host: "0.0.0.0",
    },
    preview: { headers },
    plugins: [
      {
        name: "api",
        configureServer: (server) => { server.middlewares.use("/api/icons", runIcons); },
        configurePreviewServer: (server) => { server.middlewares.use("/api/icons", runIcons); },
      },
      {
        name: "csp-tag",
        apply: "build",
        transformIndexHtml: () => [
          {
            tag: "meta",
            injectTo: "head-prepend",
            attrs: {
              "http-equiv": "Content-Security-Policy",
              content: pageCsp(env.VITE_SUPABASE_URL),
            },
          },
        ],
      },
      react(),
      VitePWA({
        registerType: "autoUpdate",
        includeAssets: ["AppImages/**/*.png"],
        manifest: {
          name: "HushKey Vault - Digital Safe",
          short_name: "HushKey Vault",
          description: "Secure password manager and digital vault",
          theme_color: "#000000",
          background_color: "#000000",
          start_url: "/",
          display: "standalone",
          orientation: "portrait-primary",
          prefer_related_applications: false,
          icons: [
            {
              src: "/AppImages/android/android-launchericon-48-48.png",
              sizes: "48x48",
              type: "image/png",
              purpose: "any",
            },
            {
              src: "/AppImages/android/android-launchericon-72-72.png",
              sizes: "72x72",
              type: "image/png",
              purpose: "any",
            },
            {
              src: "/AppImages/android/android-launchericon-96-96.png",
              sizes: "96x96",
              type: "image/png",
              purpose: "any",
            },
            {
              src: "/AppImages/android/android-launchericon-144-144.png",
              sizes: "144x144",
              type: "image/png",
              purpose: "any",
            },
            {
              src: "/AppImages/android/android-launchericon-192-192.png",
              sizes: "192x192",
              type: "image/png",
              purpose: "any",
            },
            {
              src: "/AppImages/android/android-launchericon-512-512.png",
              sizes: "512x512",
              type: "image/png",
              purpose: "any",
            },
            {
              src: "/AppImages/android/android-launchericon-512-512.png",
              sizes: "512x512",
              type: "image/png",
              purpose: "maskable",
            },
            {
              src: "/hushkey-icon.png",
              sizes: "512x512",
              type: "image/png",
              purpose: "any",
            },
          ],
          screenshots: [],
          categories: ["productivity", "utilities", "security"],
        },
        workbox: {
          globPatterns: ["**/*.{js,css,html,ico,png,svg,woff2}"],
          cleanupOutdatedCaches: true,
          clientsClaim: true,
          skipWaiting: true,
          runtimeCaching: [
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: "CacheFirst",
              options: {
                cacheName: "google-fonts-cache",
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: false,
        },
      }),
    ],
    build: {
      rollupOptions: {
        output: {
          manualChunks: {
            "vendor-react": ["react", "react-dom", "react-router-dom"],
            "vendor-supabase": ["@supabase/supabase-js"],
            "vendor-charts": ["recharts"],
            "vendor-crypto": ["dexie", "pako", "jszip"],
            "vendor-ui": ["lucide-react", "qrcode.react"],
          },
        },
      },
    },
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "."),
      },
    },
  };
});
