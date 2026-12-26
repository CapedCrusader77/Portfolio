import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // three.js is one big chunk on purpose: it loads after the words, and only for the opening scene
  build: { chunkSizeWarningLimit: 900 },
});
