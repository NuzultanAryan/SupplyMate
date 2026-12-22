import type { Config } from "tailwindcss";

// Design system SUPPLYMATE — token dari master prompt bagian 3
const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        navy: { DEFAULT: "#172554", 800: "#1e2f6b", 700: "#27397f" },
        brand: { DEFAULT: "#2563EB", dark: "#1d4ed8" },
        accent: "#06B6D4",
        orange: { DEFAULT: "#F97316", soft: "#FFEDD5" },
        sky: { soft: "#EAF1FF" },
        canvas: "#F8FAFC",
        surface: "#FFFFFF",
        line: "#E2E8F0",
        ink: { DEFAULT: "#0F172A", muted: "#64748B" },
        success: { DEFAULT: "#16A34A", soft: "#DCFCE7" },
        warning: { DEFAULT: "#D97706", soft: "#FEF3C7" },
        danger: { DEFAULT: "#DC2626", soft: "#FEE2E2" },
      },
      borderRadius: { card: "20px", control: "12px" },
      boxShadow: { soft: "0 12px 32px -14px rgba(37,99,235,0.22), 0 2px 6px -2px rgba(23,37,84,0.06)" },
      fontFamily: { sans: ["var(--font-inter)", "Inter", "ui-sans-serif", "system-ui", "sans-serif"] },
    },
  },
  plugins: [],
};
export default config;
