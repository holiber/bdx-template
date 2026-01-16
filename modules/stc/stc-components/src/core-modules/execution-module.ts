import type { CoreModule, RootLike } from "./types.js";

function detectRuntime(): { runtime: string; meta: Record<string, unknown> } {
  const meta: Record<string, unknown> = {};

  // Node.js
  const p: any = (globalThis as any).process;
  if (p?.versions?.node) {
    meta.platform = p.platform;
    meta.arch = p.arch;
    meta.node = p.versions.node;
    meta.ci = Boolean(p.env?.CI);
    return { runtime: "nodejs", meta };
  }

  // Web
  const w: any = (globalThis as any).window;
  if (w && typeof w.document !== "undefined") {
    meta.userAgent = (globalThis as any).navigator?.userAgent;
    return { runtime: "web", meta };
  }

  // Worker-ish
  const isWorker = typeof (globalThis as any).WorkerGlobalScope !== "undefined";
  if (isWorker) return { runtime: "worker", meta };

  return { runtime: "unknown", meta };
}

export const executionModule: CoreModule = {
  name: "execution-module",
  apply(root: RootLike) {
    if (root.config.execution) return;

    const detected = detectRuntime();
    root.config.execution = {
      runtime: detected.runtime as any,
      isolation: "none",
      meta: detected.meta
    };
  }
};

