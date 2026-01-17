#!/usr/bin/env node

import { pathToFileURL } from "node:url";
import path from "node:path";

type ActivatedAppLike = {
  runAPICommand?: (cmd: string, ...params: unknown[]) => Promise<unknown>;
  terminate?: (timeoutMs?: number) => Promise<void>;
  core?: { appCore?: { runAPICommand?: (cmd: string, ...params: unknown[]) => Promise<unknown> } };
};

function parseArgv(argv: string[]) {
  const out: { interactive: boolean; app?: string; api?: string; json?: string } = { interactive: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;

    if (a === "--interactive" || a === "-i") {
      out.interactive = true;
      continue;
    }

    if (a === "--app") {
      out.app = argv[i + 1];
      i++;
      continue;
    }

    if (a.startsWith("--app=")) {
      out.app = a.slice("--app=".length);
      continue;
    }

    if (a === "--api") {
      out.api = argv[i + 1];
      i++;
      continue;
    }

    if (a.startsWith("--api=")) {
      out.api = a.slice("--api=".length);
      continue;
    }

    if (a === "--json") {
      out.json = argv[i + 1];
      i++;
      continue;
    }

    if (a.startsWith("--json=")) {
      out.json = a.slice("--json=".length);
      continue;
    }
  }
  return out;
}

function toImportSpecifier(app: string): string {
  // Allow package specifiers (e.g. "@bdx/demo-todo-module") and local paths.
  if (app.startsWith(".") || app.startsWith("/") || app.startsWith("file:")) {
    const abs = app.startsWith("file:")
      ? app
      : pathToFileURL(path.resolve(process.cwd(), app)).toString();
    return abs;
  }
  return app;
}

async function loadApp(appSpecifier: string): Promise<ActivatedAppLike> {
  const mod: any = await import(toImportSpecifier(appSpecifier));

  // Convention 1: default export is a Workbench ModuleRef-like object (has activate()).
  if (mod?.default && typeof mod.default.activate === "function") {
    return (await mod.default.activate()) as ActivatedAppLike;
  }

  // Convention 2: named createApp() returning an already-activated app instance.
  if (typeof mod?.createApp === "function") {
    return (await mod.createApp()) as ActivatedAppLike;
  }

  throw new Error(
    `Unsupported app module: expected default export with activate(), or named export createApp(). Got keys: ${Object.keys(mod ?? {}).join(
      ", "
    )}`
  );
}

async function main() {
  const { interactive, app, api, json } = parseArgv(process.argv.slice(2));
  if (!app) {
    // eslint-disable-next-line no-console
    console.error("Usage: uni-cli --app <module-specifier> [--interactive] [--api <method> --json <payload>]");
    process.exitCode = 2;
    return;
  }

  const loadedApp = await loadApp(app);

  if (interactive) {
    const { runInteractive } = await import("./interactive.js");
    await runInteractive(loadedApp);
    return;
  }

  // Non-interactive mode: execute a single API call and exit.
  if (!api) {
    // eslint-disable-next-line no-console
    console.error('Usage: uni-cli --app <module-specifier> --api <method> [--json \'{"k":"v"}\']');
    process.exitCode = 2;
    return;
  }

  const input = json !== undefined ? JSON.parse(json) : undefined;
  const res =
    typeof loadedApp.runAPICommand === "function"
      ? await loadedApp.runAPICommand(api, input)
      : await loadedApp.core?.appCore?.runAPICommand?.(api, input);

  // eslint-disable-next-line no-console
  console.log(JSON.stringify(res));

  try {
    await loadedApp.terminate?.(0);
  } catch {
    // ignore
  }
}

void main().catch((err) => {
  // eslint-disable-next-line no-console
  console.error(err?.stack ?? String(err));
  process.exitCode = 1;
});

