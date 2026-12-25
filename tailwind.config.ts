import type { Config } from "tailwindcss";

// The variables hold "red green blue", so that bg-primary-600/20 works too
const primary = Object.fromEntries(
  [50, 100, 200, 300, 400, 500, 600, 700, 800, 900].map((shade) => [
    shade,
    `rgb(var(--color-primary-${shade}) / <alpha-value>)`,
  ])
);

export default {
  content: ["./index.html", "./*.tsx", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["Encode Sans", "sans-serif"],
      },
      colors: {
        primary,
        // Between the steps of Tailwind: lines and hover on dark cards
        gray: { 750: "#2b3544", 850: "#18212f" },
      },
    },
  },
  plugins: [],
} satisfies Config;
