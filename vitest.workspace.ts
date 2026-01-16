import { defineWorkspace } from "vitest/config";

export default defineWorkspace([
  "tests/vitest.config.ts",
  "modules/**/vitest.config.ts",
  "apps/**/vitest.config.ts"
]);
