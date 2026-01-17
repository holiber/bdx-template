import { describe, expect, it } from "vitest";

import { module } from "../../../modules/stc/stc-components/src/workbench";

describe("modules registry + modules.activate:done", () => {
  it("registers internal methods under ctx.modules and emits activation event after mount", () => {
    let called = 0;

    const child = module((ctx) => ({
      inc() {
        called += 1;
      },
      api: {},
    }));

    const app = module((ctx) => {
      ctx.events.sub("modules.activate:done", (rootCtx) => {
        rootCtx.modules.child.inc();
      });
      return { api: { child } };
    }).activate();

    try {
      expect(called).toBe(1);
    } finally {
      app.dispose();
    }
  });
});

