import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react-swc'
import path from "path"

// https://vitejs.dev/config/
export default defineConfig({
  base: "/",
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
    dedupe: ["react", "react-dom", "@tanstack/react-query"],
  },
  server: {
    proxy: {
      "/api": {
        target: "http://127.0.0.1:5002",
        // keep the browser-facing Host (localhost:3000): with changeOrigin the
        // backend builds absolute redirect Location headers pointing at
        // 127.0.0.1:5002, and the browser follows them cross-site, dropping the
        // SameSite=Lax auth cookies (401 after every 307).
        secure: false,
        ws: true,
        // rewrite: (path) => path.replace(/^\/api/, ""),
      },
    },
    port: 3000,
  },
  plugins: [react()],
});