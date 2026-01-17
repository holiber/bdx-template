import { defineConfig } from "vitest/config";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      "@bdx/stc-components": path.resolve(__dirname, "..", "modules/stc/stc-components/src/index.ts"),
    },
  },
  test: {
    environment: "node",
    include: ["**/*.unit.test.ts", "**/unit/**/*.test.ts", "**/unit/**/*.spec.ts"],
    exclude: ["**/e2e/**", "**/*.e2e.test.ts", "**/*.e2e.spec.ts"]
  },
  // Ensure workspace packages are loaded from source (no stale prebundle cache).
  server: {
    deps: {
      inline: ["@bdx/stc-components", "@bdx/stc-types"]
    }
  }
});

