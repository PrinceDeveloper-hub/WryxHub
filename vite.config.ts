import { fileURLToPath, URL } from "node:url";
import fs from "node:fs";
import path from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    {
      // The UI references images with root-relative URLs such as
      // "/src/assets/images/...". Vite serves those in dev, but `vite build`
      // would leave them out of dist. Copy the folder so they resolve in
      // production too.
      name: "copy-unbundled-src-assets",
      apply: "build",
      closeBundle(error?: Error) {
        if (error) return;
        const distDir = path.resolve(__dirname, "dist");
        const srcAssets = path.resolve(__dirname, "src/assets");
        if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
          fs.cpSync(srcAssets, path.resolve(distDir, "src/assets"), {
            recursive: true,
            force: true,
          });
        }
        // Also copy wryxos WASM if it exists in public
        const publicWasm = path.resolve(__dirname, "public/wryxos_web.wasm");
        const publicWasmJs = path.resolve(__dirname, "public/wryxos_web.js");
        if (fs.existsSync(publicWasm)) {
          fs.cpSync(publicWasm, path.resolve(distDir, "wryxos_web.wasm"), { force: true });
        }
        if (fs.existsSync(publicWasmJs)) {
          fs.cpSync(publicWasmJs, path.resolve(distDir, "wryxos_web.js"), { force: true });
        }
      },
    },
  ],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  server: {
    // Vite dev serves transformed modules without stable hashes. Disable the
    // browser HTTP cache so stale/invalid cache entries (ERR_CACHE_READ_FAILURE)
    // cannot break lazy-loaded screens after edits or dev-server restarts.
    headers: {
      "Cache-Control": "no-store",
    },
    watch: {
      // Headless Chrome profiles and other tool scratch dirs contain files that
      // Windows locks, which would otherwise crash the watcher with EBUSY.
      ignored: ["**/.tmp-chrome/**", "**/.tmp-*/**"],
    },
  },
  // Ensure WASM files are served correctly
  assetsInclude: ["**/*.wasm"],
});
