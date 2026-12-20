import { defineConfig } from "vite";
import { fileURLToPath } from "node:url";

// https://vite.dev/config/
export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("..", import.meta.url)),
    },
  },
  server: {
    port: 8080,
    open: true,
  },
  test: {
    include: ["code/**/*.test.ts"],
  },
});
