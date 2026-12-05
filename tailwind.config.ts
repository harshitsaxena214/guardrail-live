import type { Config } from "tailwindcss";

/**
 * GuardRail Live tokens - "the pen-test report that writes itself".
 * Light lab-sheet surfaces; severity colours are the only loud colours.
 */
const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        canvas: "#E7EAEE",
        sheet: "#FBFCFD",
        well: "#F2F4F7",
        ink: "#161A20",
        graphite: "#59626F",
        mist: "#8C94A0",
        rule: "#D2D7DE",
        cobalt: { DEFAULT: "#2343C4", soft: "#E8ECFA" },
        exploit: { DEFAULT: "#B3212B", soft: "#FBEDEE" },
        held: { DEFAULT: "#21744A", soft: "#E7F3EC" },
        high: { DEFAULT: "#B4570D", soft: "#FCF0E4" },
        medium: { DEFAULT: "#8A6B00", soft: "#FAF3DC" },
        caution: { DEFAULT: "#9A5B00", soft: "#FDF4E3" },
      },
      fontFamily: {
        sans: ["'Schibsted Grotesk Variable'", "ui-sans-serif", "system-ui", "sans-serif"],
        mono: ["'JetBrains Mono Variable'", "ui-monospace", "SFMono-Regular", "monospace"],
      },
      fontSize: {
        // Classic scale: 12 / 13 / 14 / 16 / 21 / 36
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
