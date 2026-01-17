import { describe, expect, it } from "vitest";

import { parseSlashCommand } from "../../../modules/cli/uni-cli/src/slash";

describe("uni-cli slash parser", () => {
  it("parses /api with JSON payload", () => {
    const cmd = parseSlashCommand('/api issueTracker.query {"q":"x"}');
    expect(cmd).toEqual({ kind: "api", method: "issueTracker.query", input: { q: "x" } });
  });

  it("parses /api without payload as input=undefined", () => {
    const cmd = parseSlashCommand("/api issueTracker.query");
    expect(cmd).toEqual({ kind: "api", method: "issueTracker.query", input: undefined });
  });

  it("throws on bad JSON", () => {
    expect(() => parseSlashCommand('/api issueTracker.query {"q":')).toThrow();
  });

  it("maps unknown lines to help", () => {
    const cmd = parseSlashCommand("hello");
    expect(cmd.kind).toBe("help");
  });
});

