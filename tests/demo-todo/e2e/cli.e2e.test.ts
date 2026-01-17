import { test, expect } from "@playwright/test";
import { spawnSync } from "node:child_process";
import path from "node:path";

function run(cmd: string, args: string[]) {
  return spawnSync(cmd, args, {
    encoding: "utf8",
    env: process.env,
  });
}

test.describe("demo-todo CLI (via todo-cli.js)", () => {
  test.beforeAll(() => {
    const repoRoot = path.resolve(__dirname, "..", "..", "..");

    const pnpmCmd = process.platform === "win32" ? "pnpm.cmd" : "pnpm";

    // Ensure build artifacts exist for node execution (uni-cli and demo-todo module are ESM dist outputs).
    const build1 = run(pnpmCmd, ["-C", path.join(repoRoot, "modules", "stc", "stc-components"), "build"]);
    expect(build1.status).toBe(0);

    const build2 = run(pnpmCmd, ["-C", path.join(repoRoot, "modules", "demo-todo", "demo-todo-module"), "build"]);
    expect(build2.status).toBe(0);

    const build3 = run(pnpmCmd, ["-C", path.join(repoRoot, "modules", "cli", "uni-cli"), "build"]);
    expect(build3.status).toBe(0);
  });

  test("can call demoTodo.listProjects and returns JSON", async () => {
    const repoRoot = path.resolve(__dirname, "..", "..", "..");
    const cli = path.join(repoRoot, "apps", "demo-todo", "todo-cli.js");

    const res = run(process.execPath, [cli, "--api", "demoTodo.listProjects", "--json", "{}"]);

    expect(res.status).toBe(0);
    expect(res.stderr ?? "").toBe("");

    const parsed = JSON.parse(res.stdout);
    expect(Array.isArray(parsed)).toBe(true);
  });
});

