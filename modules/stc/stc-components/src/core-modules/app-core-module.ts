import type { STC } from "@bdx/stc-types";

import { coreModuleRef } from "../module-ref.js";
import type { RootLike } from "./types.js";

// TODO: move to config
const PROTOCOL_NAME = "STC";
const PROTOCOL_VERSION = "0.1.0";
const VERSION = "0.1.0";

function buildProtocolInfo(root: RootLike): STC.AppCore.ProtocolInfo {
  const name =
    (root.config as any)?.name ??
    (root.config.args as any)?.name ??
    "UnnamedModule";

  return {
    version: VERSION,
    name: String(name),
    protocolVersion: PROTOCOL_VERSION,
    protocolName: PROTOCOL_NAME,
    io: ["stdio"]
  };
}

function resolveCommand(target: any, cmd: string): any {
  const parts = cmd.split(".").filter(Boolean);
  let cur = target;
  for (const p of parts) {
    if (cur == null) return undefined;
    cur = cur[p];
  }
  return cur;
}

export function createAppCore(root: RootLike): STC.AppCore.AppCore {
  let apiRef: any = undefined;

  const api: STC.AppCore.AppCore = {
    getApiSchema() {
      const proc = (root.schema as any)?.snapshot?.() ?? {};
      const registry = (root.schemaRegistry as any)?.publicSnapshot?.() ?? {};
      return { ...(proc as any), $schemaRegistry: registry };
    },

    getProtocolInfo() {
      return buildProtocolInfo(root);
    },

    async terminate(timeoutMs: number = 5000) {
      try {
        // Best-effort cleanup (sync).
        (root as any).disposeAll?.();
      } catch {
        // ignore
      }

      const p: any = (globalThis as any).process;
      if (p?.exit && typeof p.exit === "function") {
        if (timeoutMs <= 0) {
          p.exit(0);
          return;
        }
        setTimeout(() => p.exit(0), timeoutMs);
      }
    },

    async runAPICommand(cmd: string, ...params: unknown[]) {
      if (!cmd) throw new Error("runAPICommand: empty cmd");

      // Allow the one special command even if api isn't bound yet.
      if (cmd === "getProtocolInfo") return api.getProtocolInfo();
      if (cmd === "getApiSchema") return api.getApiSchema();

      if (!apiRef) throw new Error(`runAPICommand: api is not ready (cmd=${cmd})`);

      const fn = resolveCommand(apiRef, cmd);
      if (typeof fn !== "function") throw new Error(`runAPICommand: method not found: ${cmd}`);
      return await fn(...params);
    }
  };

  // Internal hook (not part of public interface)
  Object.defineProperty(api as any, "__bindApi", {
    value: (apiObj: any) => {
      apiRef = apiObj;
    },
    enumerable: false
  });

  return api;
}

export const appCoreModule = coreModuleRef((root) => {
  if (root.core.appCore) return;
  root.core.appCore = createAppCore(root as any);
});

