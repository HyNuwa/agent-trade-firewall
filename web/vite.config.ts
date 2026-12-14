import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

const BACKEND_ORIGIN = "http://127.0.0.1:4173";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    proxy: {
      "/api": {
        target: BACKEND_ORIGIN,
        changeOrigin: true,
      },
      "/SKILL.md": {
        target: BACKEND_ORIGIN,
        changeOrigin: true,
      },
      "/llms.txt": {
        target: BACKEND_ORIGIN,
        changeOrigin: true,
      },
      "/.well-known": {
        target: BACKEND_ORIGIN,
        changeOrigin: true,
      },
      "/mcp": {
        target: BACKEND_ORIGIN,
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: "dist",
    sourcemap: false,
  },
});
