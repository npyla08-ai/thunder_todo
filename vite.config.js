import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    port: process.env.VITE_PORT ? Number(process.env.VITE_PORT) : 5173,
    strictPort: false,
    proxy: {
      "/api": "http://localhost:3001"
    }
  }
});
