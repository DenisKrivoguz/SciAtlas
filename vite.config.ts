import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";
export default defineConfig({
  resolve: {
    alias: {
      "@": decodeURIComponent(new URL("./src", import.meta.url).pathname),
    },
  },
  plugins: [tailwindcss()],
  build: { assetsInlineLimit: 160000, target: "es2022" },
});
