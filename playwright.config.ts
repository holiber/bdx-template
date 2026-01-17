import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests",
  testMatch: ["**/*.e2e.test.ts", "**/*.e2e.spec.ts", "**/e2e/**/*.test.ts", "**/e2e/**/*.spec.ts"],
  timeout: 30_000,
  retries: 0,
  use: {
    headless: true,
    trace: "on-first-retry"
  },
  reporter: [["list"]]
});
