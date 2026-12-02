import { fileURLToPath, URL } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  server: {
    watch: {
      // Headless Chrome profiles and other tool scratch dirs contain files that
      // Windows locks, which would otherwise crash the watcher with EBUSY.
      ignored: ["**/.tmp-chrome/**", "**/.tmp-*/**"],
    },
  },
});
