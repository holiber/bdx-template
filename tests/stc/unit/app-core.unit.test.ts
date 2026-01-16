import { describe, expect, it } from "vitest";

import { runPreflightFromArgs } from "../../../modules/stc/stc-components/src/preflight";
import { createExampleApp } from "../../../modules/stc/stc-components/src/examples/issue-tracker-example";

describe("STCjs AppCore", () => {
  it("preflight getProtocolInfo writes response and exits when terminateIn=0", () => {
    const out: string[] = [];
    let exitCode: number | undefined;

    expect(() => {
      runPreflightFromArgs(["command=getProtocolInfo", "terminateIn=0"], {
        write: (s) => out.push(s),
        exit: (code) => {
          exitCode = code;
          throw new Error("__exit__");
        }
      });
    }).toThrow(/__exit__/);

    expect(exitCode).toBe(0);
    expect(out.join("")).toMatch(/"protocolName":"STC"/);
    expect(out.join("")).toMatch(/"io":\["stdio"\]/);
  });

  it("app exposes getProtocolInfo and runAPICommand", async () => {
    const app = createExampleApp();
    try {
      const info = (app as any).getProtocolInfo();
      expect(info.protocolName).toBe("STC");
      expect(info.protocolVersion).toBe("0.1.0");

      const res = await (app as any).runAPICommand("issueTracker.getTasks", { q: "x" });
      expect(res).toEqual([{ id: "0", title: "x" }]);
    } finally {
      app.dispose();
    }
  });
});

