import { describe, expect, it } from "vitest";

import { module } from "../../../modules/stc/stc-components/src/workbench";

describe("Collection limits (maxItems)", () => {
  it("evicts oldest items when onViolation=log (keeps size <= max)", async () => {
    const app = module(() => ({ api: {} })).activate(undefined, [], {
      schema: {},
      preset: "DEV",
      resolved: {
        limits: {
          collection: { maxItems: { value: 1, onViolation: "log", log: "error" } }
        }
      }
    } as any);

    try {
      const pm = app.core.projectManager!;
      const p1 = await pm.create({ title: "P1" });
      const p2 = await pm.create({ title: "P2" });

      // Size should remain capped at 1; oldest is evicted (implementation uses insertion order).
      expect(pm.projects.size).toBe(1);
      const remaining = await pm.list();
      expect(remaining.map((p) => p.id)).not.toContain(p1.id);
      expect(remaining.map((p) => p.id)).toContain(p2.id);
    } finally {
      app.dispose();
    }
  });

  it("throws when onViolation=throw", async () => {
    const app = module(() => ({ api: {} })).activate(undefined, [], {
      schema: {},
      preset: "TESTING",
      resolved: {
        limits: {
          collection: { maxItems: { value: 1, onViolation: "throw", log: "error" } }
        }
      }
    } as any);

    try {
      const pm = app.core.projectManager!;
      await pm.create({ title: "P1" });
      await expect(pm.create({ title: "P2" })).rejects.toThrow(/maxItems/);
    } finally {
      app.dispose();
    }
  });
});

