import readline from "node:readline";

import { parseSlashCommand } from "./slash.js";

type ActivatedAppLike = {
  runAPICommand?: (cmd: string, ...params: unknown[]) => Promise<unknown>;
  core?: { appCore?: { runAPICommand?: (cmd: string, ...params: unknown[]) => Promise<unknown> } };
  terminate?: (timeoutMs?: number) => Promise<void>;
};

function resolveRunApi(app: ActivatedAppLike): (cmd: string, input: unknown) => Promise<unknown> {
  const direct = app.runAPICommand;
  if (typeof direct === "function") return (cmd, input) => direct(cmd, input);

  const viaCore = app.core?.appCore?.runAPICommand;
  if (typeof viaCore === "function") return (cmd, input) => viaCore(cmd, input);

  throw new Error("App does not expose runAPICommand (neither app.runAPICommand nor app.core.appCore.runAPICommand).");
}

function printHelp(topic?: string) {
  const base = [
    "Commands:",
    "  /api <method> <json>   Call an STC API method",
    "                        Example: /api issueTracker.getTasks {\"q\":\"x\"}",
    "  /help                  Show help",
    "",
    "Exit: Ctrl+C",
  ];

  if (topic === "api") {
    // eslint-disable-next-line no-console
    console.log(base.join("\n"));
    return;
  }

  // eslint-disable-next-line no-console
  console.log(base.join("\n"));
}

export async function runInteractive(app: ActivatedAppLike): Promise<void> {
  const runApi = resolveRunApi(app);

  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
    terminal: true,
  });

  let exiting = false;

  const close = async () => {
    if (exiting) return;
    exiting = true;
    try {
      rl.close();
    } catch {
      // ignore
    }
    try {
      await app.terminate?.(0);
    } catch {
      // ignore
    }
  };

  rl.on("SIGINT", () => {
    void close();
  });

  // eslint-disable-next-line no-console
  console.log("uni-cli interactive mode. Type /help. Exit with Ctrl+C.");

  rl.setPrompt("> ");
  rl.prompt();

  for await (const line of rl) {
    if (exiting) break;

    try {
      const cmd = parseSlashCommand(line);
      if (cmd.kind === "empty") {
        rl.prompt();
        continue;
      }
      if (cmd.kind === "help") {
        printHelp(cmd.topic);
        rl.prompt();
        continue;
      }
      if (cmd.kind === "api") {
        const res = await runApi(cmd.method, cmd.input);
        // eslint-disable-next-line no-console
        console.log(JSON.stringify(res));
        rl.prompt();
        continue;
      }
    } catch (err) {
      // eslint-disable-next-line no-console
      console.error((err as any)?.message ?? String(err));
      rl.prompt();
      continue;
    }
  }
}

