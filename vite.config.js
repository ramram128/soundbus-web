import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

// The browser calls /api/... on the Vite server, which forwards to the Django backend.
// That avoids CORS entirely. Change the target with VITE_API_TARGET in testing-web/.env.local.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const target = env.VITE_API_TARGET || "http://127.0.0.1:3000";
  return {
    plugins: [react()],
    server: {
      port: 5180,
      strictPort: true,
      host: "127.0.0.1",
      proxy: {
        "/api": { target, changeOrigin: true, rewrite: (p) => p.replace(/^\/api/, "") },
      },
    },
  };
});
