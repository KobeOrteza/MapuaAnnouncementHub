import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// The public website (deployed on Vercel):
//  - index.html      -> landing page: download the extension + install steps
//  - dashboard.html  -> live demo of the dashboard with sample data
// The extension .zip is added to site-dist by `npm run build:site`.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    outDir: "site-dist",
    emptyOutDir: true,
    chunkSizeWarningLimit: 1000,
    rollupOptions: {
      input: { index: "index.html", dashboard: "dashboard.html" },
    },
  },
});
