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
    // One step smaller than Tailwind. Nothing for reading is below 12px.
    fontSize: {
      xs: ["12px", "16px"],
      sm: ["13px", "18px"],
      base: ["14px", "20px"],
      lg: ["16px", "22px"],
      xl: ["18px", "24px"],
      "2xl": ["20px", "26px"],
      "3xl": ["24px", "30px"],
      "4xl": ["30px", "36px"],
    },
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
