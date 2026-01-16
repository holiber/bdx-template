import type { STC } from "@bdx/stc-types";

const PROTOCOL_NAME = "STC";
const PROTOCOL_VERSION = "0.1.0";
const VERSION = "0.1.0";

function parseArgs(argv: string[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const a of argv) {
    const idx = a.indexOf("=");
    if (idx <= 0) continue;
    const k = a.slice(0, idx);
    const v = a.slice(idx + 1);
    out[k] = v;
  }
  return out;
}

function buildProtocolInfo(): STC.AppCore.ProtocolInfo {
  return {
    version: VERSION,
    name: "UnnamedModule",
    protocolVersion: PROTOCOL_VERSION,
    protocolName: PROTOCOL_NAME,
    io: ["stdio"]
  };
}

export type PreflightResult =
  | { handled: false }
  | { handled: true; info: STC.AppCore.ProtocolInfo };

export function runPreflightFromArgs(
  argv: string[],
  opts: {
    write: (s: string) => void;
    exit: (code: number) => void;
    now?: () => number;
    setTimeout?: (fn: () => void, ms: number) => any;
  }
): PreflightResult {
  const args = parseArgs(argv);
  const cmd = args.command;
  if (cmd !== "getProtocolInfo") return { handled: false };

  const info = buildProtocolInfo();
  opts.write(`${JSON.stringify(info)}\n`);

  const terminateInRaw = args.terminateIn;
  const terminateIn = terminateInRaw !== undefined ? Number(terminateInRaw) : undefined;

  if (terminateIn === 0) {
    opts.exit(0);
    return { handled: true, info };
  }

  if (terminateIn !== undefined && Number.isFinite(terminateIn) && terminateIn > 0) {
    const st = opts.setTimeout ?? setTimeout;
    st(() => opts.exit(0), terminateIn);
    return { handled: true, info };
  }

  return { handled: true, info };
}

