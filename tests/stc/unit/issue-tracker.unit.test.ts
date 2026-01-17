import { describe, expect, it } from "vitest";

import { createExampleApp } from "../../../modules/stc/stc-components/src/examples/issue-tracker-example";

describe("STC example app (issue-tracker)", () => {
  it("runs queries and exposes schema", async () => {
    const app = createExampleApp();
    try {
      await expect(app.appMethod2(undefined)).resolves.toBe(42);

      const tasks = await app.issueTracker.getTasks({ q: "bug" });
      expect(tasks).toEqual([{ id: "0", title: "bug" }]);

      const ping = await app.issueTracker.ping(undefined);
      expect(ping).toEqual({ ok: true, ts: expect.any(Number) });

      const schema = app.getApiSchema() as any;
      expect(schema.appMethod2?.kind).toBe("query");
      expect(schema.issueTracker?.getTasks?.kind).toBe("query");
      expect(schema.issueTracker?.ping?.kind).toBe("query");
      expect(schema.$schemaRegistry?.StatefulCollection?.name).toBe("StatefulCollection");
      expect(schema.$schemaRegistry?.StatefulCollection?.visibility).toBe("visible");
    } finally {
      app.dispose();
    }
  });
});

