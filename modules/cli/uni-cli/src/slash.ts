export type SlashCommand =
  | { kind: "api"; method: string; input: unknown }
  | { kind: "help"; topic?: string }
  | { kind: "empty" };

export function parseSlashCommand(lineRaw: string): SlashCommand {
  const line = lineRaw.trim();
  if (!line) return { kind: "empty" };

  if (!line.startsWith("/")) return { kind: "help" };

  if (line === "/help" || line === "/?") return { kind: "help" };

  if (line.startsWith("/api")) {
    const rest = line.slice("/api".length).trim();
    if (!rest) return { kind: "help", topic: "api" };

    const m = rest.match(/^([^\s]+)\s*(.*)$/);
    if (!m) return { kind: "help", topic: "api" };

    const method = m[1]!;
    const jsonPart = (m[2] ?? "").trim();

    if (!jsonPart) return { kind: "api", method, input: undefined };

    return { kind: "api", method, input: JSON.parse(jsonPart) };
  }

  return { kind: "help" };
}

