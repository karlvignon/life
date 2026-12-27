import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Un seul lanceur pour les paquets du dépôt : `apps/tests` charge le jeu et
// le serveur ensemble.
export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./apps", import.meta.url)),
    },
  },
  test: {
    include: ["apps/**/*.test.{ts,tsx}"],
    exclude: ["**/node_modules/**", "**/dist/**"],
  },
});
