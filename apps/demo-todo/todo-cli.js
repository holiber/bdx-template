#!/usr/bin/env node

const path = require("node:path");
const { spawn } = require("node:child_process");

function main() {
  const repoRoot = path.resolve(__dirname, "..", "..");

  const uniCliEntry = path.resolve(repoRoot, "modules", "cli", "uni-cli", "dist", "index.js");
  const demoTodoEntry = path.resolve(
    repoRoot,
    "modules",
    "demo-todo",
    "demo-todo-module",
    "dist",
    "index.js"
  );

  const args = [
    uniCliEntry,
    "--app",
    demoTodoEntry,
    // pass through user args (e.g. --api ... --json ...)
    ...process.argv.slice(2),
  ];

  const child = spawn(process.execPath, args, { stdio: "inherit" });
  child.on("exit", (code) => {
    process.exitCode = code ?? 1;
  });
}

main();

