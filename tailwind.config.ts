import type { Config } from "tailwindcss";

// The variables hold "red green blue", so that bg-primary-600/20 works too
const primary = Object.fromEntries(
  [50, 100, 200, 300, 400, 500, 600, 700, 800, 900].map((shade) => [
    shade,
    `rgb(var(--color-primary-${shade}) / <alpha-value>)`,
  ])
);

// Lighthouse names. Each is a plain var(), so /50 does not work: pick a token with the right strength.
// The values are in index.css and change with data-theme.
const toVars = (names: string[], prefix = "") =>
  Object.fromEntries(names.map((name) => [name, `var(--${prefix}${name})`]));

const colors = toVars([
  "canvas", "panel", "up", "hi", "soft", "line", "ink", "dim",
  "acc", "onacc", "lamp", "fix", "fixbg", "ok", "okbg",
  "glass", "glass-dim", "rowon",
  "paper-top", "paper-bottom", "control-top", "control-bottom",
  "chip-top", "chip-bottom", "chip-ink", "iconbox-top", "iconbox-bottom",
  "well", "switch-off", "field-on", "hover", "divider",
  "edge-lit", "edge-mid", "edge-low", "edge-faint", "shine",
  "scrim", "scrim-glass", "toast-top", "toast-bottom", "toast-ink",
  "dot-lit", "dot", "dot-flat", "ticket", "ticket-ink",
  "harbour-light", "harbour", "lamplight",
  "accent-violet", "accent-green", "accent-rose", "accent-amber", "accent-cyan",
  "type-login", "type-card", "type-note", "type-wifi", "type-identity", "type-bank",
  "type-database", "type-server", "type-ssh", "type-idcard", "type-files",
  "vault-violet", "vault-blue", "vault-teal", "vault-rose",
  "vault-amber", "vault-purple", "vault-slate", "vault-cyan",
  "category-money", "category-social", "category-fun", "category-tools",
]);

const borderRadius = toVars(
  [
    "control", "control-squircle", "card", "card-squircle", "vault", "vault-squircle",
    "keycap", "tag", "pill", "menu-item", "pin", "toast", "wallet", "pane",
    "window", "glass", "lock",
  ],
  "radius-"
);

const boxShadow = toVars(
  ["card", "raised", "control", "chip", "well", "row", "glass", "window", "toast"],
  "shadow-"
);

// Lighthouse type styles from design/system/tokens.json. Codes also need font-mono.
type Style = [size: string, lineHeight: string, fontWeight: string, letterSpacing?: string];
const styles: Record<string, Style> = {
  hero: ["32px", "35px", "600", "-0.025em"],
  title: ["28px", "32px", "600", "-0.025em"],
  "name-input": ["31px", "44px", "600", "-0.03em"],
  "item-title": ["25px", "28px", "600", "-0.025em"],
  "vault-title": ["24px", "27px", "600", "-0.02em"],
  "window-title": ["22px", "25px", "600", "-0.025em"],
  search: ["20px", "28px", "400", "-0.015em"],
  value: ["16px", "23px", "400"],
  body: ["15px", "21px", "400", "-0.005em"],
  "body-strong": ["15px", "21px", "600", "-0.005em"],
  button: ["14px", "20px", "600", "-0.01em"],
  "menu-item": ["14px", "20px", "500"],
  label: ["13px", "18px", "500"],
  keycap: ["12px", "15px", "500"],
  "secret-large": ["30px", "45px", "500", "-0.02em"],
  code: ["26px", "30px", "500", "-0.01em"],
  secret: ["16px", "23px", "400", "-0.01em"],
};
const typeSizes = Object.fromEntries(
  Object.entries(styles).map(([name, [size, lineHeight, fontWeight, letterSpacing]]) => [
    name,
    [size, letterSpacing ? { lineHeight, fontWeight, letterSpacing } : { lineHeight, fontWeight }],
  ])
) as Record<string, [string, { lineHeight: string; fontWeight: string; letterSpacing?: string }]>;

export default {
  content: ["./index.html", "./*.tsx", "./src/**/*.{ts,tsx}"],
  theme: {
    // The old five sizes: small print, text, titles of parts, of pages on phones, and on computers.
    // Pages still use them. The Lighthouse styles sit next to them.
    fontSize: {
      xs: ["12px", "16px"],
      base: ["14px", "20px"],
      lg: ["16px", "22px"],
      xl: ["20px", "26px"],
      "2xl": ["24px", "30px"],
      ...typeSizes,
    },
    extend: {
      fontFamily: {
        sans: ["Instrument Sans", "system-ui", "sans-serif"],
        mono: ["Geist Mono", "ui-monospace", "monospace"],
      },
      colors: {
        primary,
        // Between the steps of Tailwind: lines and hover on dark cards
        gray: { 750: "#2b3544", 850: "#18212f" },
        ...colors,
      },
      borderRadius,
      boxShadow,
    },
  },
  plugins: [],
} satisfies Config;
