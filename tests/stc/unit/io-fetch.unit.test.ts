import { describe, expect, it, vi } from "vitest";

import { module, procedure } from "../../../modules/stc/stc-components/src/workbench";

describe("ctx.utils.fetch via app.io", () => {
  it("emits fetch.request/fetch.response and returns body", async () => {
    const g: any = globalThis as any;
    const origFetch = g.fetch;

    const ResponseCtor: any = g.Response;
    if (typeof ResponseCtor !== "function") {
      throw new Error("This test requires global Response (Node 18+ / fetch API)");
    }

    g.fetch = vi.fn(async () => new ResponseCtor("hello", { status: 200, headers: { "x-test": "1" } }));

    const app = module((ctx) => {
      const seen: string[] = [];

      ctx.core.io.subscribe((evt) => {
        if (evt.kind !== "data") return;
        seen.push((evt.data as any).type);
      });

      return {
        api: {
          run: procedure.query(async ({ ctx }) => {
            const res = await ctx.utils.fetch("https://example.com/test");
            const text = await res.text();
            return { seen, ok: res.ok, status: res.status, text, hdr: res.headers["x-test"] };
          })
        }
      };
    }).activate();

    try {
      const out = await app.run(undefined);
      expect(out.text).toBe("hello");
      expect(out.ok).toBe(true);
      expect(out.status).toBe(200);
      expect(out.hdr).toBe("1");
      expect(out.seen).toContain("fetch.request");
      expect(out.seen).toContain("fetch.response");
      expect((g.fetch as any).mock.calls.length).toBe(1);
    } finally {
      app.dispose();
      g.fetch = origFetch;
    }
  });
});

