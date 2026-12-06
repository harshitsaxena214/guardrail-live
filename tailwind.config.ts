import type { Config } from "tailwindcss";

/**
 * GuardRail Live tokens - "night-shift lab".
 * Near-black surfaces, editorial serif display type, severity colours stay the only loud colours.
 * Every colour is a CSS variable (see app/globals.css) so opacity modifiers like `border-exploit/25` keep working.
 */
const v = (name: string) => `rgb(var(--c-${name}) / <alpha-value>)`;

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        canvas: v("canvas"),
        sheet: v("sheet"),
        well: v("well"),
        raised: v("raised"),
        ink: v("ink"),
        graphite: v("graphite"),
        mist: v("mist"),
        rule: v("rule"),
        cobalt: { DEFAULT: v("cobalt"), soft: v("cobalt-soft") },
        exploit: { DEFAULT: v("exploit"), soft: v("exploit-soft") },
        held: { DEFAULT: v("held"), soft: v("held-soft") },
        high: { DEFAULT: v("high"), soft: v("high-soft") },
        medium: { DEFAULT: v("medium"), soft: v("medium-soft") },
        caution: { DEFAULT: v("caution"), soft: v("caution-soft") },
      },
      fontFamily: {
        sans: ["'Schibsted Grotesk Variable'", "ui-sans-serif", "system-ui", "sans-serif"],
        mono: ["'JetBrains Mono Variable'", "ui-monospace", "SFMono-Regular", "monospace"],
        display: ["'Instrument Serif'", "ui-serif", "Georgia", "serif"],
      },
      fontSize: {
        // Console scale: 12 / 13 / 14 / 16 / 21 / 36
        xs: ["12px", { lineHeight: "16px" }],
        sm: ["13px", { lineHeight: "19px" }],
        base: ["14px", { lineHeight: "21px" }],
        lg: ["16px", { lineHeight: "22px" }],
        xl: ["21px", { lineHeight: "26px" }],
        "3xl": ["36px", { lineHeight: "36px" }],
      },
    },
  },
  plugins: [],
};

export default config;
