import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// Two entry points:
//  - dashboard.html  -> the page the extension opens (React UI)
//  - src/background.ts -> the MV3 service worker (must land at a fixed path: background.js)
export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    outDir: "../Load This Folder in Chrome", // the folder you pick in chrome://extensions → Load unpacked
    emptyOutDir: true,
    chunkSizeWarningLimit: 1000, // loaded from disk by the extension, so bundle size matters little
    rollupOptions: {
      input: {
        dashboard: "dashboard.html",
        background: "src/background.ts",
      },
      output: {
        entryFileNames: (chunk) =>
          chunk.name === "background" ? "background.js" : "assets/[name]-[hash].js",
      },
    },
  },
});
