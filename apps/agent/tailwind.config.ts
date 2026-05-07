import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["'Instrument Sans'", "system-ui", "sans-serif"],
      },
      colors: {
        bg: "#f2eee8",
        ink: "#1e1b18",
        panel: "#f8f5ef",
        accent: "#6f5f49"
      },
      boxShadow: {
        calm: "0 10px 30px rgba(38, 32, 24, 0.08)"
      }
    }
  },
  plugins: []
};

export default config;
