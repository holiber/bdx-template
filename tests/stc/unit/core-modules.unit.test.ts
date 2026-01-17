import { describe, expect, it } from "vitest";

import { module } from "../../../modules/stc/stc-components/src/workbench";

describe("STCjs core-modules", () => {
  it("sets execution context on activation when missing", () => {
    const app = module(() => ({ api: {} })).activate(undefined, [], {
      schema: {},
      preset: "DEFAULT",
      resolved: {
        // execution intentionally omitted; execution-module should fill it
        deterministic: false,
        replay: { mode: "off" },
      },
    } as any);

    try {
      const cfg = app.getConfig();
      expect(cfg.execution?.runtime).toBeDefined();
      expect(cfg.execution?.isolation).toBeDefined();
    } finally {
      app.dispose();
    }
  });

  it("enforces timer limits in deterministic mode (throws)", () => {
    const orig = setTimeout;

    const app = module(() => ({ api: {} })).activate(undefined, [], {
      schema: {},
      preset: "TESTING",
      resolved: {
        deterministic: true,
        limits: {
          timer: {
            maxTimeouts: { value: 0, onViolation: "throw" },
          },
        },
      },
    } as any);

    try {
      expect(() => setTimeout(() => {}, 0)).toThrow(/maxTimeouts/);
    } finally {
      app.dispose();
    }

    // After dispose, globals should be restored.
    expect(setTimeout).toBe(orig);
  });

  it("makes Math.random deterministic per activation in deterministic mode", () => {
    const orig = Math.random;

    const app1 = module(() => ({ api: {} })).activate(undefined, [], {
      schema: {},
      preset: "TESTING",
      resolved: { deterministic: true },
    } as any);
    const r1 = Math.random();
    app1.dispose();

    expect(Math.random).toBe(orig);

    const app2 = module(() => ({ api: {} })).activate(undefined, [], {
      schema: {},
      preset: "TESTING",
      resolved: { deterministic: true },
    } as any);
    const r2 = Math.random();
    app2.dispose();

    expect(Math.random).toBe(orig);
    expect(r2).toBe(r1);
  });

  it("disables global fetch in deterministic mode (use ctx.utils.fetch) and restores on dispose", () => {
    const g: any = globalThis as any;
    const origFetch = g.fetch;

    const app = module(() => ({ api: {} })).activate(undefined, [], {
      schema: {},
      preset: "TESTING",
      resolved: { deterministic: true },
    } as any);

    try {
      if (typeof g.fetch === "function") {
        expect(() => g.fetch("https://example.com")).toThrow(/ctx\.utils\.fetch/);
      }
    } finally {
      app.dispose();
    }

    expect(g.fetch).toBe(origFetch);
  });
});

